// Search in the history (3.0.0): every word typed must be in the message, accents and case
// ignored. Runs on the device over the whole line of the story (thousands of messages).

import { dividirEmPartes } from '../ai/blocos';
import type { Mensagem } from '../dados/tipos';
import { normalizeText } from './recall';

export interface SearchHit {
  mensagem: Mensagem;
  /** Position in the list that was searched. */
  index: number;
  /** The excerpt to show, split so the matching words can be highlighted. */
  parts: { text: string; match: boolean }[];
}

export const MAX_HITS = 60;

/** The text a person reads, with {char} and {user} already filled in by `show`. */
function plain(m: Mensagem, show: (t: string) => string): string {
  return dividirEmPartes(show(m.texto))
    .map((p) => p.texto)
    .join(' ')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes keeping a map back to the original positions, so the excerpt can mark the exact
 * characters the person sees (accents included).
 */
function normalizeWithMap(t: string): { norm: string; map: number[] } {
  let norm = '';
  const map: number[] = [];
  for (let i = 0; i < t.length; i++) {
    const n = t[i]!
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
    for (const ch of n) {
      norm += ch;
      map.push(i);
    }
  }
  return { norm, map };
}

function highlight(text: string, words: string[], around = 70): SearchHit['parts'] {
  const { norm, map } = normalizeWithMap(text);
  const ranges: [number, number][] = [];
  for (const w of words) {
    let at = norm.indexOf(w);
    while (at >= 0) {
      ranges.push([map[at]!, map[at + w.length - 1]! + 1]);
      at = norm.indexOf(w, at + w.length);
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const first = ranges[0]?.[0] ?? 0;
  const start = Math.max(0, first - around);
  const end = Math.min(text.length, first + around * 2);
  const parts: SearchHit['parts'] = [];
  let pos = start;
  for (const [a, b] of ranges) {
    if (b <= pos || a >= end) continue;
    const from = Math.max(a, pos);
    if (from > pos) parts.push({ text: text.slice(pos, from), match: false });
    parts.push({ text: text.slice(from, Math.min(b, end)), match: true });
    pos = Math.min(b, end);
  }
  if (pos < end) parts.push({ text: text.slice(pos, end), match: false });
  if (start > 0) parts.unshift({ text: '...', match: false });
  if (end < text.length) parts.push({ text: '...', match: false });
  return parts;
}

/** Newest first, at most MAX_HITS. Words shorter than 2 letters are ignored. */
export function searchMessages(mensagens: Mensagem[], query: string, show: (t: string) => string = (t) => t): SearchHit[] {
  const words = normalizeText(query)
    .split(' ')
    .filter((w) => w.length >= 2);
  if (!words.length) return [];
  const hits: SearchHit[] = [];
  for (let i = mensagens.length - 1; i >= 0 && hits.length < MAX_HITS; i--) {
    const m = mensagens[i]!;
    const text = plain(m, show);
    const norm = normalizeText(text);
    if (words.every((w) => norm.includes(w))) hits.push({ mensagem: m, index: i, parts: highlight(text, words) });
  }
  return hits;
}
