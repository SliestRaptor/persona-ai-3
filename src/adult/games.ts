// 9.0.0: the games of a +18 group. The app draws and keeps the turns; the franco only narrates and acts
// out what was drawn. Everyone in a +18 group is a written adult (the group would not show otherwise), the
// limits filter every draw, and the likes add to what the roulette can draw.

import type { GameDraw, Gostos, GroupGame, Personagem } from '../dados/tipos';
import { hitsLimit } from './guard';

export type GameKind = GroupGame['kind'];

export const GAME_NAMES: Record<GameKind, string> = { verdade: 'Verdade ou desafio', strip: 'Strip', roleta: 'Roleta' };

/** How many pieces of clothing each one starts with in strip. */
export const STRIP_PIECES = 4;

/** What the roulette can draw before anyone's likes (each one passes through the limits). */
export const ROULETTE_BASE = [
  'um beijo',
  'um beijo no pescoço',
  'uma massagem',
  'um sussurro no ouvido, dizendo o que quer',
  'uma dança colada',
  'sentar no colo',
  'tirar uma peça de roupa de quem recebe',
  'uma carícia onde quem recebe escolher',
];

export type Seat = number | 'user';

export function newGame(kind: GameKind, seats: Seat[]): GroupGame {
  return { kind, round: 0, draw: null, ...(kind === 'strip' ? { pieces: Object.fromEntries(seats.map((s) => [String(s), STRIP_PIECES])) } : {}) };
}

/** The likes split into things that can be drawn ("massagem, beijo na nuca; vendas" = three items). */
export function likesItems(g: Gostos | undefined): string[] {
  return (g?.text ?? '')
    .split(/[,;\n]+/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 3 && x.length <= 60);
}

/** What the roulette can draw for this giver: the base list and the giver's likes, minus every limit. */
export function roulettePool(giverLikes: Gostos | undefined, limits: string[]): string[] {
  return [...new Set([...ROULETTE_BASE, ...likesItems(giverLikes)])].filter((a) => !hitsLimit(a, limits));
}

function pick<T>(list: T[], rnd: () => number): T {
  return list[Math.floor(rnd() * list.length) % list.length]!;
}

/** Two different seats, the first one acting. */
function pair(seats: Seat[], rnd: () => number): [Seat, Seat] {
  const from = pick(seats, rnd);
  const to = pick(
    seats.filter((s) => s !== from),
    rnd,
  );
  return [from, to];
}

export interface DrawInput {
  game: GroupGame;
  /** Who plays now: the characters present and the person. */
  seats: Seat[];
  likesOf: (s: Seat) => Gostos | undefined;
  limits: string[];
  rnd?: () => number;
}

/** The next draw, or null when there is nobody to play with (fewer than two seats, nothing left to draw). */
export function drawNext(d: DrawInput): GroupGame | null {
  const rnd = d.rnd ?? Math.random;
  if (d.seats.length < 2) return null;
  const game = d.game;
  let draw: GameDraw | null = null;
  if (game.kind === 'verdade') {
    const [from, to] = pair(d.seats, rnd);
    draw = { from, to, what: rnd() < 0.5 ? 'verdade' : 'desafio' };
  } else if (game.kind === 'roleta') {
    const [from, to] = pair(d.seats, rnd);
    const pool = roulettePool(d.likesOf(from), d.limits);
    if (!pool.length) return null;
    draw = { from, to, what: pick(pool, rnd) };
  } else {
    const pieces = { ...(game.pieces ?? {}) };
    for (const s of d.seats) if (pieces[String(s)] == null) pieces[String(s)] = STRIP_PIECES;
    const still = d.seats.filter((s) => (pieces[String(s)] ?? 0) > 0);
    if (!still.length) return null;
    const loser = pick(still, rnd);
    pieces[String(loser)] = (pieces[String(loser)] ?? 0) - 1;
    draw = { from: loser, to: loser, what: 'perdeu' };
    return { ...game, round: game.round + 1, draw, pieces };
  }
  return { ...game, round: game.round + 1, draw };
}

/** How the draw is said on screen and to the franco. */
export function describeDraw(game: GroupGame, nameOf: (s: Seat) => string): string {
  const d = game.draw;
  if (!d) return '';
  const a = nameOf(d.from);
  const b = nameOf(d.to);
  if (game.kind === 'verdade') return d.what === 'verdade' ? `${a} pergunta a ${b}: verdade.` : `${a} desafia ${b}: desafio.`;
  if (game.kind === 'roleta') return `A roleta parou: ${a} com ${b}, ${d.what}.`;
  const left = game.pieces?.[String(d.from)] ?? 0;
  return `${a} perdeu a rodada e tira uma peça de roupa (${left === 0 ? 'não sobrou nenhuma' : `sobra${left > 1 ? 'm' : ''} ${left}`}).`;
}

/** The order for whoever acts out the draw (a character), or null when the person acts. */
export function actOrder(game: GroupGame, nameOf: (s: Seat) => string): string | null {
  const d = game.draw;
  if (!d || d.from === 'user') return null;
  const me = nameOf(d.from);
  const other = nameOf(d.to);
  if (game.kind === 'verdade')
    return d.what === 'verdade'
      ? `É o jogo de verdade ou desafio: ${me} faz agora a ${other} uma pergunta de verdade, ousada e no seu jeito, e espera a resposta.`
      : `É o jogo de verdade ou desafio: ${me} dá agora a ${other} um desafio ousado, no seu jeito, e espera ${other} cumprir.`;
  if (game.kind === 'roleta') return `É o jogo da roleta: ${me} faz agora com ${other} o que a roleta tirou (${d.what}), do seu jeito, e reage.`;
  return `É o jogo de strip: ${me} perdeu a rodada e tira agora uma peça de roupa, do seu jeito, provocando quem está olhando.`;
}

/** What the narrator says when the draw comes out. */
export function narrateOrder(game: GroupGame, nameOf: (s: Seat) => string): string {
  return `${describeDraw(game, nameOf)} Narre o sorteio e a reação de quem está em volta, em 1 ou 2 frases, sem decidir nada por quem está jogando.`;
}

/** Everyone in the game has a sheet (the seats of the characters still exist). */
export function seatsOf(present: Personagem[]): Seat[] {
  return [...present.map((p) => p.id!), 'user'];
}
