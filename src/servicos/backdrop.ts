// Dynamic chat background (1.6.0). The AI tags each reply with the kind of place, the light, the
// mood of the scene and a weather effect, from fixed lists (see the [ESTADO] block). This module
// reads those tags and turns them into colours. Nothing here talks to the AI or the screen.

import type { EstadoDaConversa } from '../dados/tipos';
import type { GenreId } from './genres';

export const AMBIENTS = ['quente', 'frio', 'natureza', 'agua', 'neve', 'cidade', 'deserto', 'tecnologia', 'magico'] as const;
export const LIGHTS = ['dia', 'entardecer', 'noite'] as const;
export const MOODS = ['calmo', 'romantico', 'intimo', 'alegre', 'tenso', 'medo', 'triste', 'misterio'] as const;
export const EFFECTS = ['nenhum', 'chuva', 'tempestade', 'neve', 'neblina', 'vagalumes', 'brasas', 'petalas', 'poeira', 'estrelas'] as const;

export type Ambient = (typeof AMBIENTS)[number];
export type Light = (typeof LIGHTS)[number];
export type Mood = (typeof MOODS)[number];
export type Effect = (typeof EFFECTS)[number];

const fold = (v: unknown) =>
  typeof v === 'string'
    ? v
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .trim()
    : '';

/** Accepts the tag with or without accents and in any case; anything off the list becomes ''. */
function pick<T extends string>(list: readonly T[], v: unknown): T | '' {
  const f = fold(v).replace(/[\s-]+/g, '');
  const aliases: Record<string, string> = { vagalume: 'vagalumes', petala: 'petalas', brasa: 'brasas', estrela: 'estrelas', romance: 'romantico', assustador: 'medo', terror: 'medo', misterioso: 'misterio', tarde: 'entardecer', madrugada: 'noite', manha: 'dia' };
  const value = aliases[f] ?? f;
  return (list as readonly string[]).includes(value) ? (value as T) : '';
}

export interface SceneTags {
  ambient: Ambient | '';
  light: Light | '';
  mood: Mood | '';
  effect: Effect | '';
}

export function readSceneTags(o: Record<string, unknown>): SceneTags {
  return { ambient: pick(AMBIENTS, o.ambiente), light: pick(LIGHTS, o.luz), mood: pick(MOODS, o.tom), effect: pick(EFFECTS, o.efeito) };
}

// ---------- colours ----------

interface Palette {
  top: string;
  bottom: string;
  glow: string;
  /** A second colour of the place, spread in patches across the background with the glow. */
  spot: string;
}

/** Dark-theme palettes per kind of place. The light theme washes them toward the cream background. */
const AMBIENT_PALETTE: Record<Ambient | 'neutro', Palette> = {
  neutro: { top: '#22171f', bottom: '#120d11', glow: '#ff8a5b', spot: '#8a3d6b' },
  quente: { top: '#3b2413', bottom: '#170d08', glow: '#d48a2c', spot: '#9c3a1c' },
  frio: { top: '#1e2631', bottom: '#0e1217', glow: '#7d97b0', spot: '#3f6f7a' },
  natureza: { top: '#1c3120', bottom: '#0b150d', glow: '#86b35f', spot: '#c9a63c' },
  agua: { top: '#11303b', bottom: '#08151b', glow: '#4fb6c8', spot: '#2f5fb0' },
  neve: { top: '#2b3646', bottom: '#131a23', glow: '#d6e8f7', spot: '#8f84c9' },
  cidade: { top: '#25202f', bottom: '#100e16', glow: '#b07ee0', spot: '#2fb5c9' },
  deserto: { top: '#3d2b16', bottom: '#1b1209', glow: '#e6a95a', spot: '#b5532e' },
  tecnologia: { top: '#141b3b', bottom: '#080a19', glow: '#4f7fff', spot: '#22c7d9' },
  magico: { top: '#2c1839', bottom: '#11091a', glow: '#b46fff', spot: '#2fb5a0' },
};

/** Colour washed over the place by the mood, and how strongly. */
const MOOD_TINT: Record<Mood, { color: string; strength: number }> = {
  calmo: { color: '#000000', strength: 0 },
  romantico: { color: '#8c1d3f', strength: 0.38 },
  intimo: { color: '#701032', strength: 0.5 },
  alegre: { color: '#ffc861', strength: 0.16 },
  tenso: { color: '#7a1717', strength: 0.28 },
  medo: { color: '#1a0709', strength: 0.55 },
  triste: { color: '#2c3d5e', strength: 0.34 },
  misterio: { color: '#3c2a70', strength: 0.34 },
};

/** Genres set the mood until the AI says otherwise. */
const GENRE_MOOD: Partial<Record<GenreId, Mood>> = {
  horror: 'medo',
  comedy: 'alegre',
  mystery: 'misterio',
  drama: 'triste',
  slice: 'calmo',
  crime: 'tenso',
  western: 'tenso',
  royalty: 'misterio',
  mythology: 'misterio',
  sports: 'alegre',
  workplace: 'calmo',
};

export interface Backdrop {
  top: string;
  bottom: string;
  glow: string;
  spot: string;
  /** 0..1: how much the glow shows. */
  glowStrength: number;
  tint: string;
  tintStrength: number;
  /** 0..1: darkness laid over everything (night, fear). */
  dim: number;
  effect: Effect;
}

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  const f = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${f(r1, r2)}${f(g1, g2)}${f(b1, b2)}`;
}

/** The light of the scene: the AI's tag first, then the story clock, then the device clock. */
export function lightOf(tag: Light | '', storyHour: string, now: Date): Light {
  if (tag) return tag;
  const h = /^(\d{2}):/.exec(storyHour) ? Number(storyHour.slice(0, 2)) : now.getHours();
  if (h >= 6 && h < 17) return 'dia';
  if (h >= 17 && h < 19) return 'entardecer';
  return 'noite';
}

export function backdropFor(
  estado: Pick<EstadoDaConversa, 'sceneAmbient' | 'sceneLight' | 'sceneMood' | 'sceneEffect' | 'hora'>,
  genres: GenreId[],
  theme: 'escuro' | 'claro',
  now: Date,
): Backdrop {
  const place = AMBIENT_PALETTE[estado.sceneAmbient || 'neutro'];
  const light = lightOf(estado.sceneLight, estado.hora, now);
  const mood: Mood = estado.sceneMood || genres.map((g) => GENRE_MOOD[g]).find((m): m is Mood => !!m) || 'calmo';
  const tint = MOOD_TINT[mood];

  let dim = light === 'noite' ? 0.42 : light === 'entardecer' ? 0.12 : 0;
  if (mood === 'medo') dim += 0.2;
  const glowStrength = light === 'noite' ? 0.28 : light === 'entardecer' ? 0.45 : 0.55;
  let top = place.top;
  let glow = place.glow;
  let spot = place.spot;
  if (light === 'entardecer') {
    top = mix(top, '#5a2a14', 0.35);
    glow = mix(glow, '#ff8a3d', 0.4);
    spot = mix(spot, '#c2412f', 0.35);
  }
  // A romantic or intimate scene pulls the second colour toward wine red too.
  if (mood === 'romantico' || mood === 'intimo') spot = mix(spot, '#b02a55', 0.55);

  if (theme === 'claro') {
    // Same hues, washed toward the cream background so text keeps its contrast.
    const cream = '#fbf4ea';
    return {
      top: mix(top, cream, 0.8),
      bottom: mix(place.bottom, cream, 0.88),
      glow: mix(glow, cream, 0.35),
      spot: mix(spot, cream, 0.4),
      glowStrength: glowStrength * 0.6,
      tint: mix(tint.color, cream, 0.45),
      tintStrength: tint.strength * 0.5,
      dim: dim * 0.25,
      effect: estado.sceneEffect && estado.sceneEffect !== 'nenhum' ? estado.sceneEffect : 'nenhum',
    };
  }
  return {
    top,
    bottom: place.bottom,
    glow,
    spot,
    glowStrength: Math.min(glowStrength, 1),
    tint: tint.color,
    tintStrength: tint.strength,
    dim: Math.min(dim, 0.7),
    effect: estado.sceneEffect && estado.sceneEffect !== 'nenhum' ? estado.sceneEffect : 'nenhum',
  };
}

// ---------- 8.1.0: the cover of a scene as the background ----------

export type Rgb = [number, number, number];

/** WCAG relative luminance of an sRGB colour (0 to 255 per channel). */
export function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** "#1b141a" -> [27, 20, 26]; null when it is not a 6-digit hex. */
export function hexToRgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** What the browser shows: the overlay over the picture at this opacity (sRGB blend, as CSS does). */
export function blend(under: Rgb, over: Rgb, alpha: number): Rgb {
  return under.map((c, i) => Math.round(c * (1 - alpha) + over[i]! * alpha)) as Rgb;
}

/**
 * How opaque the theme's background must lie over the cover so the text still reads: the least
 * opacity (from `floor` up) where the cover's worst pixel (the brightest in the dark theme, the darkest
 * in the light one), under the overlay, keeps `target` contrast with the text. Measured, not guessed.
 */
export function coverDim(worst: Rgb, overlay: Rgb, text: Rgb, target = 4.5, floor = 0.55): number {
  for (let a = floor; a < 1; a += 0.01) {
    const alpha = Math.round(a * 100) / 100;
    if (contrast(blend(worst, overlay, alpha), text) >= target) return alpha;
  }
  return 1;
}

/** The pixel at the given luminance percentile (0.9 = near the brightest) of RGBA data. */
export function percentilePixel(data: ArrayLike<number>, p: number): Rgb {
  const px: { rgb: Rgb; l: number }[] = [];
  for (let i = 0; i + 3 < data.length; i += 4) {
    const rgb: Rgb = [data[i]!, data[i + 1]!, data[i + 2]!];
    px.push({ rgb, l: luminance(rgb) });
  }
  if (!px.length) return [0, 0, 0];
  px.sort((a, b) => a.l - b.l);
  return px[Math.min(px.length - 1, Math.max(0, Math.round(p * (px.length - 1))))]!.rgb;
}
