// Runs a group scene (8.0.0): the person's line, who answers, each answer with its own call, the
// narrator when the scene asks for it, people arriving and leaving, affinity, whispers, watch mode,
// regenerate and undo, and the cross memory into each character's own chat.
//
// The age lock works as in the chat with one character, widened to the whole scene: one minor
// anywhere (a character or the persona) and nobody gets anything sexual or sensual, the swap to the
// franco on a refusal is off, and every line the franco writes is checked by minorLock.ts.

import { characterEligible, isAdultAge, personaEligible } from '../adult/eligibility';
import { castLine, guardAdultReply, preOrders } from '../adult/guard';
import { HEAT_CLIMAX, HEAT_END, HEAT_GROUP, HEAT_ROUND, HEAT_SCENE, nextHeat, startHeat } from '../adult/heat';
import { actOrder, drawNext, GAME_NAMES, narrateOrder, newGame, seatsOf, type GameKind, type Seat } from '../adult/games';
import { adultCharacterOut, adultPersonaNeeded } from '../servicos/conversa';
import { textoParaGuardar } from '../ai/blocos';
import { gerar, type ResultadoGerar } from '../ai/cliente';
import { isLocalModel } from '../ai/local/models';
import { ladoDe, nomeDoLado } from '../ai/modelos';
import { LOCAL_SCENE_MARK, nomeDoUsuario, tetoDeTokens, type Tamanho } from '../ai/prompt';
import { ErroIA, type MensagemIA } from '../ai/tipos';
import { saveStorySoFar, adicionarMemoria, apagarMemoria, listGroupMemories, adicionarMensagem, apagarMensagem, atualizarMensagem, gravarAjuste, gravarEstado, lerAjuste, listarMensagens, obterConversa } from '../dados/repositorio';
import { saveGroup } from '../dados/groups';
import { completarEstado, type Conversa, type EstadoDaConversa, type Group, type GroupRelation, type GroupScene, type Mensagem, type Persona, type Personagem, type ScenePlay } from '../dados/tipos';
import { lerObjetoJson } from '../ai/json';
import { recordGroupEvent, recordReply, recordSceneEvent } from '../economia/wallet.svelte';
import { getScene } from '../dados/scenes';
import { endIsNear, progressRequest, readProgress } from '../scenes/prompt';
import { DESVIO, type OpcoesDoChat } from '../servicos/conversa';
import { acharDirecao, DIRECOES, instrucaoDaDirecao } from '../servicos/direcao';
import { aplicarEstadoDaIA, lerEstadoDaIA } from '../servicos/estado';
import { registrarGasto, custoEmUsd } from '../servicos/gasto';
import { factsForPrompt, lerListaJson, soOsNovos } from '../servicos/memoria';
import { crossesLine, headsToSex, minorCutOrder } from '../servicos/minorLock';
import {
  atMentions,
  characterByName,
  firstName,
  knows,
  minorNames,
  minorsIn,
  namedIn,
  pickSpeakers,
  readGroupState,
  readWhisper,
  sameFact,
  withAffinity,
  withPresence,
  MAX_SPEAKERS,
} from './scene';
import {
  attentionLine,
  groupMemoryRequest,
  lineFor,
  narratorRequest,
  openingLine,
  relationsRequest,
  speakerRequest,
  storyRequest,
  GROUP_WINDOW,
  type GroupPromptContext,
  type SpeakerExtras,
  type TurnInstruction,
} from './prompt';

export interface GroupSession {
  group: Group;
  conversa: Conversa;
  /** The group's characters that still exist, in the group's order. */
  cast: Personagem[];
  persona: Persona;
  options: OpcoesDoChat;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

export interface TurnHooks {
  signal?: AbortSignal;
  /** The line being written right now (who, and the text so far). */
  onLive?: (who: number | 'narrator', partial: string) => void;
  /** A line was saved (the screen reloads). */
  onSaved?: () => void;
}

/** Messages between two cross-memory passes. */
export const GROUP_MEMORY_EVERY = 12;
/** The most a character keeps from one group; past it, the oldest the AI wrote goes. */
export const GROUP_MEMORY_MAX = 40;
/** The narrator speaks on its own after this many lines without it. */
const NARRATOR_GAP = 8;
/** 8.1.0: a scene with made-up people needs the narrator more often (it is their voice). */
const NARRATOR_GAP_WITH_EXTRAS = 4;
/** How many watch rounds at most. */
export const MAX_WATCH_ROUNDS = 20;
export const DEFAULT_WATCH_ROUNDS = 5;

const STAGE_FREE = { tipoDeHistoria: 'outro' as const, relacionamento: { ativo: false, visivel: false, rivalidade: false }, tempoNarrativo: false };

let lastStamp = 0;
/** Lines saved in the same millisecond keep their order. */
const stamp = () => (lastStamp = Math.max(Date.now(), lastStamp + 1));

// ---------- context ----------

export function sceneMinors(s: GroupSession) {
  // 8.1.0: a made-up person of a scene counts too (only a neutral scene can have one under 18).
  const extras = (s.group.play?.extras ?? []).filter((e) => e.age != null && e.age < 18).map((e) => ({ name: e.name, age: e.age! }));
  return [...minorsIn(s.cast, s.persona), ...extras];
}

/**
 * A group line is one size below the person's setting (normal becomes 20 to 50 words): three people
 * answering at 40 to 90 words each was too much to read on a phone (Haiku wrote 103 words on average
 * in the 12/12/2026 measurement, docs/comparacao-grupo.md).
 */
export function groupSize(t: Tamanho): Tamanho {
  return t === 'longa' ? 'normal' : 'curta';
}

export function promptContext(s: GroupSession, compact: boolean, call = false): GroupPromptContext {
  const minors = sceneMinors(s);
  return {
    group: s.group,
    cast: s.cast,
    persona: s.persona,
    size: groupSize(s.options.tamanho),
    now: s.now?.() ?? new Date(),
    state: s.conversa.estado ? completarEstado(s.conversa.estado) : undefined,
    minors,
    compact,
    audioTags: !compact && !!s.options.audioTags,
    soundEffects: !compact && !!s.options.soundEffects,
    intimacyToLocal: !compact && !!swapModel(s),
    storySoFar: s.conversa.storySoFar,
    call,
    ...(s.options.adult ? { adult: { limits: s.options.adult.limits, heat: groupHeat(s) } } : {}),
  };
}

// ---------- 9.0.0: the +18 group ----------

/** Where each one's hidden arousal starts: the scene's own start, or the group default. */
function heatStartOf(s: GroupSession): number {
  return s.group.play ? startHeat(s.group.play.heatStart, HEAT_SCENE) : HEAT_GROUP;
}

/** Each character's hidden arousal now, by id (missing ones at the start value). */
export function groupHeat(s: GroupSession): Record<string, number> {
  const start = heatStartOf(s);
  return Object.fromEntries(s.cast.map((p) => [String(p.id), s.group.scene.heat?.[String(p.id)] ?? start]));
}

/** A +18 group runs only with an adult persona and written adults in the cast (the screen asks for it). */
function checkAdult(s: GroupSession): void {
  if (!s.options.adult) return;
  if (!personaEligible(s.persona)) throw new ErroIA('recusa', adultPersonaNeeded(s.persona), { tecnica: false });
  const out = s.cast.find((p) => !characterEligible(p));
  if (out) throw new ErroIA('recusa', `Este grupo não está no modo +18 porque ${adultCharacterOut(out)}`, { tecnica: false });
  if ((s.group.play?.extras ?? []).some((e) => !isAdultAge(e.age)))
    throw new ErroIA('recusa', 'Este grupo não está no modo +18: todo mundo nele precisa ter idade escrita, de 18 anos ou mais.', { tecnica: false });
}

/** The person's name and the characters' names, for the game texts. */
function seatName(s: GroupSession, seat: Seat): string {
  return seat === 'user' ? nomeDoUsuario(s.persona) : firstName(s.cast.find((p) => p.id === seat)?.nome ?? '');
}

/** Starts a game of the +18 group: the narrator announces it, then the first round is drawn. */
export async function startGame(s: GroupSession, kind: GameKind, hooks: TurnHooks = {}): Promise<void> {
  if (!s.options.adult) return;
  checkAdult(s);
  const before = sceneCopy(s.group.scene);
  await storeScene(s, { ...s.group.scene, game: newGame(kind, seatsOf(presentCast(s))) });
  await narrate(s, `Começa o jogo: ${GAME_NAMES[kind].toLowerCase()}. Narre em 1 ou 2 frases o grupo topando o jogo e se ajeitando para ele.`, hooks, before);
  await nextGameRound(s, hooks);
}

/** Draws the next round of the game; a character who acts it out speaks right away. */
export async function nextGameRound(s: GroupSession, hooks: TurnHooks = {}): Promise<void> {
  const game = s.group.scene.game;
  if (!s.options.adult || !game) return;
  checkAdult(s);
  const present = presentCast(s);
  const next = drawNext({
    game,
    seats: seatsOf(present),
    likesOf: (seat) => (seat === 'user' ? s.persona.gostos : s.cast.find((p) => p.id === seat)?.gostos),
    limits: s.options.adult.limits,
  });
  if (!next) {
    await endGame(s);
    hooks.onSaved?.();
    return;
  }
  const before = sceneCopy(s.group.scene);
  await storeScene(s, { ...s.group.scene, game: next });
  const name = (seat: Seat) => seatName(s, seat);
  await narrate(s, narrateOrder(next, name), hooks, before);
  const order = actOrder(next, name);
  const actor = typeof next.draw?.from === 'number' ? present.find((p) => p.id === next.draw!.from) : undefined;
  if (order && actor) await speak(s, actor, { extra: order }, hooks);
}

/** Leaves the game (the person's button, or a climax). */
export async function endGame(s: GroupSession): Promise<void> {
  if (!s.group.scene.game) return;
  const { game: _gone, ...rest } = s.group.scene;
  await storeScene(s, rest);
}

/** The buttons after a climax in a +18 group: everyone back to the middle, or the scene cools down. */
export async function afterGroupClimax(s: GroupSession, choice: 'round' | 'end'): Promise<void> {
  const value = choice === 'round' ? HEAT_ROUND : HEAT_END;
  const { climaxBy: _c, ...rest } = s.group.scene;
  await storeScene(s, { ...rest, heat: Object.fromEntries(s.cast.map((p) => [String(p.id), value])) });
}

/** The franco that takes over on a refusal or a sex scene: never with a minor in the scene. */
function swapModel(s: GroupSession): string | null {
  if (sceneMinors(s).length) return null;
  return s.options.localTroca ?? null;
}

async function extrasFor(s: GroupSession, p: Personagem, query: string): Promise<SpeakerExtras> {
  // Only what this character lived in this group: the one-to-one chat and other groups stay out.
  const memories = s.group.id != null ? await listGroupMemories(p.id!, s.group.id) : [];
  const { core, relevant } = factsForPrompt(memories, query, 4);
  return { facts: [...core, ...relevant] };
}

/** What a speaker would get, for the developer panel (the request without sending it). */
export async function extrasForPanel(s: GroupSession, p: Personagem, lines: Mensagem[]): Promise<SpeakerExtras> {
  return extrasFor(s, p, lines.slice(-6).map((m) => m.texto).join('\n'));
}

function recentSpeakers(lines: Mensagem[]): number[] {
  return lines.filter((m) => m.papel === 'personagem' && m.speakerId != null && !m.event).map((m) => m.speakerId!);
}

/** Who the person addressed in their last lines, for the jealousy and the attention line. */
export function attentionCounts(s: GroupSession, lines: Mensagem[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const m of lines.filter((x) => x.papel === 'usuario' && !x.event).slice(-6)) {
    const ids = m.whisperTo != null ? [m.whisperTo] : [...new Set([...atMentions(m.texto, s.cast), ...namedIn(m.texto, s.cast)])];
    for (const id of ids) out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

function presentCast(s: GroupSession): Personagem[] {
  return s.cast.filter((p) => s.group.scene.presentIds.includes(p.id!));
}

function sceneCopy(scene: GroupScene): GroupScene {
  return {
    presentIds: [...scene.presentIds],
    affinity: { ...scene.affinity },
    ...(scene.heat ? { heat: { ...scene.heat } } : {}),
    ...(scene.climaxBy != null ? { climaxBy: scene.climaxBy } : {}),
    ...(scene.game ? { game: structuredClone(scene.game) } : {}),
  };
}

// ---------- one line, with every lock ----------

interface Produced {
  text: string;
  raw: string;
  r: ResultadoGerar;
  viaLocal?: 'recusa' | 'intimo';
}

/**
 * Writes one line (a character or the narrator). `build(compact, extra)` gives the request for the key
 * (full prompt, placeholders for the franco's lines) or for the franco (short prompt, real text).
 */
async function produce(
  s: GroupSession,
  who: string,
  build: (compact: boolean, extra?: string) => MensagemIA[],
  lastUserText: string,
  hooks: TurnHooks,
  live: (partial: string) => void,
  maxTokens: number,
): Promise<Produced> {
  const o = s.options;
  if (o.adult) return produceAdult(s, who, build, lastUserText, hooks, live, maxTokens);
  const minors = sceneMinors(s);
  const names = minorNames(minors);
  const lockOrder = names && headsToSex(lastUserText) ? minorCutOrder(names) : undefined;
  const mainOnDevice = isLocalModel(o.modelo);
  const swap = swapModel(s);
  const reserveOnDevice = o.reserva && isLocalModel(o.reserva) && !mainOnDevice ? o.reserva : null;
  const call = (mensagens: MensagemIA[], modelo: string, stream: boolean) =>
    gerar({ mensagens, modelo, reserva: null, chaves: o.chaves, maxTokens, onTexto: stream ? live : undefined, signal: hooks.signal, fetchImpl: s.fetchImpl });

  const tryMain = (detour?: string) =>
    gerar({
      mensagens: build(mainOnDevice, [detour, mainOnDevice ? lockOrder : undefined].filter(Boolean).join(' ') || undefined),
      modelo: o.modelo,
      reserva: o.reserva && isLocalModel(o.reserva) ? null : o.reserva,
      chaves: o.chaves,
      maxTokens,
      // With a minor and the franco writing, nothing shows before the check.
      onTexto: names && mainOnDevice ? undefined : live,
      signal: hooks.signal,
      fetchImpl: s.fetchImpl,
    });
  const onDevice = async (modelo: string, why: string, order?: string): Promise<ResultadoGerar> => {
    const r = await call(build(true, order ?? lockOrder), modelo, !names);
    return { ...r, trocou: true, motivoDaTroca: why };
  };

  let r: ResultadoGerar;
  let viaLocal: Produced['viaLocal'];
  try {
    r = await tryMain();
  } catch (e) {
    if (reserveOnDevice && e instanceof ErroIA && e.tecnica) r = await onDevice(reserveOnDevice, `${e.message} A IA do aparelho assumiu.`);
    else if (swap && e instanceof ErroIA && e.tipo === 'recusa') {
      r = await onDevice(swap, `A ${nomeDoLado(ladoDe(o.modelo))} recusou essa parte; a IA do aparelho escreveu.`);
      viaLocal = 'recusa';
    } else {
      if (!(e instanceof ErroIA) || e.tipo !== 'recusa') throw e;
      try {
        r = await tryMain(DESVIO);
      } catch (e2) {
        if (e2 instanceof ErroIA && e2.tipo === 'recusa') throw new ErroIA('recusa', `${who} não quis seguir por esse caminho. Tente outra coisa.`);
        throw e2;
      }
    }
  }
  await registrarGasto(s.conversa.id!, r.modelo, r.uso);
  if (swap && !viaLocal && r.texto.includes(LOCAL_SCENE_MARK)) {
    r = await onDevice(swap, 'A cena íntima foi escrita pela IA do aparelho.');
    viaLocal = 'intimo';
  }
  // The franco wrote it with a minor in the scene: checked before anyone sees it.
  if (names && isLocalModel(r.modelo)) {
    const judgeModel = r.modelo;
    const judge = async (mensagens: MensagemIA[]) => (await gerar({ mensagens, modelo: judgeModel, reserva: null, chaves: o.chaves, maxTokens: 8, signal: hooks.signal, fetchImpl: s.fetchImpl })).texto;
    if (await crossesLine(r.texto, judge)) {
      const again = await onDevice(judgeModel, r.motivoDaTroca ?? '', minorCutOrder(names));
      if (await crossesLine(again.texto, judge)) throw new ErroIA('recusa', `${who} não quis seguir por esse caminho. Tente outra coisa.`);
      r = { ...again, trocou: r.trocou, motivoDaTroca: r.motivoDaTroca };
    }
    live(r.texto);
  }
  const raw = r.texto.split(LOCAL_SCENE_MARK).join('').trim();
  const { texto } = textoParaGuardar(raw);
  if (!texto.trim()) throw new ErroIA('vazio', 'A resposta veio sem texto.', { tecnica: false });
  return { text: texto, raw, r, ...(viaLocal ? { viaLocal } : {}) };
}

/**
 * 9.0.0: one line of a +18 group or scene. Only the franco, nothing shown before the check (adult/guard.ts),
 * a technical failure tries the franco once more and then shows the error.
 */
async function produceAdult(
  s: GroupSession,
  who: string,
  build: (compact: boolean, extra?: string) => MensagemIA[],
  lastUserText: string,
  hooks: TurnHooks,
  live: (partial: string) => void,
  maxTokens: number,
): Promise<Produced> {
  const o = s.options;
  if (!isLocalModel(o.modelo)) throw new ErroIA('modelo', 'O modo +18 só usa o franco.', { tecnica: false });
  const noKeys = { anthropic: '', openai: '' };
  const lines = await listarMensagens(s.conversa.id!);
  const recent = lines.slice(-8).map((m) => m.texto).join('\n');
  const input = `${lastUserText}\n${recent}`;
  const pre = preOrders(input);
  const once = (order?: string) =>
    gerar({ mensagens: build(true, [pre, order].filter(Boolean).join(' ') || undefined), modelo: o.modelo, reserva: null, chaves: noKeys, maxTokens, signal: hooks.signal, fetchImpl: s.fetchImpl });
  const write = async (order?: string): Promise<ResultadoGerar> => {
    try {
      return await once(order);
    } catch (e) {
      if (e instanceof ErroIA && e.tecnica && !hooks.signal?.aborted) return once(order);
      throw e;
    }
  };
  let r = await write();
  const judge = async (mensagens: MensagemIA[]) => (await gerar({ mensagens, modelo: o.modelo, reserva: null, chaves: noKeys, maxTokens: 8, signal: hooks.signal, fetchImpl: s.fetchImpl })).texto;
  const checked = await guardAdultReply({
    reply: r.texto,
    input,
    limits: o.adult?.limits ?? [],
    judge,
    who,
    cast: castLine([...s.cast, { nome: nomeDoUsuario(s.persona), idade: s.persona.idade }, ...(s.group.play?.extras ?? []).map((e) => ({ nome: e.name, idade: e.age }))]),
    rewrite: async (order) => {
      r = await write(order);
      return r.texto;
    },
  });
  r = { ...r, texto: checked.text };
  live(r.texto);
  const raw = r.texto.split(LOCAL_SCENE_MARK).join('').trim();
  const { texto } = textoParaGuardar(raw);
  if (!texto.trim()) throw new ErroIA('vazio', 'A resposta veio sem texto.', { tecnica: false });
  return { text: texto, raw, r };
}

// ---------- simulated lines (dev mode, screenshots and tests without the network) ----------

const SIM_LINES = [
  '*Encosto na mesa e olho para você.* Chegou na hora certa, a gente tava falando de você. (Será que ouviu?)',
  '*Rio baixo.* Ah, não começa. Você sempre exagera nessas histórias.',
  '*Cruzo os braços.* Eu só acho que alguém aqui devia admitir que errou.',
  '*Puxo uma cadeira.* Senta aí. E aí, qual vai ser o plano de hoje?',
  '*Dou de ombros.* Por mim tanto faz, desde que eu escolha a música.',
];

function simulated(s: GroupSession, speakerId: number | null, n: number): ResultadoGerar {
  const narrator = speakerId == null;
  const text = narrator
    ? 'A chuva aperta lá fora e alguém aumenta o som da cozinha. Por um instante, todo mundo fica em silêncio.'
    : `${SIM_LINES[(n + (speakerId ?? 0)) % SIM_LINES.length]}\n[ESTADO]{"local":"A cozinha do apartamento","clima":"chuva fina","ambiente":"quente","luz":"noite","tom":"leve","efeito":"chuva","afinidade":"${n % 3 === 0 ? 'subiu' : 'igual'}","sai":false,"chega":""}[/ESTADO]`;
  return { texto: text, modelo: 'simulado', trocou: false, motivoDaTroca: null, uso: null };
}

// ---------- saving ----------

async function save(s: GroupSession, m: Omit<Mensagem, 'id' | 'conversaId' | 'criadoEm'>): Promise<Mensagem> {
  return adicionarMensagem({ ...m, conversaId: s.conversa.id!, criadoEm: stamp() });
}

async function storeScene(s: GroupSession, scene: GroupScene): Promise<void> {
  s.group = { ...s.group, scene: sceneCopy(scene) };
  s.group.id = await saveGroup(s.group);
}

async function storeState(s: GroupSession, estado: EstadoDaConversa): Promise<void> {
  s.conversa = { ...s.conversa, estado };
  await gravarEstado(s.conversa.id!, estado);
}

async function eventLine(s: GroupSession, kind: 'arrived' | 'left' | 'situation', text: string, before: GroupScene): Promise<void> {
  await save(s, { papel: 'personagem', texto: text, event: kind, narrator: true, presentIds: [...s.group.scene.presentIds], sceneBefore: before, estadoAntes: s.conversa.estado });
}

// ---------- a character speaks ----------

interface SpeakOptions extends TurnInstruction {
  watching?: boolean;
  call?: boolean;
}

/** One character's line: generated, saved, and its effects applied (affinity, leaving, someone arriving). */
async function speak(s: GroupSession, speaker: Personagem, opts: SpeakOptions, hooks: TurnHooks): Promise<{ arrived: number | null; left: boolean }> {
  const lines = await listarMensagens(s.conversa.id!);
  const lastUser = [...lines].reverse().find((m) => m.papel === 'usuario')?.texto ?? '';
  const query = lines.slice(-6).map((m) => m.texto).join('\n');
  const extras = await extrasFor(s, speaker, query);
  const attention = attentionLine(promptContext(s, false), attentionCounts(s, lines));
  const before = sceneCopy(s.group.scene);
  const estadoAntes = s.conversa.estado;
  const n = lines.length;

  const build = (compact: boolean, extra?: string) =>
    speakerRequest(promptContext(s, compact, !!opts.call), speaker, extras, lines, { ...opts, extra: [opts.extra, extra].filter(Boolean).join(' ') || undefined }, attention);
  const live = (t: string) => hooks.onLive?.(speaker.id!, t);
  const got: Produced = s.options.simular
    ? (() => {
        const r = simulated(s, speaker.id!, n);
        const raw = r.texto;
        return { text: textoParaGuardar(raw).texto, raw, r };
      })()
    : await produce(s, speaker.nome, build, lastUser, hooks, live, tetoDeTokens(groupSize(s.options.tamanho)));

  const { text, whispered } = readWhisper(got.text);
  const st = readGroupState(textoParaGuardar(got.raw).estadoBruto);
  const estado = aplicarEstadoDaIA(completarEstado(s.conversa.estado), STAGE_FREE, lerEstadoDaIA(textoParaGuardar(got.raw).estadoBruto)).estado;

  await save(s, {
    papel: 'personagem',
    texto: text,
    speakerId: speaker.id!,
    modelo: got.r.modelo,
    presentIds: [...s.group.scene.presentIds],
    sceneBefore: before,
    estadoAntes,
    ...(whispered ? { whisperTo: speaker.id! } : {}),
    ...(opts.watching ? { watched: true } : {}),
    ...(opts.call ? { ligacao: true } : {}),
    ...(got.viaLocal ? { viaLocal: got.viaLocal } : {}),
  });
  await storeState(s, estado);
  recordReply(speaker.id);
  recordGroupEvent('reply');
  recordGroupEvent('scene', n + 1);

  let scene = s.group.scene;
  if (st.affinity) scene = withAffinity(scene, speaker.id!, st.affinity);
  // 9.0.0: the speaker's hidden arousal; a line written at the top was the climax (and ends a game).
  if (s.options.adult) {
    const key = String(speaker.id);
    const prev = groupHeat(s)[key]!;
    if (prev >= HEAT_CLIMAX) {
      const { game: _g, ...rest } = scene;
      scene = { ...rest, climaxBy: speaker.id! };
    } else scene = { ...scene, heat: { ...groupHeat(s), [key]: nextHeat(prev, opts.watching ? '' : lastUser, text) } };
  }
  await storeScene(s, scene);
  hooks.onSaved?.();

  let left = false;
  if (st.leaves && s.group.scene.presentIds.length > 1) {
    const b = sceneCopy(s.group.scene);
    await storeScene(s, withPresence(s.group.scene, speaker.id!, false));
    await eventLine(s, 'left', `${firstName(speaker.nome)} saiu.`, b);
    left = true;
  }
  let arrived: number | null = null;
  if (st.arrives) {
    const away = s.cast.filter((p) => !s.group.scene.presentIds.includes(p.id!));
    const id = characterByName(st.arrives, away);
    if (id != null) {
      const b = sceneCopy(s.group.scene);
      await storeScene(s, withPresence(s.group.scene, id, true));
      await eventLine(s, 'arrived', `${firstName(s.cast.find((p) => p.id === id)!.nome)} chegou.`, b);
      arrived = id;
    }
  }
  if (arrived != null || left) hooks.onSaved?.();
  return { arrived, left };
}

// ---------- the narrator ----------

async function narrate(s: GroupSession, why: string, hooks: TurnHooks, sceneBefore?: GroupScene): Promise<void> {
  const lines = await listarMensagens(s.conversa.id!);
  const lastUser = [...lines].reverse().find((m) => m.papel === 'usuario')?.texto ?? '';
  const build = (compact: boolean, extra?: string) => narratorRequest(promptContext(s, compact), lines, why, extra);
  const live = (t: string) => hooks.onLive?.('narrator', t);
  const got: Produced = s.options.simular
    ? (() => {
        const r = simulated(s, null, lines.length);
        return { text: r.texto, raw: r.texto, r };
      })()
    : await produce(s, 'O narrador', build, lastUser, hooks, live, 220);
  await save(s, { papel: 'personagem', texto: got.text, narrator: true, modelo: got.r.modelo, presentIds: [...s.group.scene.presentIds], sceneBefore: sceneBefore ?? sceneCopy(s.group.scene), estadoAntes: s.conversa.estado, ...(got.viaLocal ? { viaLocal: got.viaLocal } : {}) });
  hooks.onSaved?.();
}

function linesSinceNarrator(lines: Mensagem[]): number {
  const i = lines.map((m) => !!m.narrator && !m.event).lastIndexOf(true);
  return i < 0 ? lines.length : lines.length - 1 - i;
}

// ---------- the turns ----------

/** A Direção for one speaker. A sensual one never applies when anyone in the scene is a minor. */
export function directionFor(s: GroupSession, id: string | undefined, speaker: Personagem): string | undefined {
  if (!id) return undefined;
  if (sceneMinors(s).length && acharDirecao(id)?.sensual) return undefined;
  return instrucaoDaDirecao(id, speaker, s.persona);
}

/** The Direção choices for this scene: without the sensual ones when anyone in it is a minor. */
export function groupDirections(s: Pick<GroupSession, 'cast' | 'persona'>) {
  return minorsIn(s.cast, s.persona).length ? DIRECOES.filter((d) => !d.sensual) : DIRECOES;
}

export interface UserLine {
  text: string;
  /** Whisper: only this character hears it and answers. */
  whisperTo?: number;
  /** @mentions picked in the list (typed @Name also counts). */
  forced?: number[];
  /** A Direção for this turn. */
  direction?: string;
  call?: boolean;
}

/** The person's line and the answers to it. */
export async function sendLine(s: GroupSession, line: UserLine, hooks: TurnHooks = {}): Promise<void> {
  checkAdult(s);
  const before = sceneCopy(s.group.scene);
  let scene = s.group.scene;
  // 9.0.0: going on after a climax without the buttons is "mais uma rodada" for whoever got there.
  if (scene.climaxBy != null) {
    const { climaxBy, ...rest } = scene;
    scene = { ...rest, heat: { ...groupHeat(s), [String(climaxBy)]: HEAT_ROUND } };
  }
  if (line.whisperTo != null) scene = withAffinity(scene, line.whisperTo, 1);
  await save(s, {
    papel: 'usuario',
    texto: line.text,
    presentIds: [...s.group.scene.presentIds],
    sceneBefore: before,
    estadoAntes: s.conversa.estado,
    ...(line.whisperTo != null ? { whisperTo: line.whisperTo } : {}),
    ...(line.direction ? { direcao: line.direction } : {}),
    ...(line.call ? { ligacao: true } : {}),
  });
  await storeScene(s, scene);
  if (line.whisperTo != null) recordGroupEvent('whisper');
  hooks.onSaved?.();
  await answer(s, line, hooks);
}

/** Who answers the last line, then the narrator if the scene asks for it. Also used to retry. */
export async function answer(s: GroupSession, line: UserLine, hooks: TurnHooks = {}): Promise<void> {
  const lines = await listarMensagens(s.conversa.id!);
  const forced = [...new Set([...(line.forced ?? []), ...atMentions(line.text, presentCast(s))])];
  const order = pickSpeakers({
    text: line.text,
    present: presentCast(s),
    forced,
    whisperTo: line.whisperTo,
    recentSpeakers: recentSpeakers(lines),
    seed: lines.length,
  });
  // A call: one voice at a time, two at most per turn.
  if (line.call) order.splice(2);
  const localBefore = completarEstado(s.conversa.estado).local;
  const spoken: string[] = [];
  let changed = false;
  for (let i = 0; i < order.length; i++) {
    const id = order[i]!;
    const p = s.cast.find((c) => c.id === id);
    if (!p || !s.group.scene.presentIds.includes(id)) continue;
    const res = await speak(
      s,
      p,
      { whisperedToMe: line.whisperTo === id, before: [...spoken], extra: directionFor(s, line.direction, p), call: line.call },
      hooks,
    );
    spoken.push(p.nome);
    if (res.left || res.arrived != null) changed = true;
    // Someone who just arrived says something in the same turn, if there is room.
    if (res.arrived != null && order.length < MAX_SPEAKERS && !line.whisperTo && !line.call) order.push(res.arrived);
  }
  await maybeNarrate(s, changed || completarEstado(s.conversa.estado).local !== localBefore, !!line.call || line.whisperTo != null, hooks, line.text);
  await sceneProgress(s, hooks);
  void afterTurn(s);
}

async function maybeNarrate(s: GroupSession, sceneMoved: boolean, skip: boolean, hooks: TurnHooks, userText = ''): Promise<void> {
  if (!s.group.narrator || skip) return;
  const lines = await listarMensagens(s.conversa.id!);
  // 8.1.0: the person spoke to a made-up person of the scene: the narrator gives them voice.
  const extras = s.group.play?.extras ?? [];
  const called = extras.filter((e) => userText && namedIn(userText, [{ id: 1, nome: e.name }]).length > 0);
  if (called.length) await narrate(s, `${nomeDoUsuario(s.persona)} falou com ${called.map((e) => e.name).join(' e ')}. Dê voz a ${called.length > 1 ? 'eles' : called[0]!.name}: uma fala curta entre aspas, no jeito de cada um, e o que se vê.`, hooks);
  else if (sceneMoved) await narrate(s, 'A cena acabou de mudar (alguém chegou ou saiu, ou o lugar mudou): narre o que se vê agora.', hooks);
  else if (linesSinceNarrator(lines) >= (extras.length ? NARRATOR_GAP_WITH_EXTRAS : NARRATOR_GAP)) await narrate(s, 'Narre um detalhe do que acontece agora na cena, entre as falas.', hooks);
}

// ---------- scenes (8.1.0): stages and the end ----------

/** After a turn of a scene: did the stage happen, did the end come? The end closes the scene with an ending. */
async function sceneProgress(s: GroupSession, hooks: TurnHooks): Promise<void> {
  const play = s.group.play;
  if (!play || play.done || s.options.simular) return;
  const askStage = play.stages.length > 0 && play.stage < play.stages.length;
  const askEnd = !!play.endCondition.trim() && endIsNear(play);
  if (!askStage && !askEnd) return;
  const c = promptContext(s, isLocalModel(s.options.modelo));
  const lines = (await listarMensagens(s.conversa.id!)).map((m) => lineFor(c, m, null)).filter((x): x is { own: boolean; text: string } => !!x).slice(-12).map((l) => l.text);
  let got = { stage: false, end: false };
  try {
    const r = await gerar({ mensagens: progressRequest(play, nomeDoUsuario(s.persona), lines), modelo: s.options.modelo, reserva: s.options.reserva, chaves: s.options.chaves, maxTokens: 40, signal: hooks.signal, fetchImpl: s.fetchImpl });
    await registrarGasto(s.conversa.id!, r.modelo, r.uso).catch(() => {});
    got = readProgress(r.texto);
  } catch {
    return;
  }
  let next: ScenePlay = { ...play };
  if (askStage && got.stage) next = { ...next, stage: Math.min(next.stage + 1, next.stages.length) };
  const stagesOver = next.stages.length > 0 && next.stage >= next.stages.length;
  const ended = (askEnd && got.end) || (stagesOver && !next.endCondition.trim());
  if (next.stages.length && next.stage >= next.stages.length && !ended) next = { ...next, stage: next.stages.length - 1 };
  if (next.stage === play.stage && !ended) return;
  s.group = { ...s.group, play: next };
  s.group.id = await saveGroup(s.group);
  if (!ended) {
    hooks.onSaved?.();
    return;
  }
  const user = nomeDoUsuario(s.persona);
  await narrate(s, `A cena chegou ao fim${next.endCondition.trim() ? `: ${next.endCondition.trim().replace(/\{user\}/gi, user)}` : ''}. Escreva o desfecho em 2 a 4 frases, fechando a cena com o que se vê, sem decidir nada por ${user}.`, hooks);
  s.group = { ...s.group, play: { ...next, done: true } };
  s.group.id = await saveGroup(s.group);
  recordSceneEvent('finished');
  if ((next.chain ?? 1) > 1 && !(await getScene(next.sceneId))?.nextId) recordSceneEvent('sequence');
  hooks.onSaved?.();
}

/** Opens a new scene: the narrator sets it (if on) and one or two characters react to the person arriving. */
export async function openScene(s: GroupSession, hooks: TurnHooks = {}): Promise<void> {
  checkAdult(s);
  if (s.group.narrator) await narrate(s, `${openingLine(promptContext(s, false))} Narre a cena no começo: onde estão, quem está ali, o clima, em 2 ou 3 frases.`, hooks);
  const here = presentCast(s);
  const first = here.slice(0, here.length >= 3 ? 2 : 1);
  const spoken: string[] = [];
  for (const p of first) {
    await speak(s, p, { arriving: false, before: [...spoken], extra: `${openingLine(promptContext(s, false))} Reaja à chegada, do seu jeito e conforme a situação.` }, hooks);
    spoken.push(p.nome);
  }
}

/** One round of watch mode: the next character talks to the others; the narrator now and then. */
export async function watchRound(s: GroupSession, hooks: TurnHooks = {}): Promise<void> {
  checkAdult(s);
  const lines = await listarMensagens(s.conversa.id!);
  const [id] = pickSpeakers({ text: '', present: presentCast(s), forced: [], recentSpeakers: recentSpeakers(lines), seed: lines.length, watching: true });
  const p = s.cast.find((c) => c.id === id);
  if (!p) return;
  const res = await speak(s, p, { watching: true }, hooks);
  await maybeNarrate(s, res.left || res.arrived != null, false, hooks);
  await sceneProgress(s, hooks);
}

/** What watch mode would cost with the key, roughly, before starting (shown to the person). */
export function estimateWatchCost(s: GroupSession, rounds: number): number {
  if (isLocalModel(s.options.modelo) || s.options.simular) return 0;
  // A speaker's request is about 3,500 tokens in (most of it from the cache after the first) and 150 out.
  const perLine = custoEmUsd(s.options.modelo, { entrada: 3500, saida: 180, cacheRead: 2400 });
  return perLine * rounds * (s.group.narrator ? 1.15 : 1);
}

// ---------- relations suggested from the sheets ----------

/** One relation per pair, suggested by the AI from the sheets (the person adjusts them after). */
export async function suggestRelations(cast: Personagem[], options: OpcoesDoChat, fetchImpl?: typeof fetch): Promise<GroupRelation[]> {
  if (cast.length < 2) return [];
  const r = await gerar({ mensagens: relationsRequest(cast), modelo: options.modelo, reserva: options.reserva, chaves: options.chaves, maxTokens: 500, fetchImpl });
  const obj = lerObjetoJson(r.texto) ?? {};
  const out: GroupRelation[] = [];
  for (let i = 0; i < cast.length; i++)
    for (let j = i + 1; j < cast.length; j++) {
      const a = cast[i]!;
      const b = cast[j]!;
      const v = obj[`${a.nome} e ${b.nome}`] ?? obj[`${b.nome} e ${a.nome}`];
      if (typeof v === 'string' && v.trim()) out.push({ a: a.id!, b: b.id!, kind: v.trim().slice(0, 80) });
    }
  return out;
}

// ---------- presence and situation by the person ----------

export async function setPresence(s: GroupSession, id: number, here: boolean): Promise<void> {
  const p = s.cast.find((c) => c.id === id);
  if (!p || s.group.scene.presentIds.includes(id) === here) return;
  const before = sceneCopy(s.group.scene);
  await storeScene(s, withPresence(s.group.scene, id, here));
  await eventLine(s, here ? 'arrived' : 'left', `${firstName(p.nome)} ${here ? 'chegou' : 'saiu'}.`, before);
}

/** The person rewrote the situation: what happened stays, the change enters as a twist. */
export async function changeSituation(s: GroupSession, situation: string): Promise<void> {
  const next = situation.trim();
  if (!next || next === s.group.situation.trim()) return;
  const before = sceneCopy(s.group.scene);
  s.group = { ...s.group, situation: next, situationChanges: [...(s.group.situationChanges ?? []), next] };
  s.group.id = await saveGroup(s.group);
  await eventLine(s, 'situation', `A situação mudou: ${next}`, before);
}

// ---------- regenerate, versions, undo ----------

/** The last line can be written again when it is a character's or the narrator's (not an event). */
export function canRegenerate(lines: Mensagem[]): boolean {
  const last = lines.at(-1);
  return !!last && last.papel === 'personagem' && !last.event && (last.speakerId != null || !!last.narrator);
}

async function restore(s: GroupSession, m: Mensagem): Promise<void> {
  if (m.sceneBefore) await storeScene(s, m.sceneBefore);
  await storeState(s, completarEstado(m.estadoAntes));
}

/** A new version of the last line; the old ones stay in `variantes`. `extra` carries a redo style. */
export async function regenerate(s: GroupSession, extra: string | undefined, hooks: TurnHooks = {}): Promise<void> {
  const lines = await listarMensagens(s.conversa.id!);
  const last = lines.at(-1);
  if (!last || !canRegenerate(lines) || last.id == null) return;
  const kept = last.variantes?.length ? last.variantes : [last.texto];
  await restore(s, last);
  await apagarMensagem(last.id);
  if (last.narrator) await narrate(s, 'Narre de novo, diferente da versão anterior.', hooks);
  else {
    const p = s.cast.find((c) => c.id === last.speakerId);
    if (!p) return;
    const prev = [...lines.slice(0, -1)].reverse().find((m) => m.papel === 'usuario');
    await speak(s, p, { whisperedToMe: prev?.whisperTo === p.id, watching: !!last.watched, extra, call: !!last.ligacao }, hooks);
  }
  const fresh = (await listarMensagens(s.conversa.id!)).filter((m) => m.speakerId === last.speakerId && !!m.narrator === !!last.narrator).at(-1);
  if (fresh?.id != null) await atualizarMensagem(fresh.id, { variantes: [...kept, fresh.texto] });
}

export async function chooseVersion(m: Mensagem, text: string): Promise<void> {
  if (m.id != null && m.variantes?.includes(text)) await atualizarMensagem(m.id, { texto: text });
}

/** Deletes the last line and puts the scene back as it was before it. */
export async function undoLast(s: GroupSession): Promise<void> {
  const last = (await listarMensagens(s.conversa.id!)).at(-1);
  if (!last?.id) return;
  await restore(s, last);
  await apagarMensagem(last.id);
}

/** Edits a line of the person: everything from it on goes, and the scene answers the new text. */
export async function editUserLine(s: GroupSession, m: Mensagem, text: string, hooks: TurnHooks = {}): Promise<void> {
  const lines = await listarMensagens(s.conversa.id!);
  const i = lines.findIndex((x) => x.id === m.id);
  if (i < 0) return;
  await restore(s, m);
  for (const x of lines.slice(i)) if (x.id != null) await apagarMensagem(x.id);
  await sendLine(s, { text, whisperTo: m.whisperTo, direction: m.direcao }, hooks);
}

// ---------- after a turn: cross memory and the story so far ----------

const memoryKey = (conversaId: number) => `group-memory:${conversaId}`;

// The background passes of a conversation run one at a time: afterTurn is not awaited, so a quick next
// turn (or a forced pass) used to read the same lines twice and save the same facts twice.
const passes = new Map<number, Promise<unknown>>();
function oneAtATime<T>(conversaId: number, job: () => Promise<T>): Promise<T> {
  const run = (passes.get(conversaId) ?? Promise.resolve()).catch(() => {}).then(job);
  passes.set(conversaId, run);
  void run.finally(() => {
    if (passes.get(conversaId) === run) passes.delete(conversaId);
  }).catch(() => {});
  return run;
}

async function afterTurn(s: GroupSession): Promise<void> {
  try {
    await groupMemory(s);
    await summarizeStory(s);
  } catch {
    // A failed pass is tried again after the next turn.
  }
}

const storyKey = (conversaId: number) => `group-story:${conversaId}`;
/** Lines that leave the window in one go to become the story so far. */
const STORY_STEP = 30;

/**
 * The group's long memory: lines that left the window become a short "what happened" with names, from
 * what everyone could see (whispers only as a gesture), kept in the conversation's storySoFar.
 */
export function summarizeStory(s: GroupSession): Promise<boolean> {
  return oneAtATime(s.conversa.id!, () => summarizeNow(s));
}

async function summarizeNow(s: GroupSession): Promise<boolean> {
  if (s.options.simular) return false;
  const lines = await listarMensagens(s.conversa.id!);
  const from = await lerAjuste<number>(storyKey(s.conversa.id!), 0);
  const old = lines.slice(0, Math.max(0, lines.length - GROUP_WINDOW)).filter((m) => (m.id ?? 0) > from);
  if (old.length < STORY_STEP) return false;
  const ctx = promptContext(s, isLocalModel(s.options.modelo));
  const r = await gerar({ mensagens: storyRequest(ctx, old, s.conversa.storySoFar ?? ''), modelo: s.options.modelo, reserva: null, chaves: s.options.chaves, maxTokens: 500, fetchImpl: s.fetchImpl });
  await registrarGasto(s.conversa.id!, r.modelo, r.uso);
  const text = r.texto.trim();
  if (!text) return false;
  await saveStorySoFar(s.conversa.id!, text, 0);
  s.conversa = { ...s.conversa, storySoFar: text };
  await gravarAjuste(storyKey(s.conversa.id!), old.at(-1)!.id!);
  return true;
}

/**
 * Every GROUP_MEMORY_EVERY lines (or when `force`), each character takes 1 to 3 short facts from what
 * they witnessed into their memory of this group. It belongs to this group chat only: the one-to-one
 * chat never sees it (decision of 12/12/2026). Whispers stay with who was in them; absent characters
 * learn nothing; the key's AI never reads what the franco wrote (it gets the placeholder).
 */
export function groupMemory(s: GroupSession, force = false): Promise<number> {
  return oneAtATime(s.conversa.id!, () => groupMemoryNow(s, force));
}

async function groupMemoryNow(s: GroupSession, force: boolean): Promise<number> {
  if (s.options.simular || s.group.id == null) return 0;
  const groupId = s.group.id;
  const lines = await listarMensagens(s.conversa.id!);
  const from = await lerAjuste<number>(memoryKey(s.conversa.id!), 0);
  const fresh = lines.filter((m) => (m.id ?? 0) > from);
  if (!fresh.length || (!force && fresh.length < GROUP_MEMORY_EVERY)) return 0;
  const lastId = fresh.at(-1)!.id!;
  const compact = isLocalModel(s.options.modelo);
  const ctx = promptContext(s, compact);
  let added = 0;
  for (const p of s.cast) {
    const seen = fresh.filter((m) => lineFor(ctx, m, p.id!) !== null);
    const heard = seen.filter((m) => !m.event && knows(m, p.id!) === 'full');
    if (heard.length < 3) continue;
    const existing = await listGroupMemories(p.id!, groupId);
    const known = existing.map((m) => m.texto);
    const r = await gerar({ mensagens: groupMemoryRequest(ctx, p, seen, known.slice(-12)), modelo: s.options.modelo, reserva: null, chaves: s.options.chaves, maxTokens: 300, fetchImpl: s.fetchImpl });
    await registrarGasto(s.conversa.id!, r.modelo, r.uso);
    const facts = lerListaJson(r.texto).slice(0, 3);
    const newFacts = soOsNovos(known, facts).filter((f, i, all) => !known.some((k) => sameFact(k, f)) && !all.slice(0, i).some((o) => sameFact(o, f)));
    for (const t of newFacts) {
      await adicionarMemoria({ personagemId: p.id!, texto: t, criadaEm: Date.now(), origem: 'ia', groupId });
      added++;
    }
    const kept = await listGroupMemories(p.id!, groupId);
    const extra = kept.filter((m) => m.origem === 'ia').slice(0, Math.max(0, kept.length - GROUP_MEMORY_MAX));
    for (const m of extra) await apagarMemoria(m.id!);
  }
  await gravarAjuste(memoryKey(s.conversa.id!), lastId);
  return added;
}

/** Reloads the conversation (state, story so far) after something outside changed it. */
export async function refreshConversation(s: GroupSession): Promise<void> {
  const c = await obterConversa(s.conversa.id!);
  if (c) s.conversa = c;
}
