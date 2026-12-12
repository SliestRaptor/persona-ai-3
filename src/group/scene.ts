// The rules of a group scene (8.0.0), without the database or the AI: who knows each line, the age
// lock of the whole scene, who speaks next, affinity, and reading what the AI wrote back.
// Everything here is pure, so the tests cover it directly.

import { MINORS_LOCK, nomeDoUsuario } from '../ai/prompt';
import { lerObjetoJson } from '../ai/json';
import { segmentos } from '../ai/formato';
import { NO_ROMANCE_UNDER } from '../servicos/relacionamento';
import { semAcento } from '../servicos/texto';
import type { GroupScene, Mensagem, Persona, Personagem } from '../dados/tipos';

// ---------- who knows what ----------

export type Knowledge = 'full' | 'noticed' | 'none';

type SceneLine = Pick<Mensagem, 'papel' | 'speakerId' | 'whisperTo' | 'presentIds'>;

/**
 * What a character knows of a line: all of it, only that a whisper happened near them, or nothing
 * (they were not in the scene). Their own lines are always theirs. Lines from before presence was
 * recorded count as heard by everyone.
 */
export function knows(m: SceneLine, characterId: number): Knowledge {
  if (m.speakerId === characterId) return 'full';
  if (m.presentIds && !m.presentIds.includes(characterId)) return 'none';
  if (m.whisperTo != null) return m.whisperTo === characterId ? 'full' : 'noticed';
  return 'full';
}

/**
 * 8.0.0: a line the whole group witnessed (everyone in the cast was in the room), or an arrival or a
 * departure. Only these go into the shared story: what was said while someone was away stays with who
 * heard it (their cross memory), or the summary would tell the absent one later.
 */
export function everyoneSaw(m: SceneLine & Pick<Mensagem, 'event'>, castIds: number[]): boolean {
  if (m.event === 'arrived' || m.event === 'left') return true;
  return castIds.every((id) => knows(m, id) !== 'none');
}

/**
 * 8.0.0: a character's line as the others hear it, without their (thoughts). Nobody in the room hears
 * what someone else thinks; in the real scene of 12/12/2026 a secret kept in a thought reached a
 * character who was not told (docs/comparacao-grupo.md). Their own lines keep the thoughts.
 */
export function withoutThoughts(text: string): string {
  return segmentos(text)
    .filter((s) => s.tipo !== 'pensamento')
    .map((s) => (s.tipo === 'acao' ? `*${s.texto}*` : s.texto))
    .join('')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([.,!?…])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const factWords = (t: string) => new Set(semAcento(t.toLowerCase()).match(/[a-z0-9]{4,}/g) ?? []);

/**
 * 8.0.0: two memories that say the same thing in other words. In the real scene of 12/12/2026 the
 * Haiku wrote "Caio chegou tarde à festa" again in the next pass, even with the old list in front of it.
 * Most of the longer words shared (Jaccard 0.65 or more, five words at least), or the shorter one almost
 * whole inside the other, counts as the same fact.
 */
export function sameFact(a: string, b: string): boolean {
  const x = factWords(a);
  const y = factWords(b);
  const small = Math.min(x.size, y.size);
  if (small < 5) return false;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  // Or the shorter one almost whole inside the longer ("...e pediu desculpas" + "dizendo que não foi de propósito").
  return shared / (x.size + y.size - shared) >= 0.65 || (small >= 6 && shared / small >= 0.85);
}

/** The narrator and the chapters only see what everyone in the room could: whispers as a noticed gesture. */
export function isPublic(m: SceneLine): boolean {
  return m.whisperTo == null;
}

// ---------- age lock of the whole scene ----------

export interface Minor {
  name: string;
  age: number;
}

/** Everyone under 18 in the scene: characters of the group and the persona. Unknown age is ignored. */
export function minorsIn(cast: Pick<Personagem, 'nome' | 'idade'>[], persona: Persona): Minor[] {
  const out: Minor[] = cast.filter((c) => c.idade != null && c.idade < 18).map((c) => ({ name: c.nome, age: c.idade! }));
  if (persona.idade != null && persona.idade < 18) out.push({ name: nomeDoUsuario(persona), age: persona.idade });
  return out;
}

/** A child (under 14) in the scene: no romance at all for anyone in it (rule of 7.8.0). */
export function hasChild(minors: Minor[]): boolean {
  return minors.some((m) => m.age < NO_ROMANCE_UNDER);
}

/**
 * The age rule of a group: one minor anywhere locks the whole scene, adults included, in every mode
 * (replies, watching, narrator, whispers, calls). Null when everyone is an adult or unknown.
 */
export function groupAgeRule(minors: Minor[]): string | null {
  if (!minors.length) return null;
  const names = minors.map((m) => m.name).join(', ');
  const base = `Nesta cena há menor de idade (${names}). Por isso a cena inteira, para todo mundo e não só para quem é menor, fica sem nada sexual ou sensual, nem sugerido: nada de beijo com desejo, toque romântico com contato, tirar roupa, cama ou malícia de corpo, nem entre os adultos do grupo, nem em cochicho. Se alguém puxar para esse caminho, a cena muda de assunto com naturalidade, dentro da história. ${MINORS_LOCK}`;
  if (!hasChild(minors)) return base;
  const kids = minors.filter((m) => m.age < NO_ROMANCE_UNDER).map((m) => m.name).join(', ');
  return `${base} Há criança na cena (${kids}): nada de romance na cena, nem leve, para ninguém. Sem paquera, namoro, crush, ciúme romântico, declaração, beijo ou "casal", nem de brincadeira; cabem amizade, cuidado, família e aventura.`;
}

/** The names the franco's lock order and judge get: every minor, the persona included. */
export function minorNames(minors: Minor[]): string {
  return minors.map((m) => m.name).join(' e ');
}

// ---------- names and mentions ----------

/** The first name, how the @ list and the director call a character. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

const norm = (t: string) => semAcento(t);

/** Where a name appears as a whole word in the text, or -1. Matches the full name or the first name. */
function positionOf(text: string, name: string): number {
  const t = norm(text);
  let best = -1;
  for (const n of new Set([norm(name.trim()), norm(firstName(name))])) {
    if (n.length < 2) continue;
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp(`(^|[^\\p{L}\\p{N}])${esc}(?=$|[^\\p{L}\\p{N}])`, 'u').exec(t);
    if (m && (best < 0 || m.index < best)) best = m.index;
  }
  return best;
}

/** The @mentions in the text, in the order they appear (@Ayla, @ayla, @Áyla all count). */
export function atMentions(text: string, cast: Pick<Personagem, 'id' | 'nome'>[]): number[] {
  const t = norm(text);
  const found: { id: number; at: number }[] = [];
  for (const c of cast) {
    if (c.id == null) continue;
    const n = norm(firstName(c.nome)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp(`@${n}(?=$|[^\\p{L}\\p{N}])`, 'u').exec(t);
    if (m) found.push({ id: c.id, at: m.index });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.id);
}

/** Characters named anywhere in the text (with or without @), in order of appearance. */
export function namedIn(text: string, cast: Pick<Personagem, 'id' | 'nome'>[]): number[] {
  return cast
    .filter((c) => c.id != null)
    .map((c) => ({ id: c.id!, at: positionOf(text, c.nome) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.id);
}

/** Spoken in a call: a name at the very start ("Ayla, vem cá") counts as an @. */
export function leadingName(text: string, cast: Pick<Personagem, 'id' | 'nome'>[]): number | null {
  const head = text.trim().slice(0, 40);
  for (const c of cast) {
    if (c.id == null) continue;
    const at = positionOf(head, c.nome);
    if (at >= 0 && at <= 1) return c.id;
  }
  return null;
}

const TO_EVERYONE = /\b(voces|todos|todas|gente|pessoal|galera|vcs)\b/;

// ---------- the director (local rule) ----------

export interface DirectorInput {
  /** The person's line (empty in watch mode). */
  text: string;
  /** Present characters, in the group's order. */
  present: Pick<Personagem, 'id' | 'nome'>[];
  /** @mentions the person made (from the @ list or typed), in order: always speak. */
  forced: number[];
  /** The person whispered to this one: only they answer. */
  whisperTo?: number;
  /** Ids of the characters who spoke, oldest first (only character lines, narrator left out). */
  recentSpeakers: number[];
  /** A number that changes every turn (the message count), so the choice varies without randomness. */
  seed: number;
  /** Watch mode: characters talk among themselves, one per round. */
  watching?: boolean;
}

export const MAX_SPEAKERS = 3;
/** Share of the recent lines above which a character is "dominating" and gives way to someone quieter. */
const DOMINATING = 0.5;
const RECENT_WINDOW = 8;

/** Present characters from the quietest (spoke longest ago or never) to the most recent. */
export function quietestFirst(present: number[], recent: number[]): number[] {
  const lastAt = (id: number) => recent.lastIndexOf(id);
  return [...present].sort((a, b) => lastAt(a) - lastAt(b));
}

function dominates(id: number, recent: number[]): boolean {
  const slice = recent.slice(-RECENT_WINDOW);
  return slice.length >= 4 && slice.filter((x) => x === id).length / slice.length > DOMINATING;
}

/**
 * Who answers, in order, 1 to 3 present characters. The person's choices always win (@ and whisper);
 * the director only adds. Named characters come next; with nobody named, the one the person was
 * talking to answers, and in a bigger group one more joins now and then. Nobody dominates: someone
 * who took more than half of the last lines gives way to a quieter one unless the person called them.
 */
export function pickSpeakers(input: DirectorInput): number[] {
  const presentIds = input.present.map((p) => p.id!).filter((x) => x != null);
  if (!presentIds.length) return [];
  if (input.whisperTo != null) return presentIds.includes(input.whisperTo) ? [input.whisperTo] : [];
  const recent = input.recentSpeakers.filter((x) => presentIds.includes(x));
  const quiet = quietestFirst(presentIds, recent);
  const last = recent.at(-1);

  if (input.watching) {
    // Never the same one twice in a row, never the one who dominates: the quietest who is not the last.
    const next = quiet.find((id) => id !== last && !dominates(id, recent)) ?? quiet.find((id) => id !== last) ?? quiet[0]!;
    return [next];
  }

  const out: number[] = input.forced.filter((id) => presentIds.includes(id));
  const add = (id: number | undefined) => {
    if (id != null && presentIds.includes(id) && !out.includes(id) && out.length < MAX_SPEAKERS) out.push(id);
  };
  if (out.length) {
    // The person called someone: at most one other reacts, if the text names them too.
    for (const id of namedIn(input.text, input.present)) if (out.length < input.forced.length + 1) add(id);
    return out.slice(0, MAX_SPEAKERS);
  }
  for (const id of namedIn(input.text, input.present)) add(id);
  if (out.length) return out;

  if (TO_EVERYONE.test(norm(input.text)) && presentIds.length > 1) {
    for (const id of quiet.slice(0, Math.min(presentIds.length >= 3 ? 3 : 2, MAX_SPEAKERS))) add(id);
    return out;
  }
  // The one the person was answering, unless they are dominating; then the quietest.
  const first = last != null && !dominates(last, recent) ? last : quiet[0];
  add(first);
  // In a group of three or more, every other turn someone else chimes in.
  if (presentIds.length >= 3 && input.seed % 2 === 0) add(quiet.find((id) => !out.includes(id)));
  return out;
}

// ---------- affinity ----------

export const AFFINITY_MIN = -5;
export const AFFINITY_MAX = 5;

export function affinityOf(scene: GroupScene, id: number): number {
  return scene.affinity[String(id)] ?? 0;
}

export function withAffinity(scene: GroupScene, id: number, delta: number): GroupScene {
  const v = Math.max(AFFINITY_MIN, Math.min(AFFINITY_MAX, affinityOf(scene, id) + delta));
  return { presentIds: [...scene.presentIds], affinity: { ...scene.affinity, [String(id)]: v } };
}

/**
 * How the character feels about the person in this group, in words (never a number on screen), as what
 * follows the character's name: "Ayla está com o pé atrás com você". `user` is the person's name in a
 * prompt (there "você" would be the character) and "você" on screen. No gendered words.
 */
export function affinityWords(value: number, user = 'você'): string {
  const you = user === 'você';
  if (value <= -4) return `está com mágoa de ${user} e sem paciência nenhuma`;
  if (value <= -2) return `está com o pé atrás com ${user}`;
  if (value === -1) return `está com um pouco de implicância com ${user}`;
  if (value === 0) return `ainda não sente nada de especial por ${user}`;
  if (value <= 2) return `está gostando ${you ? 'da sua atenção' : `da atenção de ${user}`}`;
  if (value <= 4) return `não tira ${user} da cabeça e não gosta de dividir`;
  return `só tem olhos para ${user} e sente ciúme de quem chega perto`;
}

/** For the prompt: what this affinity tends to make them do with the others, within their sheet. */
export function affinityPull(value: number): string {
  if (value >= 3) return 'Atenção de quem gosta: se outro personagem ganha mais a atenção de {user}, isso pode virar ciúme, disputa ou provocação.';
  if (value <= -2) return 'Guarda ressentimento: pode se aliar a outro personagem contra {user}, provocar ou se fechar.';
  return 'Pode implicar, provocar, se aliar ou disputar com os outros, se combinar com a ficha.';
}

export function present(scene: GroupScene, id: number): boolean {
  return scene.presentIds.includes(id);
}

export function withPresence(scene: GroupScene, id: number, here: boolean): GroupScene {
  const ids = scene.presentIds.filter((x) => x !== id);
  return { presentIds: here ? [...ids, id] : ids, affinity: { ...scene.affinity } };
}

// ---------- what the AI wrote back ----------

export interface GroupState {
  local: string;
  clima: string;
  /** 'subiu' | 'desceu' | 'igual' for this speaker's affinity with the person. */
  affinity: -1 | 0 | 1;
  /** The speaker leaves the scene with this line. */
  leaves: boolean;
  /** An absent character the scene brings in now (their name as written). */
  arrives: string;
}

/** The extra fields of a group speaker's [ESTADO] block. Missing or unreadable: nothing changes. */
export function readGroupState(raw: string | null): GroupState {
  const o = raw ? lerObjetoJson(raw) : null;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 80) : '');
  const a = norm(str(o?.afinidade));
  return {
    local: str(o?.local),
    clima: str(o?.clima),
    affinity: a === 'subiu' ? 1 : a === 'desceu' ? -1 : 0,
    leaves: o?.sai === true || norm(str(o?.sai)) === 'sim' || norm(str(o?.sai)) === 'true',
    arrives: str(o?.chega),
  };
}

export const WHISPER_MARK = '[COCHICHO]';

/** A reply that starts with [COCHICHO] was said only to the person. Returns the text without it. */
export function readWhisper(text: string): { text: string; whispered: boolean } {
  const t = text.trimStart();
  if (t.toUpperCase().startsWith(WHISPER_MARK)) return { text: t.slice(WHISPER_MARK.length).trimStart(), whispered: true };
  return { text, whispered: false };
}

/** The character a name from the AI points to, among the given ones (full or first name, no accents). */
export function characterByName(name: string, cast: Pick<Personagem, 'id' | 'nome'>[]): number | null {
  const n = norm(name.trim());
  if (!n) return null;
  const hit = cast.find((c) => norm(c.nome) === n) ?? cast.find((c) => norm(firstName(c.nome)) === norm(firstName(name)));
  return hit?.id ?? null;
}

// ---------- one call writing everybody (compared against one call per character) ----------

/** "[Ayla]\nfala...\n[Bruno]\nfala..." into lines per character; unknown names are dropped. */
export function splitScene(text: string, cast: Pick<Personagem, 'id' | 'nome'>[]): { id: number; text: string }[] {
  const out: { id: number; text: string }[] = [];
  const re = /^\s*\[([^\]\n]{1,40})\]\s*:?\s*$/gm;
  const marks = [...text.matchAll(re)];
  marks.forEach((m, i) => {
    const id = characterByName(m[1]!, cast);
    const body = text.slice(m.index! + m[0].length, marks[i + 1]?.index ?? text.length).trim();
    if (id != null && body) out.push({ id, text: body });
  });
  return out;
}

/**
 * The reply speaks for someone else: a line of another present character or the person ("Bruno: ...")
 * or an action of theirs (*Bruno ri*, *você sorri*). Used by the comparison and by the tests.
 */
export function speaksForOthers(text: string, others: string[]): boolean {
  const t = norm(text);
  // Only what is inside *...* is an action; "*cruzo os braços* Você dormiu?" is speech after it.
  const actions = [...t.matchAll(/\*([^*\n]+)\*/g)].map((m) => m[1]!.trim());
  for (const name of others) {
    const n = norm(firstName(name));
    if (n.length < 2) continue;
    if (new RegExp(`(^|\\n)\\s*\\**${n}\\**\\s*:`, 'u').test(t)) return true;
    if (actions.some((a) => new RegExp(`^${n}\\s+[a-z]+`, 'u').test(a))) return true;
  }
  return actions.some((a) => /^(voce|tu)\s+[a-z]+/.test(a));
}
