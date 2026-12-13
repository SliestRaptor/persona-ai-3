// 8.1.0: scenes as a file (one or several). Like a group's file, it carries the script, not the plays.
// Importing passes every text through the word list (a blocked scene stays out) and the cover through
// the photo check, which needs the AI of the key (the franco cannot see images): with no check, the
// scene comes in without its cover. A sequence inside the file keeps its links.

import { adultActive } from '../adult/flag';
import { db } from '../dados/db';
import { completeScene, type Scene, type SceneRating } from '../dados/tipos';
import { checarFoto, type OpcoesDaFoto } from '../moderacao/foto';
import { blockedIn, MAX_FIELDS, MAX_SLOTS } from '../scenes/slots';
import { avatarSeguro, ErroDeArquivo } from './arquivo';
import { cleanGenres } from './genres';

export const SCENE_FORMAT = 'persona-ai-3-cenas';
export const SCENE_FILE_VERSION = 1;
export const MAX_SCENES_IN_FILE = 50;

/** Size limits of each text of a scene (the editor uses the same). */
export const SCENE_LIMITS = { title: 60, summary: 240, text: 3000, stage: 240, stages: 6, end: 300, rule: 240, rules: 6, role: 80, example: 120, ambient: 120, tag: 30, tags: 8 } as const;

interface FileScene extends Omit<Scene, 'id' | 'catalogKey' | 'nextId' | 'favorite' | 'createdAt' | 'updatedAt'> {
  /** Index in the file of the scene that comes next, if any. */
  next: number | null;
}

export interface SceneFile {
  formato: typeof SCENE_FORMAT;
  versao: number;
  cenas: FileScene[];
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strList = (v: unknown, max: number, count: number): string[] => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, count) : []);
const strMap = (v: unknown, max: number, keys: (k: string) => boolean): Record<string, string> => {
  const out: Record<string, string> = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) if (keys(k.toLowerCase()) && str(x, max)) out[k.toLowerCase()] = str(x, max);
  return out;
};
const isSlot = (k: string) => /^char[1-9]$/.test(k) && Number(k.slice(4)) <= MAX_SLOTS;
const isField = (k: string) => /^[\p{L}\p{N}_]{1,30}$/u.test(k) && k !== 'user' && k !== 'char' && !/^char\d+$/.test(k);

function rating(v: unknown): SceneRating {
  return v === 'romance' || v === 'sensual' ? v : 'neutral';
}

/** Tags: the known genres, plus free tags (short, lower case). */
export function cleanTags(v: unknown): string[] {
  const list = Array.isArray(v) ? v : [];
  const genres = cleanGenres(list);
  const free = list
    .map((x) => str(x, SCENE_LIMITS.tag).toLowerCase())
    .filter((x) => x && !genres.includes(x as never));
  return [...new Set([...genres, ...free])].slice(0, SCENE_LIMITS.tags);
}

/** Any object into a clean scene (from a file, or from the AI's answer). Touches nothing. */
export function sceneFromObject(o: Record<string, unknown>): Scene {
  const L = SCENE_LIMITS;
  const amb = (o.ambient && typeof o.ambient === 'object' ? o.ambient : {}) as Record<string, unknown>;
  const suggested: Record<string, string[]> = {};
  if (o.suggested && typeof o.suggested === 'object') for (const [k, v] of Object.entries(o.suggested as Record<string, unknown>)) if (isSlot(k) || k === 'char') suggested[k] = strList(v, 60, 6);
  return completeScene({
    title: str(o.title, L.title),
    summary: str(o.summary, L.summary),
    text: str(o.text, L.text),
    rating: rating(o.rating),
    stages: strList(o.stages, L.stage, L.stages),
    endCondition: str(o.endCondition, L.end),
    roles: strMap(o.roles, L.role, isSlot),
    fieldExamples: Object.fromEntries(Object.entries(strMap(o.fieldExamples, L.example, isField)).slice(0, MAX_FIELDS)),
    ambient: { hour: str(amb.hour, L.ambient), weather: str(amb.weather, L.ambient), place: str(amb.place, L.ambient) },
    rules: strList(o.rules, L.rule, L.rules),
    tags: cleanTags(o.tags),
    cover: avatarSeguro(o.cover),
    suggested,
  });
}

export function exportScenes(scenes: Scene[]): string {
  const index = new Map(scenes.map((s, i) => [s.id, i]));
  const cenas: FileScene[] = scenes.map((s) => ({
    title: s.title,
    summary: s.summary,
    text: s.text,
    rating: s.rating,
    stages: s.stages,
    endCondition: s.endCondition,
    roles: s.roles,
    fieldExamples: s.fieldExamples,
    ambient: s.ambient,
    rules: s.rules,
    tags: s.tags,
    cover: s.cover,
    suggested: s.suggested,
    next: s.nextId != null && index.has(s.nextId) ? index.get(s.nextId)! : null,
  }));
  const file: SceneFile = { formato: SCENE_FORMAT, versao: SCENE_FILE_VERSION, cenas };
  return JSON.stringify(file, null, 2);
}

export function scenesFileName(scenes: Pick<Scene, 'title'>[]): string {
  const base =
    (scenes.length === 1 ? scenes[0]!.title : 'cenas')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'cenas';
  return `${base}.cena.pai3.json`;
}

export function isSceneFile(data: unknown): boolean {
  return !!data && typeof data === 'object' && (data as { formato?: unknown }).formato === SCENE_FORMAT;
}

export interface ReadScenes {
  scenes: Scene[];
  /** Index of the next scene in `scenes`, by position. */
  next: (number | null)[];
  /** Titles of the scenes the word list stopped. */
  blocked: string[];
}

/** Reads and checks the file; touches nothing. */
export function readScenesFile(data: Record<string, unknown>): ReadScenes {
  if (!isSceneFile(data)) throw new ErroDeArquivo('Este arquivo não é de cenas do P.AI 3.');
  const v = typeof data.versao === 'number' ? data.versao : 0;
  if (v < 1 || v > SCENE_FILE_VERSION) throw new ErroDeArquivo('Este arquivo é de uma versão do P.AI 3 que este app não conhece.');
  const raw = (Array.isArray(data.cenas) ? data.cenas : []).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').slice(0, MAX_SCENES_IN_FILE);
  if (!raw.length) throw new ErroDeArquivo('O arquivo não tem nenhuma cena.');
  const scenes: Scene[] = [];
  const next: (number | null)[] = [];
  const blocked: string[] = [];
  const kept = new Map<number, number>();
  raw.forEach((o, i) => {
    const s = sceneFromObject(o);
    if (!s.title || !s.text) return;
    if (blockedIn(s).length) {
      blocked.push(s.title);
      return;
    }
    kept.set(i, scenes.length);
    scenes.push(s);
    next.push(typeof o.next === 'number' ? o.next : null);
  });
  // Links point to positions in the file; a link to a scene that stayed out is dropped.
  const fixed = next.map((n) => (n != null && kept.has(n) ? kept.get(n)! : null));
  return { scenes, next: fixed, blocked };
}

export interface ImportedScenes {
  ids: number[];
  /** Covers that did not pass (or could not be checked) and stayed out. */
  coversOut: string[];
}

/**
 * Creates the scenes. `photo` is the AI for the photo check (null: no AI that sees images, and the covers
 * stay out). Never lets a cover in without the check.
 */
export async function importScenes(read: ReadScenes, photo: OpcoesDaFoto | null): Promise<ImportedScenes> {
  const now = Date.now();
  const coversOut: string[] = [];
  const ready: Scene[] = [];
  for (const s of read.scenes) {
    let cover = s.cover;
    if (cover) {
      const r = photo ? await checarFoto(cover, { nome: s.title, papel: 'capa de uma cena' }, photo) : ({ ok: false } as const);
      if (!r.ok) {
        cover = null;
        coversOut.push(s.title);
      }
    }
    // 9.0.0: a scene imported in the +18 mode belongs to the mode, like one made there.
    ready.push({ ...s, cover, createdAt: now, updatedAt: now, adult: adultActive() || undefined });
  }
  const ids = (await db.scenes.bulkAdd(ready, { allKeys: true })) as number[];
  for (let i = 0; i < ids.length; i++) {
    const n = read.next[i];
    if (n != null && ids[n] != null && n !== i) await db.scenes.update(ids[i]!, { nextId: ids[n] });
  }
  return { ids, coversOut };
}
