// Scenes (8.1.0): what a scene asks for, read from its text. Pure functions, no database and no AI.
//
// {user} is the person's persona. {char} is every character picked for the scene that is not in a
// numbered slot ("the rest"). {char1}, {char2}... are slots for specific characters, chosen when the
// scene starts. Any other {word} is a free field the person fills in when starting ({lugar}, {presente}).

import { categoriasEm, normalizarParaModeracao, type CategoriaBloqueada } from '../moderacao/palavras';
import { headsToSex } from '../servicos/minorLock';
import { NO_ROMANCE_UNDER } from '../servicos/relacionamento';
import type { Persona, Personagem, Scene, SceneRating } from '../dados/tipos';

export const MAX_SLOTS = 6;
export const MAX_SCENE_CAST = 6;
export const MAX_FIELDS = 6;

const TOKEN = /\{([\p{L}\p{N}_]+)\}/gu;

/** Every text of the scene that can carry a slot or a field. */
export function sceneTexts(s: Pick<Scene, 'title' | 'summary' | 'text' | 'stages' | 'endCondition' | 'rules'> & Partial<Pick<Scene, 'roles' | 'ambient'>>): string[] {
  return [s.title, s.summary, s.text, ...s.stages, s.endCondition, ...s.rules, ...Object.values(s.roles ?? {}), s.ambient?.place ?? '', s.ambient?.hour ?? '', s.ambient?.weather ?? ''];
}

const foldKey = (k: string) => k.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export interface SceneShape {
  /** Numbered slots in order ("char1", "char2"). */
  slots: string[];
  /** The text uses {char}: the rest of the picked characters (at least one). */
  usesRest: boolean;
  /** Free fields in the order they first appear ("lugar", "presente"). */
  fields: string[];
}

/** What the scene asks for, read from all of its texts. */
export function sceneShape(s: Parameters<typeof sceneTexts>[0]): SceneShape {
  const slots = new Set<number>();
  const fields: string[] = [];
  let usesRest = false;
  for (const t of sceneTexts(s)) {
    for (const m of t.matchAll(TOKEN)) {
      const key = foldKey(m[1]!);
      if (key === 'user') continue;
      if (key === 'char') usesRest = true;
      else if (/^char\d+$/.test(key)) {
        const n = Number(key.slice(4));
        if (n >= 1 && n <= MAX_SLOTS) slots.add(n);
      } else if (!fields.includes(key) && fields.length < MAX_FIELDS) fields.push(key);
    }
  }
  return { slots: [...slots].sort((a, b) => a - b).map((n) => `char${n}`), usesRest, fields };
}

/** How many characters the scene asks for, in words ("2 personagens", "1 ou mais", "2 + quantos quiser"). */
export function castLabel(shape: SceneShape): string {
  const n = shape.slots.length;
  if (!n) return '1 ou mais personagens';
  const base = n === 1 ? '1 personagem' : `${n} personagens`;
  return shape.usesRest ? `${base} + quantos quiser` : base;
}

// ---------- rating ----------

const ORDER: SceneRating[] = ['neutral', 'romance', 'sensual'];
const ROMANCE_WORDS = /\b(romant\w*|romance|namor\w*|paquer\w*|flert\w*|beij\w*|apaixon\w*|paixao|crush|declar\w+ (de amor|o amor|seu amor)|casal|amor|encontro romantico|date)\b/;

/**
 * The rating the text asks for on its own: sensual if it heads to sex (headsToSex, the franco's age lock
 * check), romance if it talks romance. A kiss alone is romance here: headsToSex counts it because for a
 * minor any contact is out, and during the scene that lock still rules over the rating.
 */
export function detectedRating(texts: string[]): SceneRating {
  const all = texts.join('\n');
  if (headsToSex(all.replace(/\bbeij[\p{L}]*/giu, ' '))) return 'sensual';
  if (ROMANCE_WORDS.test(normalizarParaModeracao(all).separado)) return 'romance';
  return 'neutral';
}

/** The author's mark, raised by the text when it asks for more; never lowered. */
export function effectiveRating(s: Parameters<typeof sceneTexts>[0] & Pick<Scene, 'rating'>): SceneRating {
  const found = detectedRating(sceneTexts(s));
  return ORDER.indexOf(found) > ORDER.indexOf(s.rating) ? found : s.rating;
}

export const RATING_LABEL: Record<SceneRating, string> = { neutral: 'Livre', romance: 'Romance', sensual: 'Sensual' };

/** Blocked words in any text of the scene (same list as a character sheet). */
export function blockedIn(s: Parameters<typeof sceneTexts>[0]): CategoriaBloqueada[] {
  return [...new Set(sceneTexts(s).flatMap((t) => categoriasEm(t)))];
}

// ---------- the age lock at the start ----------

export interface PickCheck {
  ok: boolean;
  /** Why not, said to the person. */
  reason: string;
}

type Aged = Pick<Personagem, 'nome' | 'idade'>;

/**
 * Whether these characters (and this persona) may play a scene of this rating. Romance: nobody under 14
 * (rule of 7.8.0). Sensual: nobody under 18, the persona included. Unknown age is ignored, as everywhere.
 */
export function canPlay(rating: SceneRating, cast: Aged[], persona: Pick<Persona, 'nome' | 'idade'>): PickCheck {
  const people: { name: string; age: number | null }[] = [...cast.map((c) => ({ name: c.nome, age: c.idade })), { name: persona.nome.trim() || 'Você', age: persona.idade }];
  if (rating === 'sensual') {
    const young = people.filter((p) => p.age != null && p.age < 18);
    if (young.length) return { ok: false, reason: `Esta cena é sensual e não pode ser jogada com ninguém menor de idade: ${young.map((p) => `${p.name} (${p.age} anos)`).join(', ')}.` };
  }
  if (rating === 'romance' || rating === 'sensual') {
    const kids = people.filter((p) => p.age != null && p.age < NO_ROMANCE_UNDER);
    if (kids.length) return { ok: false, reason: `Esta cena é de romance e não pode ser jogada com quem tem menos de ${NO_ROMANCE_UNDER} anos: ${kids.map((p) => `${p.name} (${p.age} anos)`).join(', ')}.` };
  }
  return { ok: true, reason: '' };
}

/** One character on its own, for the picker: why it cannot take part (or ''). */
export function whyNot(rating: SceneRating, c: Aged): string {
  if (c.idade == null) return '';
  if (rating === 'sensual' && c.idade < 18) return 'Menor de idade: não entra em cena sensual.';
  if (rating !== 'neutral' && c.idade < NO_ROMANCE_UNDER) return `Menos de ${NO_ROMANCE_UNDER} anos: não entra em cena de romance.`;
  return '';
}

// ---------- filling the text ----------

/** "Nerys", "Nerys e Elowen", "Nerys, Elowen e Soren". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
}

export interface Filling {
  /** Name for each numbered slot ("char1" -> "Nerys Vael"). */
  slots: Record<string, string>;
  /** Names of the rest ({char}). */
  rest: string[];
  /** Value of each free field. */
  fields: Record<string, string>;
}

/** The text with the slots and fields filled in. {user} stays: the prompt fills it per persona. */
export function fillText(text: string, f: Filling): string {
  return text.replace(TOKEN, (whole, raw: string) => {
    const key = foldKey(raw);
    if (key === 'user') return '{user}';
    if (key === 'char') return joinNames(f.rest) || 'os outros';
    if (/^char\d+$/.test(key)) return f.slots[key] ?? whole;
    const v = f.fields[key]?.trim();
    return v || raw;
  });
}

/** A field key as a label ("presente" -> "Presente", "nome_do_bar" -> "Nome do bar"). */
export function fieldLabel(key: string): string {
  const t = key.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
