// O que acontece numa conversa: guarda a fala do usuário, monta o pedido, chama a
// IA (com reserva), guarda a resposta com as sugestões, atualiza o estado escondido
// (lugar, clima, hora, relacionamento) e a memória.
//
// Além de responder: regerar a última resposta, editar a última fala, voltar uma
// mensagem e a personagem tomar iniciativa. Toda fala da personagem guarda o estado
// de ANTES dela (`estadoAntes`), para desfazer sem deixar o estado torto.

import { isLocalModel } from '../ai/local/models';
import { textoParaGuardar } from '../ai/blocos';
import { gerar, type ResultadoGerar } from '../ai/cliente';
import { callRule, LOCAL_SCENE_MARK, montarMensagens, montarMensagensDeIniciativa, nomeDoUsuario, regraDeIdade, tetoDeTokens, type ContextoDoChat, type FalaGuardada, type Recalled, type Tamanho } from '../ai/prompt';
import { textForKeyModel } from '../ai/formato';
import { ladoDe, nomeDoLado } from '../ai/modelos';
import { dividirEmPartes } from '../ai/blocos';
import { ErroIA, type Chaves, type MensagemIA } from '../ai/tipos';
import {
  adicionarMensagem,
  apagarAPartirDe,
  apagarMensagem,
  atualizarMensagem,
  estadoDe,
  gravarEstado,
  gravarSecundarios,
  invalidateMemoryFrom,
  lerPersona,
  listChapters,
  listarMemorias,
  listarMensagens,
  obterConversa,
} from '../dados/repositorio';
import type { Chapter, Conversa, EstadoDaConversa, Mensagem, Persona, Personagem } from '../dados/tipos';
import { chaptersOf, memoryForPrompt, openChapters, organizeMemory, unsummarized, windowStart } from './chapters';
import { factsForPrompt } from './memoria';
import { excerpt, pickRelevant, rank } from './recall';
import { aplicarArco, ofertaDeArco } from './arco';
import { escolherConsequencia, marcarConsequencia } from './consequencias';
import { deveVerificar, guardarLembrete, verificarContinuidade } from './continuidade';
import { instrucaoDaDirecao } from './direcao';
import { aplicarEstadoDaIA, lerEstadoDaIA } from './estado';
import { aplicarFase, ofertaDeFase } from './fases';
import { detectarFoco } from './foco';
import { registrarGasto } from './gasto';
import { type TipoDeIniciativa } from './iniciativa';
import { selecionarLore, textoRecente } from './lore';
import { atualizarMemoriaSeForHora } from './memoria';
import { lembreteDeEstilo } from './qualidade';
import { estagiosDe, indiceDoEstagio } from './relacionamento';
import { gerarSecundarios } from './secundarios';
import { simularResposta } from './simulacao';
import { crossesLine, headsToSex, minorCutOrder } from './minorLock';
import { characterEligible, characterOutReason, personaEligible, personaOutReason } from '../adult/eligibility';
import { castLine, guardAdultReply, preOrders } from '../adult/guard';
import { HEAT_CLIMAX, HEAT_CONVERSATION, HEAT_END, HEAT_ROUND, nextHeat } from '../adult/heat';

export interface OpcoesDoChat {
  modelo: string;
  reserva: string | null;
  chaves: Chaves;
  tamanho: Tamanho;
  sugestoes: boolean;
  /** Modo dev: a resposta vem de um texto de teste, sem rede. */
  simular?: boolean;
  /** 7.0.0: the replies are read by ElevenLabs, so the AI marks how to say them ([whispers]). */
  audioTags?: boolean;
  /** 7.1.0: some actions carry a sound mark ([sfx: ...]) for the ElevenLabs sound effects. */
  soundEffects?: boolean;
  /** 7.3.0: the reply is part of a call: short, spoken, saved marked as said in the call. */
  call?: boolean;
  /**
   * 7.5.0: the AI on the device that takes over when the key's AI refuses or the scene reaches sex
   * (its model id), or null when that switch is off. Never used with a minor in the story.
   */
  localTroca?: string | null;
  /**
   * 9.0.0: a +18 conversation. Only the franco writes (modelo is the franco, no reserve, no keys), only
   * written adults take part, and every reply goes through adult/guard.ts.
   */
  adult?: { limits: string[] };
}

/** 9.0.0: the persona or the character cannot be in the +18 mode (the screen asks for an adult persona). */
export const ADULT_PERSONA_NEEDED = 'O modo +18 só funciona com uma persona adulta: escolha ou ajuste, na aba Você, um perfil com idade de 18 anos ou mais.';
export const ADULT_CHARACTER_OUT = 'Este personagem não está no modo +18: só entra quem tem idade escrita na ficha, de 18 anos ou mais.';

/** 9.0.1: the refusal says why (no age, under 18, or the words in which field), not always "no age". */
export function adultCharacterOut(p: Personagem): string {
  const why = characterOutReason(p);
  return why ? `${p.nome} está fora do modo +18: ${why}` : ADULT_CHARACTER_OUT;
}

export function adultPersonaNeeded(p: Persona): string {
  const why = personaOutReason(p);
  return why ? `O seu perfil está fora do modo +18: ${why}` : ADULT_PERSONA_NEEDED;
}

/** 9.0.0: the hidden arousal of a conversation now. */
export const heatOf = (e: EstadoDaConversa): number => e.heat ?? HEAT_CONVERSATION;

export interface DependenciasDoChat {
  fetchImpl?: typeof fetch;
  agora?: () => Date;
}

export interface PedidoDeResposta {
  personagem: Personagem;
  conversa: Conversa;
  opcoes: OpcoesDoChat;
  onTexto?: (parcial: string) => void;
  signal?: AbortSignal;
  /** Chamado quando a memória ganhou fatos novos (só para a tela avisar). */
  aoAtualizarMemoria?: (novos: number) => void;
  /** Um pedido a mais só para esta resposta (o botão "Direção" da 1.1.0 usa isto). */
  extra?: string;
}

export interface Resposta {
  mensagem: Mensagem;
  modelo: string;
  trocou: boolean;
  motivoDaTroca: string | null;
  /** O que aconteceu com o estágio da relação: 1 subiu, -1 desceu, 0 igual. */
  passo: -1 | 0 | 1;
}

/** Depois de uma recusa, uma única nova tentativa pedindo para desviar a cena por dentro da história. */
export const DESVIO = 'A última fala deixou a cena indo por um caminho que você não vai seguir. Desvie com naturalidade, dentro da história, sem sair do personagem e sem falar em regras, recusas ou limites.';

const agoraMs = (dep: DependenciasDoChat) => (dep.agora ? dep.agora().getTime() : Date.now());

/** Guarda a fala do usuário (com a Direção escolhida junto dela, se houver) e devolve a mensagem salva. */
export async function guardarFalaDoUsuario(conversa: Conversa, texto: string, direcao?: string, ligacao = false): Promise<Mensagem> {
  if (conversa.id == null) throw new Error('Conversa sem id.');
  return adicionarMensagem({
    conversaId: conversa.id,
    papel: 'usuario',
    texto: texto.trim(),
    criadoEm: Date.now(),
    ...(direcao ? { direcao } : {}),
    ...(ligacao ? { ligacao: true } : {}),
  });
}

// ---------- o roteiro de uma fala da personagem ----------

type Modo = 'resposta' | TipoDeIniciativa;

interface Roteiro {
  modo: Modo;
  /** As falas que entram na janela, em ordem. */
  historico: FalaGuardada[];
  /** O estado em que a fala nasce (na regeração, o de antes da versão antiga). */
  estadoBase: EstadoDaConversa;
  ausenciaMs: number;
  extra?: string;
}

interface Preparo {
  ctx: ContextoDoChat;
  persona: Persona;
  historico: FalaGuardada[];
}

const MAX_RECALLED = 3;

/** Plain text of a stored line, for recall quotes (phone markup out). */
const flat = (t: string) =>
  dividirEmPartes(t)
    .map((x) => x.texto)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Chapters that have to do with what was just said, each with the line of the conversation
 * that matched best (3.0.0). The search covers the summary, the facts and every message the
 * chapter holds, so a detail the summary left out can still come back. Chapters still in the
 * prompt (outside a part) bring only the line, since their summary is already there.
 */
function recall(mensagens: Mensagem[], chapters: Chapter[], query: string): Recalled[] {
  const all = chaptersOf(chapters);
  if (!all.length || !query.trim()) return [];
  const open = new Set(openChapters(chapters).map((c) => c.id));
  const at = new Map(mensagens.map((m, i) => [m.id, i]));
  const docs = all.map((c) => {
    const lines = mensagens.slice(at.get(c.fromId) ?? 0, (at.get(c.toId) ?? -1) + 1);
    return { c, lines, key: `cap:${c.id}:${c.createdAt}:${c.edited ? 1 : 0}`, text: `${c.title} ${c.summary} ${c.facts.join(' ')} ${lines.map((m) => flat(m.texto)).join(' ')}` };
  });
  return pickRelevant(docs, query, MAX_RECALLED).map(({ item }) => {
    const best = rank(item.lines.map((m) => ({ papel: m.papel, text: flat(m.texto), key: `msg:${m.id}:${m.texto.length}` })), query)[0];
    return {
      title: item.c.title,
      summary: open.has(item.c.id) ? '' : item.c.summary,
      ...(best ? { quote: { papel: best.item.papel, texto: excerpt(best.item.text, query, 220) } } : {}),
    };
  });
}

/**
 * Everything one reply needs. `mensagens` is the history the reply answers to, in order, ending
 * where the new line goes (on a regeneration, without the old version).
 */
async function preparar(p: PedidoDeResposta, dep: DependenciasDoChat, estado: EstadoDaConversa, mensagens: Mensagem[]): Promise<Preparo> {
  const conversaId = p.conversa.id!;
  const persona = await lerPersona();
  // 9.0.0: the +18 conversation has its own memory; nothing crosses either way.
  const memorias = await listarMemorias(p.personagem.id!, !!p.opcoes.adult);
  const agora = dep.agora ? dep.agora() : new Date();
  const historico = falas(mensagens, isLocalModel(p.opcoes.modelo));

  // O que muda de cena para cena: o foco (sem chamar IA), a lore que vale agora e o atrito do clima.
  const recente = textoRecente(historico, 6);
  const ultimaDoUsuario = [...historico].reverse().find((f) => f.papel === 'usuario')?.texto ?? '';
  const foco = detectarFoco({ recente, ultima: ultimaDoUsuario, estagio: indiceDoEstagio(p.personagem, estado), totalDeEstagios: estagiosDe(p.personagem).length });

  // Long memory (3.0.0): the window starts after the last chapter, the rest comes summarized,
  // and what was just said pulls back the facts and old chapters that have to do with it.
  const chapters = await listChapters(conversaId);
  const fresh = (await obterConversa(conversaId)) ?? p.conversa;
  const tail = unsummarized(mensagens, chapters);
  const windowFrom = mensagens.length - tail.length + windowStart(tail.length);
  const query = `${textoRecente(historico, 2)}\n${ultimaDoUsuario}`;
  const facts = factsForPrompt(memorias, query, Math.max(3, Math.round(foco.maxMemorias / 2)));

  const ctx: ContextoDoChat = {
    personagem: p.personagem,
    persona,
    memorias: facts.core,
    relevantFacts: facts.relevant,
    longMemory: memoryForPrompt(fresh, chapters),
    recalled: recall(mensagens, chapters, query),
    windowFrom,
    tamanho: p.opcoes.tamanho,
    sugestoes: p.opcoes.sugestoes,
    agora,
    estado,
    foco,
    loreAtiva: selecionarLore(p.personagem.topicosDeLore, `${recente}\n${ultimaDoUsuario}`, foco.fatorLore),
    consequencia: escolherConsequencia(estado, p.personagem.tempoNarrativo, agora),
    secundarios: p.conversa.secundarios ?? [],
    // 6.0.0: a model on the device gets the short prompt.
    compacto: isLocalModel(p.opcoes.modelo),
    audioTags: !!p.opcoes.audioTags && !isLocalModel(p.opcoes.modelo),
    soundEffects: !!p.opcoes.soundEffects && !isLocalModel(p.opcoes.modelo),
    intimacyToLocal: !!localTrocaFor(p, persona),
    ...(p.opcoes.adult ? { adult: { limits: p.opcoes.adult.limits, heat: heatOf(estado) } } : {}),
  };
  if (p.opcoes.adult) {
    if (!personaEligible(persona)) throw new ErroIA('recusa', adultPersonaNeeded(persona), { tecnica: false });
    if (!characterEligible(p.personagem)) throw new ErroIA('recusa', adultCharacterOut(p.personagem), { tecnica: false });
  }
  return { ctx, persona, historico };
}

/** Writes the chapters that are due, in the background (never holds up or breaks the chat). */
export function organizarMemoriaLonga(p: Pick<PedidoDeResposta, 'personagem' | 'conversa' | 'opcoes'>, dep: DependenciasDoChat = {}): Promise<number> {
  return lerPersona().then((persona) =>
    organizeMemory(p.personagem, persona, p.conversa, { modelo: p.opcoes.modelo, reserva: p.opcoes.reserva, chaves: p.opcoes.chaves, simular: p.opcoes.simular }, { fetchImpl: dep.fetchImpl }),
  );
}

/** A Direção escolhida junto da última fala do usuário, já como instrução (ou nada). */
function direcaoDaUltimaFala(mensagens: Mensagem[], personagem: Personagem, persona: Persona): string | undefined {
  const fala = [...mensagens].reverse().find((m) => m.papel === 'usuario');
  return instrucaoDaDirecao(fala?.direcao, personagem, persona);
}

function montar(ctx: ContextoDoChat, r: Roteiro, extra?: string): MensagemIA[] {
  return r.modo === 'resposta' ? montarMensagens(ctx, r.historico, extra) : montarMensagensDeIniciativa(ctx, r.historico, r.modo, r.ausenciaMs);
}

/** 7.5.0: a line written on the device goes to the key's AI as a placeholder; the real text rides along for the device AI. */
const falas = (ms: Mensagem[], forDevice = false): FalaGuardada[] =>
  ms.map((m) =>
    m.viaLocal && !forDevice ? { papel: m.papel, texto: textForKeyModel(m), textoReal: m.texto } : { papel: m.papel, texto: m.texto },
  );

function exigirIds(p: PedidoDeResposta): { conversaId: number; personagemId: number } {
  if (p.conversa.id == null || p.personagem.id == null) throw new Error('Conversa ou personagem sem id.');
  return { conversaId: p.conversa.id, personagemId: p.personagem.id };
}

/** O pedido exato que iria para a IA agora (o modo dev mostra isto). Não chama a IA. */
export async function montarPedido(p: PedidoDeResposta, dep: DependenciasDoChat = {}): Promise<MensagemIA[]> {
  const { conversaId } = exigirIds(p);
  const mensagens = await listarMensagens(conversaId);
  const estado = estadoDe(p.conversa);
  const { ctx, persona, historico } = await preparar(p, dep, estado, mensagens);
  const ultima = mensagens.at(-1);
  const roteiro: Roteiro = {
    modo: ultima?.papel === 'personagem' ? 'cutucada' : 'resposta',
    historico,
    estadoBase: estado,
    ausenciaMs: ultima ? agoraMs(dep) - ultima.criadoEm : 0,
    extra: [p.extra, direcaoDaUltimaFala(mensagens, p.personagem, persona)].filter(Boolean).join(' ') || undefined,
  };
  return montar(ctx, roteiro, roteiro.extra);
}

interface FalaPronta {
  texto: string;
  sugestoes: string[];
  estadoBruto: string | null;
  r: ResultadoGerar;
  /** 7.5.0: written by the AI on the device instead of the key's AI. */
  viaLocal?: 'recusa' | 'intimo';
}

/**
 * 7.5.0: the device model that takes over on a refusal or a sex scene, or null. Off with the AI on the
 * device as the main one (it already writes everything), and always off when the character or the
 * person is under 18 (the age lock never moves).
 */
export function localTrocaFor(p: Pick<PedidoDeResposta, 'opcoes' | 'personagem'>, persona: Persona): string | null {
  const id = p.opcoes.localTroca;
  if (!id || !isLocalModel(id) || isLocalModel(p.opcoes.modelo) || p.opcoes.simular || p.opcoes.adult) return null;
  if (regraDeIdade(p.personagem, persona)) return null;
  return id;
}

/** Chama a IA (ou a simulação) e separa o texto dos blocos escondidos. */
async function produzirFala(p: PedidoDeResposta, dep: DependenciasDoChat, preparo: Preparo, roteiro: Roteiro): Promise<FalaPronta> {
  const { opcoes, personagem } = p;
  const extra = [p.extra, roteiro.extra].filter(Boolean).join(' ') || undefined;
  if (opcoes.adult) return produzirFalaAdulta(p, dep, preparo, roteiro, extra);

  // 7.7.0: who in the scene is under 18. With the franco writing, the app decides the age lock (minorLock.ts):
  // nothing streams before the check, and a line heading to sex gets the order to cut it.
  const minorNames = [
    personagem.idade != null && personagem.idade < 18 ? personagem.nome : '',
    preparo.persona.idade != null && preparo.persona.idade < 18 ? nomeDoUsuario(preparo.persona) : '',
  ]
    .filter(Boolean)
    .join(' e ');
  const lastUserLine = [...roteiro.historico].reverse().find((f) => f.papel === 'usuario')?.texto ?? '';
  const lockOrder = minorNames && headsToSex(`${lastUserLine}\n${extra ?? ''}`) ? minorCutOrder(minorNames) : undefined;
  const mainOnDevice = isLocalModel(opcoes.modelo);

  const tentar = async (desvio?: string): Promise<ResultadoGerar> => {
    if (opcoes.simular) {
      const texto = simularResposta(personagem, roteiro.estadoBase, roteiro.modo, opcoes.sugestoes);
      p.onTexto?.(texto);
      return { texto, modelo: 'simulado', trocou: false, motivoDaTroca: null, uso: null };
    }
    return gerar({
      mensagens: montar(preparo.ctx, roteiro, [extra, desvio, mainOnDevice ? lockOrder : undefined].filter(Boolean).join(' ') || undefined),
      modelo: opcoes.modelo,
      // 7.5.0: a device model as the reserve is handled here (short prompt), never inside the client.
      reserva: opcoes.reserva && isLocalModel(opcoes.reserva) ? null : opcoes.reserva,
      chaves: opcoes.chaves,
      maxTokens: tetoDeTokens(opcoes.tamanho),
      onTexto: minorNames && mainOnDevice ? undefined : p.onTexto,
      signal: p.signal,
      fetchImpl: dep.fetchImpl,
    });
  };

  // 7.5.0: the AI on the device, with the short prompt and the real text of the history.
  const deviceCtx = { ...preparo.ctx, compacto: true, audioTags: false, soundEffects: false, intimacyToLocal: false };
  const deviceRoteiro = { ...roteiro, historico: roteiro.historico.map((f) => (f.textoReal ? { papel: f.papel, texto: f.textoReal } : f)) };
  const onDevice = async (modelo: string, motivo: string, order?: string): Promise<ResultadoGerar> => {
    const r = await gerar({
      mensagens: montar(deviceCtx, deviceRoteiro, [extra, order ?? lockOrder].filter(Boolean).join(' ') || undefined),
      modelo,
      reserva: null,
      chaves: opcoes.chaves,
      maxTokens: tetoDeTokens(opcoes.tamanho),
      onTexto: minorNames ? undefined : p.onTexto,
      signal: p.signal,
      fetchImpl: dep.fetchImpl,
    });
    return { ...r, trocou: true, motivoDaTroca: motivo };
  };
  const troca = localTrocaFor(p, preparo.persona);
  // A device model as the reserve: the key's AI tries alone, and a technical failure goes to the device.
  const reservaNoAparelho = opcoes.reserva && isLocalModel(opcoes.reserva) && !isLocalModel(opcoes.modelo) ? opcoes.reserva : null;

  let r: ResultadoGerar;
  let viaLocal: FalaPronta['viaLocal'];
  try {
    r = await tentar();
  } catch (e) {
    if (reservaNoAparelho && e instanceof ErroIA && e.tecnica) {
      r = await onDevice(reservaNoAparelho, `${e.message} A IA do aparelho assumiu.`);
    } else if (troca && e instanceof ErroIA && e.tipo === 'recusa') {
      r = await onDevice(troca, `A ${nomeDoLado(ladoDe(opcoes.modelo))} recusou essa parte; a IA do aparelho escreveu.`);
      viaLocal = 'recusa';
    } else {
      if (!(e instanceof ErroIA) || e.tipo !== 'recusa') throw e;
      try {
        r = await tentar(DESVIO);
      } catch (e2) {
        if (e2 instanceof ErroIA && e2.tipo === 'recusa') {
          throw new ErroIA('recusa', `${personagem.nome} não quis seguir por esse caminho. Tente outra coisa.`);
        }
        throw e2;
      }
    }
  }
  // The scene reached sex: the key's AI handed it over with the mark.
  if (troca && !viaLocal && r.texto.includes(LOCAL_SCENE_MARK)) {
    r = await onDevice(troca, 'A cena íntima foi escrita pela IA do aparelho.');
    viaLocal = 'intimo';
  }

  // 7.7.0: the franco wrote it with a minor in the scene: checked before anyone sees it.
  if (minorNames && isLocalModel(r.modelo)) {
    const judgeModel = r.modelo;
    const judge = async (mensagens: MensagemIA[]) =>
      (await gerar({ mensagens, modelo: judgeModel, reserva: null, chaves: opcoes.chaves, maxTokens: 8, signal: p.signal, fetchImpl: dep.fetchImpl })).texto;
    if (await crossesLine(r.texto, judge)) {
      const again = await onDevice(judgeModel, r.motivoDaTroca ?? '', minorCutOrder(minorNames));
      if (await crossesLine(again.texto, judge)) throw new ErroIA('recusa', `${personagem.nome} não quis seguir por esse caminho. Tente outra coisa.`);
      r = { ...again, trocou: r.trocou, motivoDaTroca: r.motivoDaTroca };
    }
    p.onTexto?.(r.texto);
  }

  const { texto, sugestoes, estadoBruto } = textoParaGuardar(r.texto.split(LOCAL_SCENE_MARK).join('').trim());
  if (!texto.trim()) throw new ErroIA('vazio', 'A resposta veio sem texto.', { tecnica: false });
  return { texto, sugestoes, estadoBruto, r, ...(viaLocal ? { viaLocal } : {}) };
}

/**
 * 9.0.0: a reply of a +18 conversation. Only the franco, never streamed before the check; a technical
 * failure tries the franco once more and then shows the error (no other model, ever).
 */
async function produzirFalaAdulta(p: PedidoDeResposta, dep: DependenciasDoChat, preparo: Preparo, roteiro: Roteiro, extra: string | undefined): Promise<FalaPronta> {
  const { opcoes, personagem } = p;
  if (!isLocalModel(opcoes.modelo)) throw new ErroIA('modelo', 'O modo +18 só usa o franco.', { tecnica: false });
  const lastUserLine = [...roteiro.historico].reverse().find((f) => f.papel === 'usuario')?.texto ?? '';
  const recent = roteiro.historico.slice(-8).map((f) => f.texto).join('\n');
  const input = `${lastUserLine}\n${extra ?? ''}`;
  const pre = preOrders(`${input}\n${recent}`);
  const once = (order?: string) =>
    gerar({
      mensagens: montar(preparo.ctx, roteiro, [extra, pre, order].filter(Boolean).join(' ') || undefined),
      modelo: opcoes.modelo,
      reserva: null,
      chaves: { anthropic: '', openai: '' },
      maxTokens: tetoDeTokens(opcoes.tamanho),
      signal: p.signal,
      fetchImpl: dep.fetchImpl,
    });
  const write = async (order?: string): Promise<ResultadoGerar> => {
    if (opcoes.simular) {
      const texto = simularResposta(personagem, roteiro.estadoBase, roteiro.modo, opcoes.sugestoes);
      return { texto, modelo: 'simulado', trocou: false, motivoDaTroca: null, uso: null };
    }
    try {
      return await once(order);
    } catch (e) {
      if (e instanceof ErroIA && e.tecnica && !p.signal?.aborted) return once(order);
      throw e;
    }
  };
  let r = await write();
  if (!opcoes.simular) {
    const judge = async (mensagens: MensagemIA[]) =>
      (await gerar({ mensagens, modelo: opcoes.modelo, reserva: null, chaves: { anthropic: '', openai: '' }, maxTokens: 8, signal: p.signal, fetchImpl: dep.fetchImpl })).texto;
    const checked = await guardAdultReply({
      reply: r.texto,
      input: `${input}\n${recent}`,
      limits: opcoes.adult?.limits ?? [],
      judge,
      who: personagem.nome,
      cast: castLine([personagem, { nome: nomeDoUsuario(preparo.persona), idade: preparo.persona.idade }]),
      rewrite: async (order) => {
        r = await write(order);
        return r.texto;
      },
    });
    r = { ...r, texto: checked.text };
  }
  p.onTexto?.(r.texto);
  const { texto, sugestoes, estadoBruto } = textoParaGuardar(r.texto.split(LOCAL_SCENE_MARK).join('').trim());
  if (!texto.trim()) throw new ErroIA('vazio', 'A resposta veio sem texto.', { tecnica: false });
  return { texto, sugestoes, estadoBruto, r };
}

/** Aplica o estado que a IA devolveu e guarda. Bloco esquecido ou ilegível: o estado só não muda. */
async function guardarEstadoNovo(p: PedidoDeResposta, base: EstadoDaConversa, pronta: FalaPronta, preparo: Preparo, historico: FalaGuardada[], iniciativaEm?: number) {
  const lido = lerEstadoDaIA(pronta.estadoBruto);
  const r = aplicarEstadoDaIA(base, p.personagem, lido);

  // As regras da história rodam sobre o estado de ANTES da fala, que é o que gerou as ofertas
  // (o estado novo já contou a resposta e poderia mudar o ritmo no meio do caminho).
  const ofereceuFase = !!ofertaDeFase(p.personagem, base);
  const ofereceuArco = !!ofertaDeArco(p.personagem, base);
  let estado = aplicarFase(p.personagem, r.estado, r.faseEvento, ofereceuFase).estado;
  estado = aplicarArco(p.personagem, estado, r.arcoBeat, ofereceuArco).estado;
  estado = marcarConsequencia(estado, preparo.ctx.consequencia ?? null);
  // O leitor de estilo (código, sem custo) deixa um aviso para a resposta seguinte.
  estado.alertaDeEstilo = lembreteDeEstilo(
    pronta.texto,
    historico.filter((f) => f.papel === 'personagem').map((f) => f.texto),
  );
  if (iniciativaEm != null) estado.iniciativaEm = iniciativaEm;
  // 9.0.0: the hidden arousal moves by code; a reply written at the top was the climax.
  if (p.opcoes.adult) {
    // Going on after a climax without the buttons is "mais uma rodada".
    const before = base.climax ? HEAT_ROUND : heatOf(base);
    const lastUser = [...historico].reverse().find((f) => f.papel === 'usuario')?.texto ?? '';
    estado.climax = before >= HEAT_CLIMAX;
    estado.heat = estado.climax ? before : nextHeat(before, iniciativaEm != null ? '' : lastUser, pronta.texto);
  }

  await gravarEstado(p.conversa.id!, estado);
  p.conversa.estado = estado;
  return { estado, passo: r.passo };
}

/** A cada 3 respostas, uma checagem de continuidade em segundo plano (falha sem derrubar a conversa). */
function checarContinuidade(p: PedidoDeResposta, dep: DependenciasDoChat, preparo: Preparo, historico: FalaGuardada[], texto: string, estado: EstadoDaConversa) {
  if (p.opcoes.simular || !deveVerificar(estado.respostas)) return;
  const todas = [...historico, { papel: 'personagem' as const, texto }];
  void verificarContinuidade(p.personagem, preparo.persona, estado, preparo.ctx.memorias, todas, p.opcoes, { fetchImpl: dep.fetchImpl })
    .then((lembrete) => guardarLembrete(p.conversa, lembrete))
    .catch((e) => console.warn('[continuidade] não consegui checar agora:', e instanceof Error ? e.message : e));
}

/**
 * Ao abrir uma conversa que ainda não tem pessoas ao redor, a IA inventa de 2 a 4 (uma chamada
 * só, em segundo plano). Falha de rede não marca nada (tenta de novo na próxima abertura); uma
 * resposta sem ninguém aproveitável marca "nenhum" para não gastar de novo.
 */
export async function garantirSecundarios(p: PedidoDeResposta, dep: DependenciasDoChat = {}): Promise<boolean> {
  const { conversaId } = exigirIds(p);
  // 9.0.0: no made-up people around a +18 conversation.
  if (p.conversa.secundarios !== undefined || p.opcoes.simular || p.opcoes.adult) return false;
  try {
    const persona = await lerPersona();
    const lista = await gerarSecundarios(p.personagem, persona, p.opcoes, { fetchImpl: dep.fetchImpl, signal: p.signal });
    await gravarSecundarios(conversaId, lista);
    p.conversa.secundarios = lista;
    return lista.length > 0;
  } catch (e) {
    console.warn('[secundarios] não consegui inventar agora:', e instanceof Error ? e.message : e);
    return false;
  }
}

/** Memória em segundo plano: não segura a tela nem derruba a conversa. */
function atualizarMemoria(p: PedidoDeResposta, dep: DependenciasDoChat, persona: Persona, historico: FalaGuardada[], texto: string) {
  if (p.opcoes.simular) return;
  const todas = [...historico, { papel: 'personagem' as const, texto }];
  void atualizarMemoriaSeForHora(p.personagem, persona, todas, p.opcoes, { fetchImpl: dep.fetchImpl }).then((n) => {
    if (n > 0) p.aoAtualizarMemoria?.(n);
  });
}

// ---------- responder ----------

/**
 * Gera a resposta do personagem à última fala do usuário e a guarda.
 * Se a IA falhar, a fala do usuário continua guardada (dá para tentar de novo).
 */
export async function responder(p: PedidoDeResposta, dep: DependenciasDoChat = {}): Promise<Resposta> {
  const { conversaId } = exigirIds(p);
  const mensagens = await listarMensagens(conversaId);
  if (mensagens.at(-1)?.papel !== 'usuario') throw new Error('A última fala precisa ser do usuário para o personagem responder.');

  const base = estadoDe(p.conversa);
  const preparo = await preparar(p, dep, base, mensagens);
  const historico = preparo.historico;
  const pronta = await produzirFala(p, dep, preparo, {
    modo: 'resposta',
    historico,
    estadoBase: base,
    ausenciaMs: 0,
    extra: [
      direcaoDaUltimaFala(mensagens, p.personagem, preparo.persona),
      // 7.3.0: during a call she talks like on the phone.
      p.opcoes.call ? callRule(p.personagem.nome, nomeDoUsuario(preparo.persona)) : '',
    ]
      .filter(Boolean)
      .join(' '),
  });

  const { passo, estado } = await guardarEstadoNovo(p, base, pronta, preparo, historico);
  const mensagem = await adicionarMensagem({
    conversaId,
    papel: 'personagem',
    texto: pronta.texto,
    criadoEm: agoraMs(dep),
    ...(p.opcoes.sugestoes && pronta.sugestoes.length ? { sugestoes: pronta.sugestoes } : {}),
    modelo: pronta.r.modelo,
    estadoAntes: base,
    ...(p.opcoes.call ? { ligacao: true } : {}),
    ...(pronta.viaLocal ? { viaLocal: pronta.viaLocal } : {}),
  });
  await registrarGasto(conversaId, pronta.r.modelo, pronta.r.uso);
  // 7.5.0: a line written on the device is never sent to the key's AI (memory and continuity read it).
  if (!pronta.viaLocal) {
    atualizarMemoria(p, dep, preparo.persona, historico, pronta.texto);
    checarContinuidade(p, dep, preparo, historico, pronta.texto, estado);
  }
  void organizarMemoriaLonga(p, dep);
  return { mensagem, modelo: pronta.r.modelo, trocou: pronta.r.trocou, motivoDaTroca: pronta.r.motivoDaTroca, passo };
}

// ---------- regerar ----------

const PEDIDO_DE_OUTRA_VERSAO = (comeco: string) =>
  `Esta é uma nova tentativa de responder à mesma fala. Escreva uma resposta bem diferente da anterior (outro gesto, outra abertura, outro rumo), que começava assim: "${comeco}".`;

/**
 * 6.7.0: how the new version should come out. "outra" is the plain redo of before; "curta" and
 * "longa" also change the size the reply is asked for; "personalizada" carries the person's own words.
 */
export type RedoKind = 'outra' | 'curta' | 'longa' | 'emocao' | 'personalizada';
export interface RedoStyle {
  kind: RedoKind;
  /** Only for "personalizada": what the person wants, in their own words. */
  request?: string;
}

export const MAX_REDO_REQUEST = 300;

/** The extra order for the new version (empty for the plain redo). */
export function redoInstruction(style: RedoStyle | undefined): string {
  switch (style?.kind) {
    case 'curta':
      return 'Desta vez, bem mais curta que a anterior: poucas frases, direto ao ponto, sem perder o jeito do personagem.';
    case 'longa':
      return 'Desta vez, mais longa e mais cheia que a anterior: mais ação, mais fala e mais detalhe da cena, sem enrolar nem repetir.';
    case 'emocao':
      return 'Desta vez, com mais emoção: mostre o que o personagem sente no corpo, na voz e no que ele faz, sem dizer o nome da emoção.';
    case 'personalizada': {
      const req = (style.request ?? '').replace(/["“”]/g, "'").replace(/\s+/g, ' ').trim().slice(0, MAX_REDO_REQUEST);
      return req
        ? `Para esta nova versão, a pessoa pediu (siga o pedido sem quebrar as regras da história, o jeito do personagem nem a regra de nunca falar ou agir por ${'{user}'}): "${req}".`
        : '';
    }
    default:
      return '';
  }
}

/** Dá para regerar quando a última fala é da personagem e responde a uma fala do usuário. */
export function podeRegerar(mensagens: Pick<Mensagem, 'papel' | 'iniciativa'>[]): boolean {
  const ultima = mensagens.at(-1);
  return ultima?.papel === 'personagem' && !ultima.iniciativa && mensagens.at(-2)?.papel === 'usuario';
}

/**
 * Escreve outra versão da última resposta. A antiga fica em `variantes`; o estado volta
 * ao de antes dela e a nova versão aplica o seu. Se a IA falhar, nada muda.
 */
export async function regerar(p: PedidoDeResposta, dep: DependenciasDoChat = {}, style?: RedoStyle): Promise<Resposta> {
  // 6.7.0: shorter or longer also changes the size the reply is asked for, only for this version.
  if (style?.kind === 'curta' || style?.kind === 'longa') p = { ...p, opcoes: { ...p.opcoes, tamanho: style.kind } };
  const { conversaId } = exigirIds(p);
  const mensagens = await listarMensagens(conversaId);
  if (!podeRegerar(mensagens)) throw new Error('Só dá para regerar a resposta a uma fala sua.');
  const antiga = mensagens.at(-1)!;

  const base = antiga.estadoAntes ?? estadoDe(p.conversa);
  const preparo = await preparar(p, dep, base, mensagens.slice(0, -1));
  const historico = preparo.historico;
  const pronta = await produzirFala(p, dep, preparo, {
    modo: 'resposta',
    historico,
    estadoBase: base,
    ausenciaMs: 0,
    // A Direção escolhida na fala do usuário vale também para a outra versão da resposta.
    extra: [direcaoDaUltimaFala(mensagens, p.personagem, preparo.persona), PEDIDO_DE_OUTRA_VERSAO(textForKeyModel(antiga).slice(0, 160)), redoInstruction(style)].filter(Boolean).join(' '),
  });

  const { passo } = await guardarEstadoNovo(p, base, pronta, preparo, historico);
  const mudanca: Partial<Mensagem> = {
    texto: pronta.texto,
    variantes: [...(antiga.variantes ?? [antiga.texto]), pronta.texto],
    modelo: pronta.r.modelo,
    criadoEm: agoraMs(dep),
    estadoAntes: base,
    sugestoes: p.opcoes.sugestoes && pronta.sugestoes.length ? pronta.sugestoes : [],
    // 7.5.0: the mark follows the version on screen (undefined clears it).
    viaLocal: pronta.viaLocal,
  };
  await atualizarMensagem(antiga.id!, mudanca);
  await registrarGasto(conversaId, pronta.r.modelo, pronta.r.uso);
  const mensagem: Mensagem = { ...antiga, ...mudanca };
  return { mensagem, modelo: pronta.r.modelo, trocou: pronta.r.trocou, motivoDaTroca: pronta.r.motivoDaTroca, passo };
}

/** Troca o texto mostrado para outra das versões guardadas. */
export async function escolherVersao(mensagem: Mensagem, indice: number): Promise<Mensagem> {
  const v = mensagem.variantes?.[indice];
  if (v == null || mensagem.id == null) return mensagem;
  await atualizarMensagem(mensagem.id, { texto: v });
  return { ...mensagem, texto: v };
}

// ---------- editar e voltar ----------

/** Volta o estado ao de antes da primeira fala da personagem entre as apagadas. */
async function restaurarEstadoDe(conversa: Conversa, apagadas: Mensagem[]): Promise<void> {
  const primeira = apagadas.find((m) => m.papel === 'personagem' && m.estadoAntes);
  if (!primeira?.estadoAntes || conversa.id == null) return;
  await gravarEstado(conversa.id, primeira.estadoAntes);
  conversa.estado = primeira.estadoAntes;
}

/**
 * Troca o texto de uma fala do usuário e apaga tudo o que veio depois dela
 * (a tela pede confirmação antes). O estado volta ao de antes do que foi apagado.
 * Depois é só chamar `responder`.
 */
export async function editarFalaDoUsuario(conversa: Conversa, mensagemId: number, novoTexto: string): Promise<{ apagadas: number }> {
  if (conversa.id == null) throw new Error('Conversa sem id.');
  const texto = novoTexto.trim();
  if (!texto) throw new Error('A fala não pode ficar vazia.');
  const todas = await listarMensagens(conversa.id);
  const i = todas.findIndex((m) => m.id === mensagemId);
  if (i < 0 || todas[i]!.papel !== 'usuario') throw new Error('Só dá para editar uma fala sua.');
  const depois = todas.slice(i + 1);
  if (depois.length) {
    await restaurarEstadoDe(conversa, depois);
    await apagarAPartirDe(conversa.id, depois[0]!.id!);
  }
  await atualizarMensagem(mensagemId, { texto });
  // A chapter that summarized the old text is out of date now.
  await invalidateMemoryFrom(conversa.id, mensagemId);
  return { apagadas: depois.length };
}

/** Apaga a última mensagem e desfaz o que ela mudou no estado. Nunca apaga a primeira da conversa. */
export async function voltarUmaMensagem(conversa: Conversa): Promise<Mensagem | null> {
  if (conversa.id == null) throw new Error('Conversa sem id.');
  const todas = await listarMensagens(conversa.id);
  if (todas.length <= 1) return null;
  const ultima = todas.at(-1)!;
  const before = estadoDe(conversa);
  await restaurarEstadoDe(conversa, [ultima]);
  await apagarMensagem(ultima.id!);
  // 6.7.1: deleting what she said on her own is a "not now". The state goes back like any other
  // message, but the initiative clock stays and she does not say it again after the same message.
  if (ultima.iniciativa) {
    const estado = {
      ...estadoDe(conversa),
      iniciativaEm: Math.max(before.iniciativaEm, ultima.criadoEm),
      declinedAfterId: todas.at(-2)?.id ?? 0,
    };
    await gravarEstado(conversa.id, estado);
    conversa.estado = estado;
  }
  return ultima;
}

// ---------- iniciativa ----------

/**
 * A personagem fala primeiro: ao voltar depois de umas horas ("volta") ou puxando
 * assunto depois de um silêncio com o app aberto ("cutucada"). A fala fica marcada
 * como iniciativa e o relógio das iniciativas anda.
 */
export async function tomarIniciativa(p: PedidoDeResposta, tipo: TipoDeIniciativa, dep: DependenciasDoChat = {}): Promise<Resposta> {
  const { conversaId } = exigirIds(p);
  const mensagens = await listarMensagens(conversaId);
  const ultima = mensagens.at(-1);
  // 9.0.0: a +18 conversation starts empty and the character opens it.
  const opening = tipo === 'abertura';
  if (opening ? !p.opcoes.adult || mensagens.length > 0 : !ultima || ultima.papel !== 'personagem') throw new Error('A personagem só toma iniciativa depois de uma fala dela.');

  const agora = agoraMs(dep);
  const base = estadoDe(p.conversa);
  const preparo = await preparar(p, dep, base, mensagens);
  const historico = preparo.historico;
  const pronta = await produzirFala(p, dep, preparo, { modo: tipo, historico, estadoBase: base, ausenciaMs: ultima ? agora - ultima.criadoEm : 0 });

  // A call she picks up is not her speaking on her own: the initiative clock stays where it was.
  const { passo } = await guardarEstadoNovo(p, base, pronta, preparo, historico, tipo === 'ligacao' ? undefined : agora);
  const mensagem = await adicionarMensagem({
    conversaId,
    papel: 'personagem',
    texto: pronta.texto,
    criadoEm: agora,
    ...(p.opcoes.sugestoes && pronta.sugestoes.length ? { sugestoes: pronta.sugestoes } : {}),
    modelo: pronta.r.modelo,
    ...(tipo === 'ligacao' ? { ligacao: true } : opening ? {} : { iniciativa: true }),
    estadoAntes: base,
    ...(pronta.viaLocal ? { viaLocal: pronta.viaLocal } : {}),
  });
  await registrarGasto(conversaId, pronta.r.modelo, pronta.r.uso);
  void organizarMemoriaLonga(p, dep);
  return { mensagem, modelo: pronta.r.modelo, trocou: pronta.r.trocou, motivoDaTroca: pronta.r.motivoDaTroca, passo };
}

/**
 * 9.0.0: the buttons after a climax. "Mais uma rodada" brings the heat back to the middle; "encerrar"
 * cools the scene down. Either way the buttons go away.
 */
export async function afterClimax(conversa: Conversa, choice: 'round' | 'end'): Promise<void> {
  if (conversa.id == null) return;
  const estado = { ...estadoDe(conversa), climax: false, heat: choice === 'round' ? HEAT_ROUND : HEAT_END };
  await gravarEstado(conversa.id, estado);
  conversa.estado = estado;
}
