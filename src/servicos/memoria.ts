// Memória: de tempos em tempos a IA relê o que foi dito e guarda, em frases
// curtas, o que a personagem passou a saber sobre o usuário. Aparece na aba
// "o que ela sabe de você", onde o usuário pode apagar ou acrescentar.
//
// Decisões herdadas do P.AI 1:
// - o marco é gravado ANTES da chamada: se ela falhar, o app não repete a cada
//   mensagem queimando crédito; a próxima janela cobre o que ficou;
// - a falha da memória nunca atrapalha a conversa (só avisa no console);
// - o total é limitado, para a memória não crescer até pesar no prompt.
//
// From 3.0.0 (stories of up to 10,000 messages): past the limit the AI merges repeated and
// outdated facts instead of dropping the oldest ones, and the prompt gets the facts the person
// wrote, the most recent ones and the ones that have to do with the moment (recall.ts).

import { likesMemoryRule } from '../adult/prompt';
import { gerar, type OpcoesGerar } from '../ai/cliente';
import type { MensagemIA } from '../ai/tipos';
import { adicionarMemoria, apagarMemoria, lerAjuste, gravarAjuste, listarMemorias } from '../dados/repositorio';
import type { Memoria, Persona, Personagem } from '../dados/tipos';
import type { OpcoesDoChat } from './conversa';
import { pickRelevant } from './recall';

/** A cada quantas falas do usuário a memória é atualizada. */
export const INTERVALO_DE_MEMORIA = 8;
export const MAX_MEMORIAS = 150;
/** Merging goes down to this many facts, leaving room before the next merge. */
export const AFTER_MERGE = 110;
/** If merging fails, the oldest facts written by the AI go, only above this. */
export const HARD_LIMIT = 200;
/** Recent facts that always travel in the prompt (besides the ones the person wrote). */
export const RECENT_FACTS = 20;
const FALAS_LIDAS = 16;

export function normalizar(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lê um array JSON de textos de dentro da resposta da IA, mesmo com texto em volta. */
export function lerListaJson(resposta: string): string[] {
  const i = resposta.indexOf('[');
  const f = resposta.lastIndexOf(']');
  if (i < 0 || f <= i) return [];
  try {
    const dados: unknown = JSON.parse(resposta.slice(i, f + 1));
    if (!Array.isArray(dados)) return [];
    return dados.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter((x) => x.length > 0 && x.length <= 160);
  } catch {
    return [];
  }
}

/** Só o que é novo (mesmo texto normalizado não entra duas vezes). */
export function soOsNovos(existentes: string[], candidatos: string[]): string[] {
  const vistos = new Set(existentes.map(normalizar));
  const novos: string[] = [];
  for (const c of candidatos) {
    const n = normalizar(c);
    if (!n || vistos.has(n)) continue;
    vistos.add(n);
    novos.push(c);
  }
  return novos;
}

function pedido(personagem: Personagem, persona: Persona, existentes: string[], falas: { papel: string; texto: string }[], adult = false) {
  // Sem nome na persona, os fatos saem como "o usuário ..." (e não "você ..."), que lê bem em qualquer lugar.
  const user = persona.nome.trim() || 'o usuário';
  const sistema = [
    `Você organiza a memória de uma personagem de chat. Leia a conversa entre ${personagem.nome} e ${user} e liste FATOS NOVOS e duráveis sobre ${user}: gostos, rotina, família, medos, planos, nomes de pessoas e bichos, o que ${user} contou da vida, e momentos marcantes entre os dois.`,
    `Cada item: uma frase curta (até 15 palavras), em terceira pessoa, concreta ("${user} tem um gato chamado Pipoca"). Ignore o que já está na lista abaixo, conversa trivial e o que é só cena de roleplay sem importância.`,
    // 9.0.0: the memory of a +18 conversation also keeps what the person liked.
    adult ? likesMemoryRule(user) : '',
    `Responda SOMENTE com um array JSON de strings, e [] se não houver nada novo.`,
  ]
    .filter(Boolean)
    .join('\n');
  const jaSabe = existentes.length ? existentes.map((e) => `- ${e}`).join('\n') : '(nada ainda)';
  const conversa = falas.map((f) => `${f.papel === 'usuario' ? user : personagem.nome}: ${f.texto}`).join('\n');
  return [
    { role: 'system' as const, content: sistema },
    { role: 'user' as const, content: `JÁ SABE:\n${jaSabe}\n\nCONVERSA RECENTE:\n${conversa}` },
  ];
}

export interface DependenciasDeMemoria {
  fetchImpl?: typeof fetch;
}

/**
 * Se já passou o intervalo, atualiza a memória do personagem. Devolve quantos
 * fatos novos entraram (0 também quando nem era hora ou quando falhou).
 */
export async function atualizarMemoriaSeForHora(
  personagem: Personagem,
  persona: Persona,
  falas: { papel: 'usuario' | 'personagem'; texto: string }[],
  opcoes: OpcoesDoChat,
  dep: DependenciasDeMemoria = {},
): Promise<number> {
  const id = personagem.id;
  if (id == null) return 0;
  const adult = !!opcoes.adult;
  const doUsuario = falas.filter((f) => f.papel === 'usuario').length;
  const marcoChave = adult ? `memoria_marco_adulto_${id}` : `memoria_marco_${id}`;
  const marco = await lerAjuste<number>(marcoChave, 0);
  // Another line of the story can be shorter than the one that set the mark: start counting from it.
  if (doUsuario < marco) {
    await gravarAjuste(marcoChave, doUsuario);
    return 0;
  }
  if (doUsuario - marco < INTERVALO_DE_MEMORIA) return 0;

  await gravarAjuste(marcoChave, doUsuario);
  try {
    const existentes = (await listarMemorias(id, adult)).map((m) => m.texto);
    const base: Omit<OpcoesGerar, 'mensagens'> = {
      modelo: opcoes.modelo,
      reserva: opcoes.reserva,
      chaves: opcoes.chaves,
      maxTokens: 500,
      fetchImpl: dep.fetchImpl,
    };
    const r = await gerar({ ...base, mensagens: pedido(personagem, persona, existentes, falas.slice(-FALAS_LIDAS), adult) });
    const novos = soOsNovos(existentes, lerListaJson(r.texto));
    for (const texto of novos) await adicionarMemoria({ personagemId: id, texto, criadaEm: Date.now(), origem: 'ia', ...(adult ? { adult: true } : {}) });
    await limitar(id, base, personagem, persona, adult);
    return novos.length;
  } catch (e) {
    console.warn('[memoria] não consegui atualizar agora:', e instanceof Error ? e.message : e);
    return 0;
  }
}

export function mergeRequest(personagem: Personagem, persona: Persona, facts: string[], target: number): MensagemIA[] {
  const user = persona.nome.trim() || 'o usuário';
  return [
    {
      role: 'system',
      content: [
        `Você organiza a memória de ${personagem.nome} sobre ${user}. A lista ficou grande demais.`,
        `Junte os fatos repetidos ou que dizem a mesma coisa, apague o que ficou desatualizado (quando um fato mais novo contradiz um velho, fica o novo) e mantenha todo o resto, sem inventar nada.`,
        `Cada item: uma frase curta (até 18 palavras), em terceira pessoa. No máximo ${target} itens, na ordem do mais antigo para o mais novo.`,
        `Responda SOMENTE com um array JSON de strings.`,
      ].join('\n'),
    },
    { role: 'user', content: facts.map((f, i) => `${i + 1}. ${f}`).join('\n') },
  ];
}

/**
 * Passou do teto: a IA junta os fatos que ela mesma escreveu (o que o usuário escreveu fica
 * intacto). Se a junção falhar ou vier curta demais, nada muda; só acima do teto duro o mais
 * antigo sai, como antes.
 */
async function limitar(personagemId: number, base: Omit<OpcoesGerar, 'mensagens'>, personagem?: Personagem, persona?: Persona, adult = false): Promise<void> {
  const todas = await listarMemorias(personagemId, adult);
  if (todas.length <= MAX_MEMORIAS) return;
  const daIa = todas.filter((m) => m.origem === 'ia' && m.id != null);
  if (personagem && persona && daIa.length > 10) {
    try {
      const alvo = Math.max(10, AFTER_MERGE - (todas.length - daIa.length));
      const r = await gerar({ ...base, maxTokens: 3000, mensagens: mergeRequest(personagem, persona, daIa.map((m) => m.texto), alvo) });
      const juntos = lerListaJson(r.texto);
      // A list that came back tiny is a broken answer, not a merge: keep everything.
      if (juntos.length >= Math.min(alvo, daIa.length) * 0.4) {
        const agora = Date.now();
        for (const m of daIa) await apagarMemoria(m.id!);
        for (const [i, texto] of juntos.slice(0, alvo).entries()) await adicionarMemoria({ personagemId, texto, criadaEm: agora + i, origem: 'ia', ...(adult ? { adult: true } : {}) });
        return;
      }
    } catch (e) {
      console.warn('[memoria] não consegui juntar os fatos agora:', e instanceof Error ? e.message : e);
    }
  }
  let sobra = todas.length - HARD_LIMIT;
  for (const m of daIa) {
    if (sobra <= 0) break;
    await apagarMemoria(m.id!);
    sobra--;
  }
}

export interface FactsForPrompt {
  /** Always in the prompt (and stable between turns, for the cache): written by the person, plus the most recent. */
  core: Pick<Memoria, 'texto'>[];
  /** The other facts that have to do with this moment. */
  relevant: Pick<Memoria, 'texto'>[];
}

export function factsForPrompt(memorias: Pick<Memoria, 'texto' | 'origem'>[], query: string, relevantMax: number): FactsForPrompt {
  const byPerson = memorias.filter((m) => m.origem === 'usuario');
  const byAi = memorias.filter((m) => m.origem !== 'usuario');
  const recent = byAi.slice(-RECENT_FACTS);
  const older = byAi.slice(0, Math.max(0, byAi.length - RECENT_FACTS));
  const relevant = relevantMax > 0 ? pickRelevant(older.map((m) => ({ ...m, text: m.texto })), query, relevantMax, 0.8).map((r) => r.item) : [];
  return { core: [...byPerson, ...recent], relevant };
}
