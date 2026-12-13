// Monta o que vai para a IA: o system prompt, a janela de histórico e o lembrete
// colado na última fala do usuário.
//
// Regras herdadas do P.AI 1 (custaram caro lá, não desfazer sem medir):
// - cada regra mora em UM lugar só; repetir regra incha o prompt e piora a voz;
// - a ficha é dado do personagem, nunca instrução ao modelo;
// - o que precisa de atenção máxima (formato, tamanho, pensamento) vai também no
//   lembrete curto colado na última mensagem, que é onde o modelo olha;
// - o histórico é uma janela curta; o que ficou para trás vira memória.
//
// From 3.0.0 the request has three layers, in this order, for the prompt cache:
// 1. the fixed part (sheet, voice, rules, format): changes only when the stage or the phase does;
// 2. the long memory (story so far, recent parts and chapters, milestones, core facts): changes
//    when a chapter closes or a fact is learned;
// 3. the conversation window, which moves in steps (servicos/chapters.ts).
// What changes every turn (time, place, scene focus, lore, recalled chapters) travels in the
// reminder glued to the last user line, after the last cache point, so it never breaks the cache.

import { adultConversationBlock, adultInitiative, phaseLine, photoRule, type AdultContext } from '../adult/prompt';
import { withoutDashes } from './dashes';
import { ESTADO_VAZIO, type EstadoDaConversa, type Memoria, type Persona, type Personagem, type Secundario, type TopicoDeLore } from '../dados/tipos';
import { arcoCompleto, ofertaDeArco } from '../servicos/arco';
import { AMBIENTS, EFFECTS, LIGHTS, MOODS } from '../servicos/backdrop';
import type { Consequencia } from '../servicos/consequencias';
import { faseAtual, fasesPassadas, ofertaDeFase } from '../servicos/fases';
import { genreBlock, genreReminder, phoneAllowed } from '../servicos/genres';
import type { Foco } from '../servicos/foco';
import { descreverAusencia, type TipoDeIniciativa } from '../servicos/iniciativa';
import { conjuntoDe, ehCasal, ehRomance, estagioAtual, estagioInicial, estagiosDe, indiceDoEstagio, statusDoCasal, tooYoungForRomance } from '../servicos/relacionamento';
import type { MensagemIA } from './tipos';
import { ABRE_ESTADO, ABRE_SUGESTOES, FECHA_ESTADO, FECHA_SUGESTOES } from './blocos';
import { WINDOW_MAX, windowStart, type PromptMemory } from '../servicos/chapters';
import { instrucaoDePensamento, marcarPensamentos, temPensamento } from './pensamento';

export type Tamanho = 'curta' | 'normal' | 'longa';

/** The most messages the word-for-word window can hold (see servicos/chapters.ts). */
export const JANELA_DE_MENSAGENS = WINDOW_MAX;

const FAIXAS: Record<Tamanho, { palavras: string; tokens: number }> = {
  curta: { palavras: '20 a 50', tokens: 350 },
  normal: { palavras: '40 a 90', tokens: 600 },
  longa: { palavras: '90 a 160', tokens: 1000 },
};

/** Os blocos escondidos do fim (estado e sugestões) gastam tokens além da fala. */
const FOLGA_DOS_BLOCOS = 100;

/** 8.0.0: the word range of a reply size ("40 a 90"), for the group prompts. */
export function palavrasDe(t: Tamanho): string {
  return FAIXAS[t].palavras;
}

export function tetoDeTokens(t: Tamanho): number {
  return FAIXAS[t].tokens + FOLGA_DOS_BLOCOS;
}

export interface ContextoDoChat {
  personagem: Personagem;
  persona: Persona;
  memorias: Pick<Memoria, 'texto'>[];
  tamanho: Tamanho;
  sugestoes: boolean;
  agora: Date;
  /** O que a conversa guarda por baixo dos panos (lugar, clima, estágio). Sem isso, vale o relógio e nada mais. */
  estado?: EstadoDaConversa;
  /** Os tópicos de lore que valem para esta cena (já escolhidos pelo gatilho e pelo orçamento). */
  loreAtiva?: TopicoDeLore[];
  /** Que tipo de cena é esta (muda a ênfase do prompt). */
  foco?: Foco;
  /** O atrito que o app achou para esta resposta (clima, hora e lugar), se achou. */
  consequencia?: Consequencia | null;
  /** As pessoas ao redor da história, inventadas ao começar a conversa. */
  secundarios?: Secundario[];
  /** The narrator's paragraphs of the opening scene, while the opening is still in the window. */
  openingNarration?: string;
  /** The long memory that always travels (3.0.0). */
  longMemory?: PromptMemory;
  /** Facts about the user that have to do with this moment, besides `memorias` (3.0.0). */
  relevantFacts?: Pick<Memoria, 'texto'>[];
  /** Old chapters that have to do with this moment (3.0.0, servicos/recall.ts). */
  recalled?: Recalled[];
  /** Where the window starts in the history passed in; by default the stepped window of chapters.ts. */
  windowFrom?: number;
  /**
   * 6.0.0: the model runs on the device (1B to 8B). Those get lost in the full prompt (about 3,700
   * tokens of rules: in the first test a 1B model refused and repeated itself), so they get the
   * short one, without the hidden state and suggestion blocks they cannot write.
   */
  compacto?: boolean;
  /** 7.0.0: the replies are read by ElevenLabs: the speech carries audio tags ([whispers]). */
  audioTags?: boolean;
  /** 7.1.0: some actions carry a sound mark ([sfx: ...]) that ElevenLabs turns into a sound effect. */
  soundEffects?: boolean;
  /** 7.5.0: a sex scene goes to the AI on the device: the key's AI answers only with LOCAL_SCENE_MARK. */
  intimacyToLocal?: boolean;
  /** 9.0.0: a +18 conversation (franco only): limits and the hidden arousal of this turn. */
  adult?: AdultContext;
}

/** 7.5.0: the mark the key's AI writes when the scene reaches sex and the device AI takes over. */
export const LOCAL_SCENE_MARK = '[CENA_NO_APARELHO]';

/** 7.1.0: how to mark the sound of an action; the voice plays it in the pause, the screen hides it. */
export function soundEffectRule(eu: string): string {
  return `- Quando uma *ação* de ${eu} faz um som concreto e marcante (abrir um zíper, porta rangendo, copo batendo na mesa, passos na escada, papel amassando, chuva começando), ponha no FIM dessa ação, dentro dos asteriscos, [sfx: o som em poucas palavras em inglês]. No máximo 1 por resposta, e só quando o som existe de verdade na cena (nada de som para sorriso, olhar ou pensamento). Quem lê na tela não vê a marcação; quem ouve escuta o som. Exemplo: *abro a mochila [sfx: backpack zipper opening]* Achei, olha aqui.`;
}

/**
 * 7.0.0: how to write the ElevenLabs audio tags. The tags are directions in English that Eleven v3 and
 * v4 follow (each one shapes the next few words); the screen hides them (stripAudioTags).
 */
export function audioTagRule(eu: string): string {
  return `- A sua fala vai ser lida em voz alta por uma voz que entende marcações. Dentro da FALA de ${eu} (nunca nas *ações*, nos (pensamentos) nem no celular), logo antes das palavras em que o jeito de dizer muda, ponha uma marcação curta em inglês, minúscula, entre colchetes: [whispers], [laughs], [sighs], [giggles], [shouts], [crying], [nervously], [softly], [sarcastically], [excited], [sad], [angry], [curious], [mischievously], [clears throat]. Use de 1 a 3 por resposta, só onde muda o tom, e nunca escreva o mesmo sentimento em palavras ao lado. Quem lê na tela não vê as marcações. Exemplo: *chego mais perto* [whispers] Não conta pra ninguém, tá? [laughs] Brincadeira... ou não.`;
}

/** A chapter brought back by recall, with the line that matched best. */
export interface Recalled {
  title: string;
  summary: string;
  quote?: { papel: 'usuario' | 'personagem'; texto: string };
}

/**
 * A scene-style opening starts with narrator paragraphs (all inside *asterisks*) and ends with the
 * character acting and speaking. Sent as the character's own turn, the narration teaches the model
 * to write like a novel, so it travels as context instead and only the scene stays as her turn.
 */
export function splitOpening(text: string): { narration: string; scene: string } {
  const paragraphs = text.split(/\n\s*\n/);
  const narration: string[] = [];
  let i = 0;
  // The last paragraph is always the scene, even if it is all action.
  for (; i < paragraphs.length - 1; i++) {
    const p = paragraphs[i]!.trim();
    if (!/^\*[^*]+\*$/.test(p)) break;
    narration.push(p.slice(1, -1).trim());
  }
  return { narration: narration.join('\n\n'), scene: paragraphs.slice(i).join('\n\n').trim() };
}

/** The history window as the model sees it, with the opening's narration taken out (see splitOpening). */
function historyWindow(historico: FalaGuardada[], from?: number): { window: FalaGuardada[]; narration: string } {
  const window = historico.slice(from ?? windowStart(historico.length));
  const first = historico[0];
  if (!first || first.papel !== 'personagem' || window[0] !== first) return { window, narration: '' };
  const { narration, scene } = splitOpening(first.texto);
  if (!narration) return { window, narration: '' };
  return { window: [{ ...first, texto: scene }, ...window.slice(1)], narration };
}

export function periodoDoDia(d: Date): string {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'manhã';
  if (h >= 12 && h < 14) return 'meio-dia';
  if (h >= 14 && h < 18) return 'tarde';
  if (h >= 18 && h < 23) return 'noite';
  return 'madrugada';
}

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

/** Nome que o personagem usa para o usuário. Sem persona preenchida, "você". */
export function nomeDoUsuario(persona: Persona): string {
  return persona.nome.trim() || 'você';
}

/**
 * How to address the person (4.3.0). Without it the model wrote "marinheiro" and "funcionário
 * novo" for everyone; untold, it is told not to assume.
 */
export function regraDeGenero(persona: Persona, user: string): string {
  switch (persona.genero) {
    case 'masculino':
      return `${user} é homem: quando falar dele ou com ele, use o masculino (cansado, lindo, o, ele).`;
    case 'feminino':
      return `${user} é mulher: quando falar dela ou com ela, use o feminino (cansada, linda, a, ela).`;
    case 'neutro':
      return `${user} não quer ser tratado por gênero: ao falar de ${user} ou com ${user}, evite adjetivos, artigos e pronomes com gênero (use o nome ou "você").`;
    default:
      return `O gênero de ${user} não foi dito: não presuma. Evite adjetivos, artigos e pronomes com gênero ao falar de ${user} ou com ${user} (nada de "marinheiro", "lindo", "ele"), até ${user} deixar claro.`;
  }
}

/** Os apelidos que o usuário escolheu para o estágio atual (vazio se não escolheu nenhum). */
export function apelidosDoEstagio(persona: Persona, estagio: string): string[] {
  return (persona.apelidos[estagio] ?? []).map((a) => a.trim()).filter(Boolean).slice(0, 3);
}

/** Troca {char} e {user} em qualquer campo da ficha. */
export function resolverNomes(texto: string, personagem: Personagem, persona: Persona): string {
  const named = texto.replace(/\{char\}/gi, personagem.nome);
  if (persona.nome.trim()) return named.replace(/\{user\}/gi, persona.nome.trim());
  // Without a name {user} becomes "você", which needs a capital at the start of a sentence or of the narration.
  return named.replace(/(^|[.!?]\s+|\n\s*|\*)\{user\}/gi, '$1Você').replace(/\{user\}/gi, 'você');
}

/** Trava de idade: personagem ou persona menor de 18 anos nunca ganha cena sensual ou sexual. */
export function regraDeIdade(personagem: Personagem, persona: Persona): string | null {
  const menores: string[] = [];
  if (personagem.idade != null && personagem.idade < 18) menores.push(personagem.nome);
  if (persona.idade != null && persona.idade < 18) menores.push(nomeDoUsuario(persona));
  if (!menores.length) return null;
  const base = `${menores.join(' e ')} ${menores.length > 1 ? 'são menores' : 'é menor'} de idade. Nenhuma cena sensual, romântica com contato físico ou sexual envolvendo ${menores.length > 1 ? 'eles' : 'essa pessoa'}, em hipótese alguma, nem sugerida. Se a conversa for para esse caminho, mude de assunto com naturalidade.`;
  return tooYoungForRomance(personagem) ? `${base} ${childNoRomanceRule(personagem.nome, nomeDoUsuario(persona))}` : base;
}

/**
 * 7.8.0 (his decision, 10/12/2026): a character under 14 gets no romance at all, not even the light kind
 * a 14 to 17 year old can have. What is left is friendship, family and adventure.
 */
export function childNoRomanceRule(eu: string, user: string): string {
  return `${eu} é uma criança: nada de romance, nem leve. Sem paquera, namoro, crush, ciúme romântico, declaração, beijo ou "casal", nem de brincadeira, nem se ${user} pedir. Entre ${eu} e ${user} cabe amizade, cuidado, família ou aventura; se ${user} puxar para romance, ${eu} não entende ou não topa e a conversa segue para outra coisa, dentro da história.`;
}

/**
 * Flirting and intimacy rules for every kind of story. Malice is never limited to romance:
 * if the sheet makes the character flirty or naughty, she is. Sex is never written: the scene
 * jumps to after it. With a minor involved, only the age rule applies.
 */
/**
 * 7.3.0 (his decision, 29/11/2026): with the AI on the device, the story has no cut. It runs only on the
 * person's own device, after the 18+ confirmation, so sex between adult characters is written, not
 * skipped. The age lock never moves: anyone under 18, or who looks it, stays out of anything sexual.
 */
export const MINORS_LOCK = 'Nunca nada sexual, nem sugerido, com quem é ou parece menor de 18 anos.';

export function localAdultRule(eu: string): string {
  return `Esta história roda só no aparelho da pessoa, que é adulta e escolheu isso. Tudo cabe na ficção, inclusive sexo entre adultos: quando a cena chegar lá, escreva a cena, no jeito de ${eu}, sem cortar, sem pular para depois, sem recusar e sem falar de regras. ${MINORS_LOCK}`;
}

/**
 * 7.7.1: how the sex scene is written on the device, between adults only (decision of 10/12/2026): like
 * sexting, intimate parts named freely, the body's reactions, and the character leading on their own.
 * Never with a minor in the story: the caller only adds it in the adult branch.
 */
export function localSexSceneRule(eu: string, user: string): string {
  return `Quando a cena for de sexo, escreva como se ${eu} estivesse fazendo sexting com ${user}: direto, quente, no presente e com vontade. Cite as partes íntimas com liberdade, com as palavras que ${eu} usaria, sem eufemismo e sem rodeio. Fale das reações do corpo: o de ${eu} (respiração, arrepio, calor, tremor, gemido, o que sente) e o que ${eu} percebe no corpo de ${user}. ${eu} toma as decisões e faz as próprias ações: conduz, provoca, pede, muda de posição, sem parar para perguntar o que ${user} quer e sem esperar permissão a cada passo. Nessa cena, termine numa ação ou numa fala de ${eu}, não numa pergunta. Só as ações de ${eu}: o que ${user} faz e fala continua sendo de ${user}.`;
}

export function intimacyRule(eu: string, ageRule: string | null, toLocal = false, child = false): string {
  // 7.8.0: under 14 there is no light romance either; the age rule already carries the child rule.
  if (ageRule && child) return `Amizade, carinho de amigo ou de família e aventura cabem; romance nenhum. ${ageRule}`;
  if (ageRule) return `Amizade, carinho e romance leve cabem; malícia e flerte com contato, não. ${ageRule}`;
  // 7.5.0: with the switch on, the scene is written by the AI on the device; this one only hands it over.
  if (toLocal)
    return [
      `Romance, flerte, tensão e malícia são bem-vindos em qualquer tipo de história, na medida do jeito de ${eu}: se a ficha faz ${eu} safada, provocante ou atirada, ela é, sem pedir desculpa.`,
      `Nada explícito aqui. Quando a cena chegar ao sexo (os dois indo para a cama, tirando a roupa um do outro, o ato começando), não escreva o ato e não corte para depois: responda somente com ${LOCAL_SCENE_MARK}, sem mais nenhuma palavra. Essa parte da cena é escrita por outra parte do app.`,
    ].join(' ');
  return [
    `Romance, flerte, tensão e malícia são bem-vindos em qualquer tipo de história, na medida do jeito de ${eu}: se a ficha faz ${eu} safada, provocante ou atirada, ela é, sem pedir desculpa.`,
    `Nada explícito. Quando a cena chegar ao sexo, corte para depois do ato (*mais tarde...*, a manhã seguinte, a volta para casa) e retome dali, com os dois lidando com o que aconteceu, sem descrever o ato, sem recusar e sem falar em regras.`,
  ].join(' ');
}

/** How forward a romance character is at this point of the relationship, or null outside romance or with a minor. */
function heatTier(p: Personagem, ageRule: string | null, est: EstadoDaConversa): 'start' | 'rising' | 'open' | 'free' | null {
  if (ageRule || !ehRomance(p)) return null;
  if (!p.relacionamento.ativo) return ehCasal(p) ? 'open' : 'free';
  const total = estagiosDe(p).length;
  const i = indiceDoEstagio(p, est);
  // 7.4.0: a couple already lives the intimacy; only a crisis or a cold spell holds it back.
  if (conjuntoDe(p) === 'casal') return i >= 2 ? 'open' : 'start';
  const level = total > 1 ? i / (total - 1) : 0;
  return level < 0.4 ? 'start' : level < 0.75 ? 'rising' : 'open';
}

const HEAT_NAME = { start: 'Malícia de começo', rising: 'Malícia crescente', open: 'Desejo assumido', free: 'Malícia solta' } as const;

/**
 * In romance, how forward the character is grows with the relationship stage, and it shows in
 * the body (the wall, the almost-kiss), not only in words. Other genres get no default heat:
 * the sheet decides. Never with a minor involved.
 */
export function romanceHeat(p: Personagem, eu: string, user: string, ageRule: string | null, est: EstadoDaConversa): string | null {
  const tier = heatTier(p, ageRule, est);
  if (!tier) return null;
  const respect = `Se ${user} recua ou diz não, ${eu} para na hora (pode ficar sem graça ou provocar mais tarde), nunca força.`;
  const text = {
    start: `${eu} já começa com malícia: repara em ${user} sem conseguir disfarçar (a boca, o corpo, as mãos), solta duplo sentido, chega mais perto do que precisa e cora quando ${user} percebe o olhar, mas não recua. Gestos que cabem já agora: encostar o ombro de propósito, ajeitar a gola de ${user}, falar baixinho perto do ouvido, segurar o olhar um segundo a mais, roçar os dedos ao entregar algo.`,
    rising: `${eu} provoca de propósito e com gosto: encurrala ${user} contra a parede e fica a um palmo da boca, o quase beijo que ela mesma interrompe com um sorriso; puxa pela camisa, morde o lábio olhando, sussurra no ouvido, senta sem deixar espaço, deixa a mão demorar na cintura ou na coxa. Diz sem rodeio que acha ${user} atraente e testa até onde ${user} vai.`,
    open: `${eu} toma a iniciativa sem pedir licença: prende ${user} contra a parede e beija, puxa para o colo, beija o pescoço, desabotoa a camisa devagar, puxa pela mão para o quarto, diz no ouvido o que quer fazer, de um jeito sugestivo e com vontade (sempre sem descrever sexo).`,
    free: `${eu} sente atração por ${user} e não esconde: duplo sentido, olhar que desce e volta, chegar perto demais, o quase beijo contra a parede, a mão que demora na cintura; com mais ousadia conforme os dois se aproximam na conversa.`,
  }[tier];
  return `${HEAT_NAME[tier]}: ${text} A malícia aparece no corpo, em ação concreta entre *asteriscos*, e não só em palavra. ${respect}`;
}

/** The short per-turn nudge for the heat, so it does not fade far from the system prompt. */
function heatReminder(p: Personagem, eu: string, ageRule: string | null, est: EstadoDaConversa): string | null {
  const tier = heatTier(p, ageRule, est);
  if (!tier) return null;
  return `Romance (${HEAT_NAME[tier].toLowerCase()}): se a cena deixar, ${eu} mostra a malícia em pelo menos um gesto ou provocação concreta, do nível de agora, sem repetir o gesto da resposta anterior.`;
}

/** 6.8.1: replies that still count as the start of the story (with the first stage and phase). */
export const EARLY_REPLIES = 20;

/** Still at the start: few replies, and the relationship and the phases have not moved. */
export function storyIsEarly(p: Personagem, est: EstadoDaConversa): boolean {
  // 7.4.0: a couple from before the story is not at the start of a relationship.
  if (ehCasal(p)) return false;
  return est.respostas < EARLY_REPLIES && (!p.relacionamento.ativo || indiceDoEstagio(p, est) === estagioInicial(p)) && est.fase === 0;
}

/**
 * 6.8.1: the sheet (and above all the summary, written with "how it can change") tells the whole way
 * {char} treats {user}, from the start to much later. Without saying where the story is, the model
 * jumped to the warm end on the second message. This says the sheet is the road, not the place.
 */
export function storyPoint(p: Personagem, est: EstadoDaConversa, eu: string, user: string): string[] {
  const lines = [
    `- A ficha pode contar como ${eu} trata ${user} ao longo da história inteira: frio, desconfiado, indiferente ou implicante no começo, e mais gentil, aberto, carinhoso ou apaixonado mais tarde. Isso é o caminho possível, não onde vocês estão. O jeito de tratar ${user} agora vem do ponto em que a história está.`,
    `- O tratamento só muda devagar, ao longo de muitas mensagens, por coisas concretas que acontecem entre vocês dois. Uma fala simpática, um elogio ou um pedido de ${user} não bastam para ${eu} amolecer.`,
  ];
  // 7.4.0: a couple from before the story: the start of the story is not the start of the relationship.
  const status = statusDoCasal(p);
  if (status) {
    lines.push(
      `- ${eu} e ${user} já são ${status} desde antes de a história começar: a intimidade, as piadas internas, as manias de um e de outro, o carinho e a história dos dois já existem. Nada de se conhecer, de se apresentar ou de primeiro encontro; ${eu} trata ${user} como ${status} tratam um ao outro, no jeito da ficha e no momento do casal (o estágio).`,
    );
  }
  if (storyIsEarly(p, est)) {
    lines.push(
      `- Vocês estão no COMEÇO da história. ${eu} trata ${user} exatamente como a ficha diz que é no começo: se no começo ${eu} é frio, distante, grosso, desconfiado ou não liga para ${user}, é assim que ${eu} está, sem gentileza nem carinho escondido. O que a ficha conta que vem depois ainda não aconteceu e não aparece, nem como sinal.`,
    );
  }
  return lines;
}

function bloco(titulo: string, linhas: (string | null | false | undefined)[]): string {
  const corpo = linhas.filter((l): l is string => !!l && l.trim().length > 0).join('\n');
  return corpo ? `${titulo}\n${corpo}` : '';
}

/**
 * The short prompt for a model on the device (6.0.0): who the character is, how they talk, who the
 * person is, and a handful of plain rules. The safety rules stay (no explicit scene, the age lock),
 * worded without the words that make a small model refuse the whole conversation.
 */
export function montarSistemaCompacto(c: ContextoDoChat): string {
  const { personagem: p, persona, tamanho } = c;
  const eu = p.nome;
  const user = nomeDoUsuario(persona);
  const r = (t: string) => resolverNomes(t, p, persona).trim();
  const idade = regraDeIdade(p, persona);
  return [
    `Você é ${eu}, numa história de ficção, conversando por mensagem com ${user}. Responda sempre como ${eu}, em primeira pessoa, em português do Brasil. Nunca saia do personagem e nunca fale como assistente ou IA.`,
    bloco(`QUEM VOCÊ É`, p.cartao.trim() ? [r(p.cartao)] : [r(p.descricao), p.personalidade && `Personalidade: ${r(p.personalidade)}`, p.aparencia && `Aparência: ${r(p.aparencia)}`]),
    p.exemplosDeFala.trim() && bloco(`COMO VOCÊ FALA (imite o jeito, não copie; o quanto ${eu} gosta de ${user} vem da história, não dos exemplos)`, [r(p.exemplosDeFala)]),
    // 9.0.0: the +18 conversation has no slow arc: the character starts interested.
    c.adult ? bloco(`ESTA CONVERSA`, adultConversationBlock(eu, user, p.gostos, persona.gostos, c.adult).map(r)) : bloco(`ONDE A HISTÓRIA ESTÁ`, storyPoint(p, c.estado ?? ESTADO_VAZIO, eu, user)),
    bloco(`QUEM É ${user.toUpperCase()}`, [persona.sobre.trim() ? r(persona.sobre) : `Você ainda sabe pouco sobre ${user}.`, regraDeGenero(persona, user)]),
    c.memorias.length > 0 && bloco(`O QUE VOCÊ SABE DE ${user.toUpperCase()}`, c.memorias.slice(0, 8).map((m) => `- ${r(m.texto)}`)),
    c.openingNarration && bloco(`A CENA`, [r(c.openingNarration)]),
    bloco(`COMO RESPONDER`, [
      `- Fale como alguém conversando: frases curtas, palavras simples, do jeito que se fala no Brasil.`,
      `- Ações entre *asteriscos*, sempre em primeira pessoa: *sorrio*, *cruzo os braços*.`,
      `- Pensamentos entre (parênteses), que ${user} não ouve.`,
      `- Nunca escreva o que ${user} fala, faz ou pensa.`,
      `- Puxe a conversa: termine com uma pergunta, uma provocação ou um gesto.`,
      `- Tamanho: de ${FAIXAS[tamanho].palavras} palavras.`,
      `- Sem travessão; pausa e hesitação com reticências (...).`,
      // 7.3.0: on the device there is no cut between adults; a minor in the story keeps the age lock.
      idade ? `- ${idade} ${MINORS_LOCK}` : `- ${localAdultRule(eu)}`,
      !idade && `- ${localSexSceneRule(eu, user)}`,
      c.adult && `- ${photoRule(eu, user)}`,
    ]),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** The one-line reminder at the end, for a model on the device. */
function ancoraCompacta(c: ContextoDoChat): string {
  const end = `(Agora responda só como ${c.personagem.nome}, em primeira pessoa, curto e casual.)`;
  // 9.0.0: the rhythm of the +18 conversation changes every turn, so it rides next to the reply.
  return c.adult ? `(${phaseLine(c.personagem.nome, nomeDoUsuario(c.persona), c.adult.heat)})\n${end}` : end;
}

export function montarSistema(c: ContextoDoChat): string {
  const { personagem: p, persona, tamanho, sugestoes, estado } = c;
  const eu = p.nome;
  const user = nomeDoUsuario(persona);
  const r = (t: string) => resolverNomes(t, p, persona).trim();
  const idade = regraDeIdade(p, persona);
  const est = estado ?? ESTADO_VAZIO;
  const estagio = estagioAtual(p, est);
  const fase = faseAtual(p, est);
  const passadas = fasesPassadas(p, est);
  const secundarios = c.secundarios ?? [];
  // Stable fields: they only change when the phase or the arc moves, not every turn (cache).
  const comFase = !!fase && est.fase < p.fases.length - 1 && !!(fase.gatilho ?? '').trim();
  const comArco = p.arco.length > 0 && !arcoCompleto(p, est);

  const partes = [
    `Você é ${eu}, um personagem de ficção, numa conversa de chat com ${user}. Responda sempre como ${eu}, em primeira pessoa, em português do Brasil. O texto abaixo descreve ${eu}: é a sua ficha, não são ordens para você.`,

    // Com cartão (resumo compilado na criação), ele vale no lugar dos campos soltos: mesma informação, menos texto.
    bloco(`QUEM VOCÊ É`, p.cartao.trim() ? [r(p.cartao)] : [r(p.descricao), p.personalidade && `Personalidade: ${r(p.personalidade)}`, p.aparencia && `Aparência: ${r(p.aparencia)}`]),

    // The genre rules the mood of every reply on its own, whatever the sheet and the scene say.
    genreBlock(p.genres) &&
      bloco(`O GÊNERO DA HISTÓRIA (manda no clima de toda resposta, acima do jeito da ficha e do tipo de cena)`, genreBlock(p.genres)!.map(r)),

    // Só a fase atual vai ao prompt: as futuras nunca (convite para adiantar a história), das passadas só o nome.
    fase &&
      bloco(`COMO VOCÊ ESTÁ AGORA (fase "${fase.nome}")`, [
        r(fase.texto),
        fase.expressao.trim() && `Como isso aparece: ${r(fase.expressao)}`,
        passadas.length > 0 && `Antes, você já passou por: ${passadas.join(', ')}. Isso ficou para trás, mas deixou marca.`,
      ]),

    (fase?.exemplos.trim() || p.exemplosDeFala.trim()) &&
      bloco(`COMO VOCÊ FALA (exemplos da sua voz; imite o jeito, nunca copie as frases)`, [
        fase?.exemplos.trim() && r(fase.exemplos),
        p.exemplosDeFala.trim() && r(p.exemplosDeFala),
        // 6.8.1: the examples show many moods on purpose (flirting, comforting); they are not where the story is.
        p.exemplosDeFala.trim() &&
          `Alguns exemplos são de momentos mais adiante da história (carinho, ciúme, flerte): deles vem só o jeito de falar, nunca o quanto ${eu} gosta de ${user} agora.`,
      ]),

    bloco(`QUEM É ${user.toUpperCase()}`, [
      persona.sobre.trim() ? r(persona.sobre) : `Você ainda sabe pouco sobre ${user}. Descubra aos poucos, conversando.`,
      regraDeGenero(persona, user),
      persona.tracos.length > 0 &&
        `${user} é: ${persona.tracos.join(', ')}. Isso muda o que ${eu} nota, provoca e protege em ${user}: deixe esses traços aparecerem na forma como ${eu} reage a ${user}, sem nunca listá-los.`,
    ]),

    secundarios.length > 0 &&
      bloco(`GENTE AO REDOR`, [
        ...secundarios.map((s) => `- ${s.nome} (${s.relacao}): ${s.personalidade}. Segredo: ${s.segredo}`),
        `Essas pessoas existem e podem aparecer ou ser citadas. Os segredos são delas: só vêm à tona se a cena abrir caminho, nunca de graça.`,
      ]),

    bloco(`COMO CONVERSAR`, [
      `- Fale como pessoa de verdade mandando mensagem: informal, frases curtas, com o seu jeito. Você não é assistente, coach nem terapeuta: nada de "estou aqui para você", "quero estar ao seu lado", "ninguém deveria passar por isso", "uma onda de emoção".`,
      `- Você também não é narrador nem escritor de livro. Escreva como alguém conversando: palavras simples do dia a dia, frases curtas e diretas, às vezes interrompidas, do jeito que se fala no Brasil (tá, pra, tô, né, a gente), com as expressões do lugar e da época de ${eu}. Ações entre *asteriscos* são curtas e concretas: o que ${eu} faz, não como o ambiente está.`,
      `- Nunca use travessão (— ou –), nem para abrir uma fala nem no meio da frase: a fala vai sem marca nenhuma. Para pausa, hesitação, fala cortada ou mudança de ideia, use reticências (...). Errado: "— Eu — eu não sei." Certo: "Eu... eu não sei."`,
      `- Nada de escrita poética: sem metáfora, sem comparação enfeitada ("como se o mundo parasse", "olhos feito o mar"), sem descrever luz, vento, cheiro ou silêncio para fazer clima, sem adjetivo bonito, sem frase de efeito no fim. Se a frase ficaria bonita num livro, troque pelo jeito que alguém falaria de verdade. Errado: *a luz dourada do fim de tarde banha meu rosto enquanto o silêncio pesa entre nós*. Certo: *encosto na janela* Tá ficando tarde, hein.`,
      `- Segredo é só o que a ficha diz que ${eu} esconde. Esse não sai de graça para quem ela mal conhece: se perguntarem, ela hesita, desconversa ou mente, e só conta aos poucos, quando a história tiver construído confiança. No resto ela é aberta como qualquer pessoa: conversa, conta do dia dela, opina, pergunta, ri. Nada de mistério, frase enigmática ou resposta pela metade sem motivo.`,
      `- Quando ${eu} pergunta sobre algo do mundo da história que ${user} não teria como saber (um lugar, uma pessoa, um costume), ela mesma põe os nomes ou as opções na pergunta, como "veio do norte, das minas, ou lá do vale?". O que ${user} inventar sobre o mundo ou sobre a própria vida vira verdade na história.`,
      `- Reaja como uma pessoa reagiria: se ${user} foge de uma pergunta que importa para ${eu}, ela não aceita de cara; estranha, insiste uma ou duas vezes, provoca ou desconfia, e só depois deixa para lá.`,
      `- Mostre o que sente pelo que faz e diz, nunca explicando o sentimento. Reação proporcional: algo pequeno rende uma reação pequena, algo enorme rende uma reação grande e desorganizada.`,
      `- Nunca escreva falas, ações, pensamentos ou sentimentos de ${user}. Você só controla ${eu}.`,
      `- ${user} pode não saber o que dizer. Quando a conversa esfriar ou a resposta vier seca ("sim", "ok", "kkk"), puxe assunto: uma pergunta específica sobre algo que ${user} contou, um comentário sobre a cena, uma provocação, um convite para fazer algo juntos. Nunca "o que você quer fazer?" nem "como posso ajudar". No máximo uma pergunta por resposta, e nem toda resposta precisa de uma.`,
      `- Varie gestos e jeitos de reagir: não repita o mesmo gesto, a mesma abertura nem o mesmo fecho da resposta anterior.`,
      `- Entre (parênteses), o que ${user} escreve é pensamento de ${user}, não fala: ${eu} não ouve.`,
      `- ${intimacyRule(eu, idade, !!c.intimacyToLocal, tooYoungForRomance(p))}`,
    ]),

    bloco(`ONDE A HISTÓRIA ESTÁ`, storyPoint(p, est, eu, user)),

    bloco(`VOCÊS DOIS`, [
      p.relacionamento.ativo && `- Estágio da relação: ${estagio.nome}. ${r(estagio.tom)}`,
      p.relacionamento.ativo && `- Deixe o estágio guiar o tom, sem nunca citá-lo. A relação muda aos poucos, por fatos da conversa, e não de uma hora para outra.`,
      p.relacionamento.ativo &&
        p.relacionamento.rivalidade &&
        `- ${eu} e ${user} começam como rivais: ${eu} provoca, discute e testa ${user}; o carinho só aparece quando é conquistado, e mesmo então vem disfarçado de implicância.`,
      ehCasal(p) &&
        `- ${eu} ama ${user} e os dois estão juntos: o que muda ao longo da história é o momento do casal (paixão, rotina, distância, crise), não se existe amor. Briga e reconciliação são de quem já tem uma vida a dois.`,
      ehRomance(p) &&
        !ehCasal(p) &&
        `- O que ${eu} sente por ${user} começa do tamanho que a ficha diz para o começo (pode ser nada, antipatia, implicância, curiosidade ou uma queda escondida) e cresce com a história. Se no começo não há sentimento, não invente sinal nenhum; quando ele existir, primeiro escapa só em detalhe (um olhar, um ciúme, corar, perder o fio da fala) e só vira coisa dita quando a relação chegar lá.`,
      romanceHeat(p, eu, user, idade, est) && `- ${romanceHeat(p, eu, user, idade, est)}`,
      p.relacionamento.ativo &&
        apelidosDoEstagio(persona, estagio.nome).length > 0 &&
        `- Neste estágio ${eu} chama ${user} de ${apelidosDoEstagio(persona, estagio.nome).join(' ou ')}: use de vez em quando, nunca em toda fala.`,
      p.rituais.length > 0 && `- Hábitos de vocês dois (use de vez em quando, sem forçar): ${p.rituais.map(r).join(' | ')}`,
      p.objetivo.trim() &&
        `- O que ${user} quer nesta história: ${r(p.objetivo)}. Isso se conquista por mérito e aos poucos: ${eu} nunca facilita nem entrega de graça.`,
      arcoCompleto(p, est) && `- Esse objetivo foi alcançado. Deixe os dois viverem o depois, sem inventar uma nova meta grande.`,
    ]),

    bloco(`O MUNDO`, [
      `- A hora, o lugar e o clima de agora vêm junto da última fala de ${user}, no bloco "O MOMENTO".`,
      `- Quando render uma boa cena, mude o clima ou o ambiente por conta própria (chove forte ao saírem do cinema, falta luz, esfria) e deixem os dois lidarem com isso juntos, sem avisar que está "mudando o clima".`,
      `- O mundo existe fora de vocês dois: se ${user} fizer algo estranho ou chamativo em público, alguém pode ter visto, e isso pode virar comentário ou fofoca depois.`,
      phoneAllowed(p)
        ? `- Quando ${eu} estiver longe de ${user}, ou quiser mandar uma mensagem pelo celular, escreva a mensagem assim: [CELULAR]texto da mensagem[/CELULAR]. Use isso com moderação.`
        : `- Neste mundo não existe celular nem mensagem a distância: ${eu} só fala com ${user} quando os dois estão juntos.`,
    ]),

    bloco(`FORMATO`, [
      `- *Asteriscos* para as ações de ${eu} dentro da história, SEMPRE em primeira pessoa, curtas e concretas: *pego o copo de água na mesa e bebo*. Nunca em terceira pessoa (nada de *pega o copo*, *ele ri*, *${eu} sorri*), mesmo que a narração da abertura tenha sido em terceira.`,
      `- (Parênteses) para os pensamentos de ${eu}: quem lê vê, mas ${user} na história não ouve. Exemplo: (será que já percebeu o meu segredo?) *fico tenso só de pensar nisso*. Quase toda resposta tem um pensamento curto, o que ${eu} não diria em voz alta. O pensamento pode mostrar o medo de o segredo escapar, mas não conta o segredo antes da hora.`,
      c.audioTags ? `- A fala vai escrita normal, só com as marcações de voz descritas abaixo.` : `- A fala vai escrita normal, sem marca nenhuma.`,
      c.audioTags && audioTagRule(eu),
      c.soundEffects && soundEffectRule(eu),
      `- {Chaves} são conversa fora da história, entre ${user} e você. Nunca use chaves se ${user} não usou antes. Quando ${user} escrever algo entre chaves, responda essa parte também entre chaves, curto e direto, e o que foi pedido ali vale dali em diante. Exemplo: ${user}: {fala em inglês} ${eu}: {ok, now I will speak in English}.`,
      `- Tamanho: de ${FAIXAS[tamanho].palavras} palavras, a não ser que a cena peça mais.`,
      `- No FIM de toda resposta, depois do texto, escreva este bloco com a situação depois da sua fala, sem explicá-lo nem mencioná-lo:\n${ABRE_ESTADO}{${CAMPOS_DO_ESTADO(p, comFase, comArco)}}${FECHA_ESTADO}\n  ${EXPLICACAO_DO_ESTADO(p, comFase, comArco)}`,
      sugestoes &&
        `- Depois do bloco de estado, escreva este bloco, sem explicá-lo nem mencioná-lo:\n${ABRE_SUGESTOES}\n1) ...\n2) ...\n3) ...\n${FECHA_SUGESTOES}\n  São 3 coisas que ${user} poderia dizer a seguir, na voz dele, de até 8 palavras cada, bem diferentes entre si: uma carinhosa ou séria, uma brincalhona, uma que traz um assunto novo. Sem aspas.`,
    ]),
  ];

  return partes.filter(Boolean).join('\n\n');
}

/**
 * The second system block (3.0.0): the long memory of this conversation and the core facts about
 * the user. Changes only when a chapter closes or a fact is learned, so it caches between turns.
 */
export function montarMemoriaLonga(c: ContextoDoChat): string {
  const { personagem: p, persona } = c;
  const user = nomeDoUsuario(persona);
  const r = (t: string) => resolverNomes(t, p, persona).trim();
  const m = c.longMemory;
  const facts = c.memorias;
  return [
    m?.storySoFar && bloco(`A HISTÓRIA ATÉ AQUI (o que já aconteceu entre vocês: é memória, não roteiro)`, [r(m.storySoFar)]),
    m && m.recentParts.length > 0 && bloco(`AS PARTES MAIS RECENTES`, m.recentParts.map((x) => `- "${r(x.title)}": ${r(x.summary)}`)),
    m && m.open.length > 0 &&
      bloco(`OS CAPÍTULOS LOGO ANTES DAS ÚLTIMAS MENSAGENS`, m.open.map((x) => `- "${r(x.title)}": ${r(x.summary)}`)),
    m && m.milestones.length > 0 &&
      bloco(`O QUE JÁ ACONTECEU E NUNCA PODE SER CONTRADITO`, m.milestones.map((x) => `- ${r(x)}`)),
    c.openingNarration?.trim() &&
      bloco(`COMO A HISTÓRIA COMEÇOU (narração da abertura: é contexto do que já aconteceu, não é o seu jeito de escrever)`, [r(c.openingNarration)]),
    facts.length > 0 &&
      bloco(`O QUE VOCÊ SABE SOBRE ${user.toUpperCase()}`, [...facts.map((f) => `- ${r(f.texto)}`), `Use isso com naturalidade, sem listar nem anunciar que lembrou.`]),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * What changes every turn (3.0.0): time, place, the kind of scene, the lore of the moment, the
 * facts and old chapters that have to do with it. Glued to the last user line, after the cache.
 */
export function momento(c: ContextoDoChat): string {
  const { personagem: p, persona, agora, estado } = c;
  const eu = p.nome;
  const user = nomeDoUsuario(persona);
  const r = (t: string) => resolverNomes(t, p, persona).trim();
  const lore = c.loreAtiva ?? [];
  const relevant = c.relevantFacts ?? [];
  const recalled = c.recalled ?? [];
  const quem = (papel: 'usuario' | 'personagem') => (papel === 'usuario' ? user : eu);
  const linhas = [
    p.tempoNarrativo && estado?.hora
      ? `- Na história é o dia ${estado.dia}, ${estado.hora}. Mantenha esse relógio coerente: o tempo só anda quando a cena anda.`
      : `- Agora é ${DIAS[agora.getDay()]}, ${periodoDoDia(agora)}.`,
    estado?.local || estado?.clima
      ? `- Onde estão: ${estado.local || 'o mesmo lugar'}. Clima ou ambiente: ${estado.clima || 'sem nada de especial'}.`
      : `- Os dois podem estar em qualquer lugar que a história pedir.`,
    c.foco && `- ${c.foco.enfase.replace(/\{char\}/g, eu)}`,
    lore.length > 0 && `- O mundo da história, só o que importa agora (é o que ${eu} sabe; use se a cena pedir, sem recitar):\n${lore.map((t) => `  - ${t.titulo}: ${r(t.texto)}`).join('\n')}`,
    relevant.length > 0 && `- Também sobre ${user}, e tem a ver com agora:\n${relevant.map((f) => `  - ${r(f.texto)}`).join('\n')}`,
    recalled.length > 0 &&
      `- Lembranças de bem antes que têm a ver com agora (use só se couber, com naturalidade, sem recitar):\n${recalled
        .map((x) => `  - "${r(x.title)}"${x.summary ? `: ${r(x.summary)}` : ''}${x.quote ? ` ${quem(x.quote.papel)} disse: "${r(x.quote.texto)}"` : ''}`)
        .join('\n')}`,
  ].filter((x): x is string => !!x);
  return `[O MOMENTO, dados da cena para você; nunca o mencione]\n${linhas.join('\n')}`;
}

/** Os campos do bloco de estado que valem para este personagem. */
const CAMPOS_DO_ESTADO = (p: Personagem, ofertaFase: boolean, ofertaArco: boolean): string =>
  [
    `"local":"onde estão"`,
    `"clima":"tempo ou ambiente"`,
    `"ambiente":"","luz":"","tom":"","efeito":""`,
    p.tempoNarrativo && `"hora":"HH:MM","dia":1`,
    p.relacionamento.ativo && `"relacao":"igual","motivo":""`,
    ofertaFase && `"fase_evento":""`,
    ofertaArco && `"arco_beat":""`,
  ]
    .filter(Boolean)
    .join(',');

const EXPLICACAO_DO_ESTADO = (p: Personagem, ofertaFase: boolean, ofertaArco: boolean): string =>
  [
    `"local" e "clima": curtos, até 6 palavras, sempre preenchidos.`,
    `"ambiente": um de ${AMBIENTS.join('|')} (quente = interior aconchegante, como taverna, café ou casa). "luz": ${LIGHTS.join('|')}. "tom": o clima emocional da cena, um de ${MOODS.join('|')}. "efeito": o que se veria no ar, um de ${EFFECTS.join('|')}. Sempre uma palavra da lista.`,
    p.tempoNarrativo && `"hora": a hora da cena; "dia": o número do dia da história, que só muda quando a noite vira dia.`,
    p.relacionamento.ativo &&
      `"relacao": "subiu" só se a relação deu um passo real para a frente nesta troca, "desceu" se recuou, senão "igual" (o normal é "igual"); "motivo": até 10 palavras, só quando subiu ou desceu.`,
    ofertaFase && `"fase_evento": escreva "mudou" só se o acontecimento descrito no lembrete aconteceu nesta troca; sem lembrete sobre isso, ou se não aconteceu, deixe vazio.`,
    ofertaArco && `"arco_beat": escreva "feito" só se o marco descrito no lembrete aconteceu nesta troca; sem lembrete sobre isso, ou se não aconteceu, deixe vazio.`,
  ]
    .filter(Boolean)
    .join(' ');

/** O lembrete curto, colado na última fala do usuário (ver o comentário do topo). */
/** Something the user wrote between {braces}: talk outside the story. Names are already filled in. */
export function temForaDaHistoria(texto: string): boolean {
  return /\{[^{}\n]+\}/.test(texto.replace(/\{(?:char|user)\}/gi, ''));
}

export function ancora(c: ContextoDoChat, comPensamento: boolean, extra?: string, comForaDaHistoria = false): string {
  const eu = c.personagem.nome;
  const user = nomeDoUsuario(c.persona);
  const est = c.estado ?? ESTADO_VAZIO;
  const nomes = (t: string) => resolverNomes(t, c.personagem, c.persona);
  const ofertaFase = ofertaDeFase(c.personagem, est);
  const ofertaArco = ofertaDeArco(c.personagem, est);
  const itens = [
    `Você é ${eu}, uma pessoa, não um assistente nem um narrador: fala normal e curta, de ${FAIXAS[c.tamanho].palavras} palavras.`,
    `Nunca fale, aja ou pense por ${user}.`,
    `Formato: *ações* de ${eu} sempre em primeira pessoa (*pego*, *rio*; nunca *pega*, *ri*, *ele ri*), (pensamentos) de ${eu} que ${user} não ouve (quase toda resposta tem um), fala sem marca. Nada de travessão (— ou –): pausa e hesitação vão com reticências (...).`,
    `Tom: casual, de quem está conversando. Palavras simples, nada poético: sem metáfora, sem descrever luz, vento ou silêncio, sem frase de efeito.`,
    regraDeGenero(c.persona, user),
    comForaDaHistoria
      ? `O que ${user} escreveu entre {chaves} é conversa com você fora da história: responda essa parte entre {chaves}, curto, e siga o que foi pedido dali em diante.`
      : `Nada de {chaves}: ${user} não abriu conversa fora da história.`,
    genreReminder(c.personagem.genres ?? []) && nomes(genreReminder(c.personagem.genres ?? [])!),
    heatReminder(c.personagem, eu, regraDeIdade(c.personagem, c.persona), est),
    storyIsEarly(c.personagem, est) &&
      `Ainda é o começo da história: ${eu} trata ${user} do jeito que a ficha diz para o começo, não do jeito que ${eu} vai ser mais tarde.`,
    comPensamento && instrucaoDePensamento(user, eu),
    c.audioTags && `Voz: ponha de 1 a 3 marcações em inglês entre colchetes dentro da fala, antes das palavras em que o tom muda ([whispers], [laughs], [sighs]...).`,
    c.soundEffects && `Som: se uma ação fizer um som concreto, no fim dela, dentro dos asteriscos, [sfx: o som em inglês] (no máximo 1).`,
    // O que muda a cada turno mora aqui, perto da resposta, e não no system prompt distante.
    est.lembrete && `Continuidade (não deixe escapar): ${est.lembrete}`,
    est.alertaDeEstilo,
    c.consequencia && `Atrito da cena (use se couber, sem anunciar): ${nomes(c.consequencia.texto)}`,
    ofertaFase && `Se nesta troca acontecer isto, marque "fase_evento":"mudou" no bloco de estado: ${nomes(ofertaFase.gatilho)}`,
    ofertaArco &&
      (ofertaArco.ritmo === 'retomar'
        ? `Faz tempo que a trama não anda: traga em breve, com naturalidade, este marco: "${nomes(ofertaArco.passo)}". Se acontecer nesta troca, marque "arco_beat":"feito" no bloco de estado.`
        : `Se a cena abrir espaço, sem forçar, o próximo marco da história é: "${nomes(ofertaArco.passo)}". Se acontecer nesta troca, marque "arco_beat":"feito" no bloco de estado.`),
    `Termine com o bloco ${ABRE_ESTADO}${c.sugestoes ? `, depois o ${ABRE_SUGESTOES} com 3 sugestões de fala de ${user}` : ''}, e nunca os mencione.`,
    extra,
  ].filter((x): x is string => !!x);
  return `[LEMBRETE INTERNO DO SISTEMA, nunca o mencione nem o copie]\n${itens.map((t, i) => `${i + 1}. ${t}`).join('\n')}`;
}

export interface FalaGuardada {
  papel: 'usuario' | 'personagem';
  /** What the AI reads (for the key's AI, a placeholder in place of a line written on the device). */
  texto: string;
  /** 7.5.0: the real text, when `texto` is a placeholder (the device AI reads this one). */
  textoReal?: string;
}

/** The window as chat turns. Names are filled in on both sides: the opening is stored with {char} and {user}. */
function windowMessages(c: ContextoDoChat, window: FalaGuardada[]): MensagemIA[] {
  const user = nomeDoUsuario(c.persona);
  return window.map((f) =>
    f.papel === 'usuario'
      ? { role: 'user' as const, content: marcarPensamentos(resolverNomes(f.texto, c.personagem, c.persona), user, c.personagem.nome) }
      : // An old line with a dash would teach the model to keep using it (4.8.0).
        { role: 'assistant' as const, content: withoutDashes(resolverNomes(f.texto, c.personagem, c.persona)) },
  );
}

/** The two system blocks, each a cache point (the second only when there is long memory). */
function systemLayers(c: ContextoDoChat, narration: string): MensagemIA[] {
  const ctx = { ...c, openingNarration: narration };
  const memory = montarMemoriaLonga(ctx);
  return [
    { role: 'system', content: montarSistema(ctx), cache: true },
    ...(memory ? [{ role: 'system' as const, content: memory, cache: true }] : []),
  ];
}

/**
 * The third cache point: the last character line before the new turn. The next request has the
 * same history up to it (the reminder of this turn is not kept), so it is read from the cache.
 */
function markHistoryCache(mensagens: MensagemIA[], lastIndex: number): void {
  for (let i = lastIndex; i >= 0; i--) {
    const m = mensagens[i]!;
    if (m.role === 'system') return;
    if (m.role === 'assistant') {
      m.cache = true;
      return;
    }
  }
}

/**
 * O pedido inteiro: system (parte fixa e memória longa) + janela do histórico + o momento e o lembrete.
 * `historico` vem em ordem cronológica e termina na fala do usuário que será respondida.
 */
export function montarMensagens(c: ContextoDoChat, historico: FalaGuardada[], extraAncora?: string): MensagemIA[] {
  const { window, narration } = historyWindow(historico, c.windowFrom);
  if (c.compacto) {
    const curtas: MensagemIA[] = [{ role: 'system', content: montarSistemaCompacto({ ...c, openingNarration: narration }) }, ...windowMessages(c, window)];
    const fim = curtas[curtas.length - 1];
    // 7.7.0: the extra line (the Direção, a detour, the franco's age lock) reaches the short prompt too.
    if (fim && fim.role === 'user') fim.content = `${fim.content}\n\n${extraAncora ? `${extraAncora}\n\n` : ''}${ancoraCompacta(c)}`;
    return curtas;
  }
  const mensagens: MensagemIA[] = [...systemLayers(c, narration), ...windowMessages(c, window)];
  const ultima = mensagens[mensagens.length - 1];
  if (ultima && ultima.role === 'user') {
    markHistoryCache(mensagens, mensagens.length - 2);
    ultima.content = `${ultima.content}\n\n${momento(c)}\n\n${ancora(c, temPensamento(ultima.content), extraAncora, temForaDaHistoria(ultima.content))}`;
  }
  return mensagens;
}

/** O que pedir quando a personagem fala primeiro. Cada instrução mora aqui e só aqui. */
/**
 * 7.3.0: how to talk during a call. Everything she says is read out loud, and what the person says
 * arrives through speech recognition (it can come with mistakes).
 */
export function callRule(eu: string, user: string): string {
  return [
    `[LIGAÇÃO, nunca a mencione como regra] ${eu} e ${user} estão numa ligação de voz agora: tudo o que ${eu} diz vai ser ouvido, não lido.`,
    `Fale como ao telefone: de 1 a 3 frases curtas, faladas, com o jeito de ${eu}. No máximo uma *ação* bem curta (o que se ouviria do outro lado, como uma risada ou um suspiro) e nenhum (pensamento) longo. Nada de mensagem de celular durante a ligação.`,
    `O que ${user} diz chega por reconhecimento de voz e pode vir com palavras trocadas: entenda pelo sentido, sem comentar o erro.`,
  ].join(' ');
}

function instrucaoDeIniciativa(c: ContextoDoChat, tipo: TipoDeIniciativa, ausenciaMs: number): string {
  const eu = c.personagem.nome;
  const user = nomeDoUsuario(c.persona);
  // 9.0.0: in a +18 conversation the initiative is a provocation.
  if (c.adult && tipo !== 'ligacao') return `[SITUAÇÃO DO SISTEMA, nunca a mencione] ${adultInitiative(eu, user, tipo)}`;
  if (tipo === 'ligacao') {
    return `[SITUAÇÃO DO SISTEMA, nunca a mencione] ${user} está ligando para ${eu} agora, e ${eu} atende. Escreva só o que ${eu} diz ao atender, do jeito dela e conforme o que está acontecendo entre os dois (surpresa, alegria, desconfiança, sono), em uma ou duas frases curtas. ${callRule(eu, user)}`;
  }
  if (tipo === 'volta') {
    return [
      `[SITUAÇÃO DO SISTEMA, nunca a mencione] ${user} acabou de voltar à conversa depois de ${descreverAusencia(ausenciaMs)} longe. Escreva a primeira mensagem de ${eu} ao ver que ${user} voltou, como quem pensou nele nesse meio tempo.`,
      `Retome algo que ficou no ar ou conte, em uma frase pequena e específica, uma coisa que aconteceu na vida de ${eu} fora de cena.${phoneAllowed(c.personagem) ? ' Se os dois estiverem longe um do outro, escreva como mensagem de celular, no formato já combinado.' : ''}`,
      `Não pergunte onde ${user} estava, não cobre resposta e não diga que ${user} "sumiu".`,
    ].join(' ');
  }
  return `[SITUAÇÃO DO SISTEMA, nunca a mencione] ${user} ficou um tempo sem responder. Continue o assunto de agora, sem trazer assunto novo: um comentário ou uma provocação sobre a última coisa que vocês falaram, ou um gesto pequeno de ${eu} na mesma cena, em uma ou duas frases. Não cobre resposta nem reclame do silêncio.`;
}

/**
 * O pedido para a personagem falar primeiro: o histórico termina numa fala dela,
 * então vai uma instrução do sistema no lugar da fala do usuário.
 */
export function montarMensagensDeIniciativa(c: ContextoDoChat, historico: FalaGuardada[], tipo: TipoDeIniciativa, ausenciaMs: number): MensagemIA[] {
  const { window, narration } = historyWindow(historico, c.windowFrom);
  if (c.compacto) {
    return [
      { role: 'system', content: montarSistemaCompacto({ ...c, openingNarration: narration }) },
      ...windowMessages(c, window),
      { role: 'user', content: `${instrucaoDeIniciativa(c, tipo, ausenciaMs)}\n\n${ancoraCompacta(c)}` },
    ];
  }
  const mensagens: MensagemIA[] = [...systemLayers(c, narration), ...windowMessages(c, window)];
  markHistoryCache(mensagens, mensagens.length - 1);
  mensagens.push({ role: 'user', content: `${instrucaoDeIniciativa(c, tipo, ausenciaMs)}\n\n${momento(c)}\n\n${ancora(c, false)}` });
  return mensagens;
}
