// Long memory of a conversation (3.0.0), built for stories of 100 to 10,000 messages.
//
// Layers, from the most detailed to the most compressed:
// - the history window: the last 20 to 60 messages, word for word. It moves in steps of 40,
//   never one message at a time, so the start of the prompt stays the same between steps and
//   the prompt cache keeps working;
// - chapters: every 40 messages that leave the window are summarized by the AI (title, summary,
//   facts worth recalling and the turning points that can never be contradicted);
// - parts: every 8 chapters (about 320 messages) are summarized again;
// - the story so far: one text written from all the parts, always in the prompt.
// On top of that, recall.ts brings back the old chapters that have to do with the moment.
//
// Everything here runs in the background and never holds up or breaks the chat: a failure
// waits a few minutes and tries again; the window alone keeps the conversation going.

import { textForKeyModel } from '../ai/formato';
import { dividirEmPartes } from '../ai/blocos';
import { gerar } from '../ai/cliente';
import { lerObjetoJson, listaDeTextos, texto } from '../ai/json';
import type { MensagemIA } from '../ai/tipos';
import { addChapter, listChapters, messagesAfter, obterConversa, saveStorySoFar } from '../dados/repositorio';
import type { Chapter, Conversa, Mensagem, Persona, Personagem } from '../dados/tipos';
import type { OpcoesDeCriacao } from './campos';

export const CHAPTER_SIZE = 40;
export const WINDOW_MIN = 20;
/** The window holds up to this many messages before the oldest 40 become a chapter. */
export const WINDOW_MAX = CHAPTER_SIZE + WINDOW_MIN;
export const PART_SIZE = 8;
/** Parts that also go into the prompt with their own summary, besides the story so far. */
export const RECENT_PARTS = 2;
export const MAX_MILESTONES = 40;
const RETRY_AFTER_MS = 5 * 60 * 1000;
const MAX_CHARS_PER_MESSAGE = 700;

// ---------- what is due (pure, tested) ----------

const sortChapters = (cs: Chapter[]) => [...cs].sort((a, b) => a.level - b.level || a.index - b.index);
export const chaptersOf = (cs: Chapter[]) => sortChapters(cs).filter((c) => c.level === 0);
export const partsOf = (cs: Chapter[]) => sortChapters(cs).filter((c) => c.level === 1);

/** The messages no chapter covers yet, in order. */
export function unsummarized<T extends Pick<Mensagem, 'id'>>(messages: T[], chapters: Chapter[]): T[] {
  const last = chaptersOf(chapters).at(-1);
  if (!last) return messages;
  const i = messages.findIndex((m) => m.id === last.toId);
  return i < 0 ? messages.filter((m) => (m.id ?? 0) > last.toId) : messages.slice(i + 1);
}

/** The next 40 messages to become a chapter, or null while the window still has room. */
export function dueChapter<T extends Pick<Mensagem, 'id'>>(messages: T[], chapters: Chapter[]): T[] | null {
  const tail = unsummarized(messages, chapters);
  return tail.length >= WINDOW_MAX ? tail.slice(0, CHAPTER_SIZE) : null;
}

/** The chapters still outside a part. */
export function openChapters(chapters: Chapter[]): Chapter[] {
  const covered = partsOf(chapters).length * PART_SIZE;
  return chaptersOf(chapters).filter((c) => c.index >= covered);
}

/** The next 8 chapters to become a part, or null. */
export function duePart(chapters: Chapter[]): Chapter[] | null {
  const open = openChapters(chapters);
  return open.length >= PART_SIZE ? open.slice(0, PART_SIZE) : null;
}

export function storyOutdated(conversa: Pick<Conversa, 'storyParts'>, chapters: Chapter[]): boolean {
  const parts = partsOf(chapters).length;
  return parts > 0 && conversa.storyParts !== parts;
}

/** How many chapters are still waiting to be written (for the Memory tab). */
export function chapterBacklog(unsummarizedCount: number): number {
  return unsummarizedCount >= WINDOW_MAX ? Math.floor((unsummarizedCount - WINDOW_MIN) / CHAPTER_SIZE) : 0;
}

/**
 * Where the word-for-word window starts inside the unsummarized messages. Normally all of them
 * (20 to 59). While chapters are late (no key, a failure, an old conversation still being
 * organized) it keeps 40 to 59 and moves in steps of 20, so the prompt start stays stable.
 */
export function windowStart(unsummarizedCount: number): number {
  if (unsummarizedCount < WINDOW_MAX) return 0;
  return Math.floor((unsummarizedCount - 2 * WINDOW_MIN) / WINDOW_MIN) * WINDOW_MIN;
}

export interface PromptMemory {
  storySoFar: string;
  recentParts: Chapter[];
  open: Chapter[];
  milestones: string[];
}

/** The part of the long memory that always travels in the prompt. */
export function memoryForPrompt(conversa: Pick<Conversa, 'storySoFar'>, chapters: Chapter[]): PromptMemory {
  const parts = partsOf(chapters);
  const open = openChapters(chapters);
  const milestones = [...parts.flatMap((p) => p.milestones), ...open.flatMap((c) => c.milestones)];
  return {
    storySoFar: (conversa.storySoFar ?? '').trim(),
    recentParts: parts.slice(-RECENT_PARTS),
    open,
    milestones: dedupe(milestones).slice(-MAX_MILESTONES),
  };
}

/** The chapters recall can bring back: the ones already folded into a part (the open ones are in the prompt). */
export function recallPool(chapters: Chapter[]): Chapter[] {
  const covered = partsOf(chapters).length * PART_SIZE;
  return chaptersOf(chapters).filter((c) => c.index < covered);
}

function dedupe(list: string[]): string[] {
  const seen = new Set<string>();
  return list.filter((s) => {
    const k = s.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------- what goes to the AI ----------

const NAMES = 'Chame os dois sempre de {char} e {user}, escrito exatamente assim, com as chaves.';
const DISCREET = 'Cena íntima ou sexual: diga só que aconteceu, sem nenhum detalhe.';

function asLine(m: Pick<Mensagem, 'papel' | 'texto' | 'viaLocal'>): string {
  // 7.5.0: a line written on the device never goes to the key's AI that writes the chapters.
  const flat = dividirEmPartes(textForKeyModel(m))
    .map((p) => (p.tipo === 'celular' ? `(pelo celular) ${p.texto}` : p.tipo === 'foto' ? `(uma foto) ${p.texto}` : p.texto))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cut = flat.length > MAX_CHARS_PER_MESSAGE ? `${flat.slice(0, MAX_CHARS_PER_MESSAGE)}...` : flat;
  return `${m.papel === 'usuario' ? '{user}' : '{char}'}: ${cut}`;
}

function who(p: Personagem, persona: Persona): string {
  const user = persona.nome.trim();
  return `{char} é ${p.nome}${p.papel.trim() ? ` (${p.papel.trim()})` : ''}. {user} é ${user || 'a pessoa que conversa com ela'}.`;
}

export function chapterRequest(p: Personagem, persona: Persona, previous: Chapter | undefined, messages: Pick<Mensagem, 'papel' | 'texto'>[]): MensagemIA[] {
  const system = [
    `Você escreve a memória de longo prazo de uma história de roleplay em português do Brasil. ${who(p, persona)}`,
    `Leia o trecho e resuma como um capítulo, no passado e em terceira pessoa. ${NAMES} ${DISCREET}`,
    `Responda SOMENTE com um objeto JSON:`,
    `{"titulo":"até 6 palavras","resumo":"80 a 140 palavras: o que aconteceu, onde, e como a relação dos dois mudou","fatos":["até 8 fatos concretos que valem lembrar depois: o que cada um contou, promessas, planos, nomes de pessoas e lugares, objetos, segredos revelados"],"marcos":["0 a 2 viradas que a história nunca pode contradizer, como o primeiro beijo, uma confissão, um segredo contado, uma briga séria; vazio se não houve"]}`,
    `Cada fato e cada marco é uma frase curta (até 18 palavras). Nada de opinião sobre a história.`,
  ].join('\n');
  const before = previous ? `CAPÍTULO ANTERIOR ("${previous.title}"): ${previous.summary}\n\n` : '';
  return [
    { role: 'system', content: system },
    { role: 'user', content: `${before}TRECHO:\n${messages.map(asLine).join('\n')}` },
  ];
}

export function partRequest(p: Personagem, persona: Persona, chapters: Chapter[]): MensagemIA[] {
  const system = [
    `Você escreve a memória de longo prazo de uma história de roleplay em português do Brasil. ${who(p, persona)}`,
    `Junte os capítulos abaixo numa "parte" da história, no passado e em terceira pessoa. ${NAMES} ${DISCREET}`,
    `Responda SOMENTE com um objeto JSON:`,
    `{"titulo":"até 6 palavras","resumo":"150 a 220 palavras: o arco desta parte, o que mudou entre os dois e o que ficou em aberto","marcos":["até 4 viradas desta parte que nunca podem ser contraditas"]}`,
  ].join('\n');
  const body = chapters.map((c) => `CAPÍTULO "${c.title}": ${c.summary}${c.milestones.length ? `\nMarcos: ${c.milestones.join(' | ')}` : ''}`).join('\n\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: body },
  ];
}

export function storyRequest(p: Personagem, persona: Persona, parts: Chapter[], previous: string, edited: boolean): MensagemIA[] {
  const system = [
    `Você escreve a memória de longo prazo de uma história de roleplay em português do Brasil. ${who(p, persona)}`,
    `Escreva "a história até aqui" a partir das partes abaixo, em 250 a 450 palavras, no passado e em terceira pessoa, em texto corrido sem títulos.`,
    `Dê mais espaço ao que ainda pesa no presente: como a relação chegou onde está, promessas e planos em aberto, segredos que cada um já sabe, pessoas importantes. O começo pode ser bem resumido. ${NAMES} ${DISCREET}`,
    edited ? `A versão anterior foi corrigida à mão por quem joga: mantenha tudo o que ela diz, a não ser que as partes mostrem que mudou.` : '',
    `Responda só com o texto.`,
  ]
    .filter(Boolean)
    .join('\n');
  const body = parts.map((c, i) => `PARTE ${i + 1} ("${c.title}"): ${c.summary}`).join('\n\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: edited && previous ? `VERSÃO ANTERIOR (corrigida à mão):\n${previous}\n\n${body}` : body },
  ];
}

export interface ReadChapter {
  title: string;
  summary: string;
  facts: string[];
  milestones: string[];
}

export function readChapter(raw: string, fallbackTitle: string): ReadChapter | null {
  const o = lerObjetoJson(raw);
  if (!o) return null;
  const summary = texto(o.resumo, 1600).trim();
  if (!summary) return null;
  return {
    title: texto(o.titulo, 80).trim() || fallbackTitle,
    summary,
    facts: listaDeTextos(o.fatos, 8, 200),
    milestones: listaDeTextos(o.marcos, 4, 200),
  };
}

// ---------- simulated (dev mode with no network) ----------

function firstWords(t: string, n: number): string {
  const w = dividirEmPartes(t)
    .map((p) => p.texto)
    .join(' ')
    .replace(/[*(){}[\]]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  return w.slice(0, n).join(' ');
}

function simulatedChapter(index: number, messages: Pick<Mensagem, 'papel' | 'texto'>[]): ReadChapter {
  const picks = [messages[0], messages[Math.floor(messages.length / 2)], messages.at(-1)].filter(Boolean) as Pick<Mensagem, 'papel' | 'texto'>[];
  return {
    title: `Capítulo ${index + 1}`,
    summary: `(Resumo simulado) ${picks.map((m) => `${m.papel === 'usuario' ? '{user}' : '{char}'} disse "${firstWords(m.texto, 10)}"`).join('; ')}.`,
    facts: picks.slice(0, 2).map((m) => `${m.papel === 'usuario' ? '{user}' : '{char}'} falou de ${firstWords(m.texto, 6)}`),
    milestones: index % 5 === 0 ? [`Marco simulado do capítulo ${index + 1}`] : [],
  };
}

// ---------- the organizer ----------

export interface MemoryOptions extends OpcoesDeCriacao {
  simular?: boolean;
}

const running = new Map<number, Promise<number>>();
const failedAt = new Map<number, number>();
const listeners = new Set<(conversaId: number) => void>();

/** Called every time a chapter, a part or the story so far changes (the Memory tab listens). */
export function onMemoryChange(cb: (conversaId: number) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function isOrganizing(conversaId: number): boolean {
  return running.has(conversaId);
}

/**
 * Writes every chapter, part and story so far that is due, one AI call at a time, oldest first.
 * Only one run per conversation at a time; a failure stops the run and waits 5 minutes.
 * Returns how many steps were written.
 */
export function organizeMemory(p: Personagem, persona: Persona, conversa: Conversa, options: MemoryOptions, dep: { fetchImpl?: typeof fetch; maxSteps?: number; now?: () => number } = {}): Promise<number> {
  const id = conversa.id;
  if (id == null) return Promise.resolve(0);
  const now = dep.now ?? Date.now;
  const ongoing = running.get(id);
  if (ongoing) return ongoing;
  if (now() - (failedAt.get(id) ?? -Infinity) < RETRY_AFTER_MS) return Promise.resolve(0);

  const run = (async () => {
    let steps = 0;
    const max = dep.maxSteps ?? Infinity;
    try {
      while (steps < max) {
        const did = await organizeStep(p, persona, conversa, options, dep.fetchImpl);
        if (!did) break;
        steps++;
        for (const cb of listeners) cb(id);
      }
      failedAt.delete(id);
    } catch (e) {
      failedAt.set(id, now());
      console.warn('[memória longa] parei de organizar por agora:', e instanceof Error ? e.message : e);
    } finally {
      running.delete(id);
    }
    return steps;
  })();
  running.set(id, run);
  return run;
}

/** Forgets a past failure (tests, and the Memory tab's "try now"). */
export function resetOrganizer(conversaId?: number): void {
  if (conversaId == null) failedAt.clear();
  else failedAt.delete(conversaId);
}

async function ask(options: MemoryOptions, mensagens: MensagemIA[], maxTokens: number, fetchImpl?: typeof fetch): Promise<string> {
  const r = await gerar({ mensagens, modelo: options.modelo, reserva: options.reserva, chaves: options.chaves, maxTokens, fetchImpl });
  return r.texto;
}

/** Does the oldest thing that is due. Returns false when there was nothing to do. */
async function organizeStep(p: Personagem, persona: Persona, conversa: Conversa, options: MemoryOptions, fetchImpl?: typeof fetch): Promise<boolean> {
  const id = conversa.id!;
  const chapters = await listChapters(id);
  // Only what no chapter covers yet: a 10,000-message story is not read again at every step.
  const messages = await messagesAfter(id, chaptersOf(chapters).at(-1)?.toId ?? 0);

  const slice = dueChapter(messages, []);
  if (slice) {
    const all = chaptersOf(chapters);
    const index = all.length;
    let read: ReadChapter | null;
    if (options.simular) read = simulatedChapter(index, slice);
    else {
      read = readChapter(await ask(options, chapterRequest(p, persona, all.at(-1), slice), 900, fetchImpl), `Capítulo ${index + 1}`);
      if (!read) throw new Error('o resumo do capítulo veio ilegível');
    }
    await addChapter({ conversaId: id, level: 0, index, fromId: slice[0]!.id!, toId: slice.at(-1)!.id!, ...read, createdAt: Date.now() });
    return true;
  }

  const group = duePart(chapters);
  if (group) {
    const index = partsOf(chapters).length;
    let read: ReadChapter | null;
    if (options.simular) {
      read = { title: `Parte ${index + 1}`, summary: `(Parte simulada) ${group.map((c) => c.title).join(', ')}.`, facts: [], milestones: group.flatMap((c) => c.milestones).slice(0, 4) };
    } else {
      read = readChapter(await ask(options, partRequest(p, persona, group), 900, fetchImpl), `Parte ${index + 1}`);
      if (!read) throw new Error('o resumo da parte veio ilegível');
    }
    await addChapter({ conversaId: id, level: 1, index, fromId: group[0]!.fromId, toId: group.at(-1)!.toId, ...read, facts: [], createdAt: Date.now() });
    return true;
  }

  // Read again: deleting messages marks the story outdated in the database, not in the screen's copy.
  const fresh = (await obterConversa(id)) ?? conversa;
  if (storyOutdated(fresh, chapters)) {
    const parts = partsOf(chapters);
    const story = options.simular
      ? `(História simulada) ${parts.map((c) => c.title).join(' > ')}.`
      : (await ask(options, storyRequest(p, persona, parts, fresh.storySoFar ?? '', !!fresh.storyEdited), 1100, fetchImpl)).trim();
    if (!story) throw new Error('a história até aqui veio vazia');
    await saveStorySoFar(id, story, parts.length, false);
    conversa.storySoFar = story;
    conversa.storyParts = parts.length;
    conversa.storyEdited = false;
    return true;
  }
  return false;
}
