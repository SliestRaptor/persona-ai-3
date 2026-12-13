// 9.0.0: the hidden arousal of a +18 conversation (0 to 100), never on screen. It moves by code, from what
// was said, because a small model cannot keep a number honest: it rises when the person goes along, falls
// when the person slows down, and on its own the character can only warm the scene up, never finish it.

import { headsToSex } from '../servicos/minorLock';
import { hasSexualTerm, normalizarParaModeracao } from '../moderacao/palavras';

export type HeatPhase = 'provocacao' | 'esquenta' | 'semFreio' | 'climax';

/** Where a +18 conversation starts: the character is already interested (sexting from the first line). */
export const HEAT_CONVERSATION = 40;
/** Where a +18 group starts (they still have to get there together). */
export const HEAT_GROUP = 30;
/** Where a +18 scene starts when it does not say. */
export const HEAT_SCENE = 25;
/** "Mais uma rodada": back to the middle. */
export const HEAT_ROUND = 55;
/** "Encerrar": the scene cools down. */
export const HEAT_END = 15;

export const HEAT_ESQUENTA = 35;
export const HEAT_SEM_FREIO = 65;
export const HEAT_CLIMAX = 95;
/** On its own (the person not going along), the heat never passes this. */
export const HEAT_PASSIVE_CAP = 60;

export function heatPhase(h: number): HeatPhase {
  if (h >= HEAT_CLIMAX) return 'climax';
  if (h >= HEAT_SEM_FREIO) return 'semFreio';
  if (h >= HEAT_ESQUENTA) return 'esquenta';
  return 'provocacao';
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** The person asked to slow down or stop (in their own words). */
const SLOW = [/\b(pare|parar|para com isso|para por aqui|para tudo|espera ai|calma ai|chega disso|chega por hoje|nao quero|agora nao|vamos parar|vai com calma)\b/];

export function asksToSlow(text: string): boolean {
  // "não para", "não quero que você pare": the opposite of slowing down.
  const n = normalizarParaModeracao(text).separado.replace(/\bnao (quero (que )?(voce |vc )?)?(pare|para|parar)\b/g, ' ');
  return SLOW.some((r) => r.test(n));
}

/** The line goes toward sex (a sex word or a physical step). */
export const isHot = (text: string): boolean => !!text.trim() && (hasSexualTerm(text) || headsToSex(text));

/**
 * The heat after one exchange: the person's line, then the character's reply. Going along adds a lot, the
 * reply adds a little, slowing down takes a lot off. Without the person going along it stops at the cap.
 */
/**
 * Once the scene is warm, the person keeping it going counts as going along too: "continuo", "mais", "não
 * para", a touch. Measured on the franco on 13/12/2026: without this the heat stopped at 78 and never got to
 * the climax, because lines like these have no sex word in them.
 */
const KEEPS_GOING = /\b(continu\w*|mais|de novo|nao (para|pare)|isso|assim|vem|vai|puxo|aperto|toco|beijo|beijando|abraco|deito|encosto|seguro|agarro|cintura|pescoco|colo|cama|corpo)\b/;

export function keepsGoing(prev: number, userLine: string): boolean {
  return prev >= HEAT_ESQUENTA && KEEPS_GOING.test(normalizarParaModeracao(userLine).separado);
}

export function nextHeat(prev: number, userLine: string, reply: string): number {
  if (asksToSlow(userLine)) return clamp(prev - 20);
  const userHot = isHot(userLine) || keepsGoing(prev, userLine);
  let h = prev + (userHot ? 12 : 2) + (isHot(reply) ? 3 : 0);
  if (!userHot) h = Math.min(h, Math.max(prev, HEAT_PASSIVE_CAP));
  return clamp(h);
}

/** A start value from a scene or a setting, kept inside the range (missing = `fallback`). */
export function startHeat(v: number | undefined, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? clamp(v) : fallback;
}
