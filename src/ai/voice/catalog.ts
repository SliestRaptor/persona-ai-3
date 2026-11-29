// The voices (6.6.0): the files of Supertonic 3 on Hugging Face, the ten local voices and the
// OpenAI ones, and which voice each character gets.
import { genderOf } from '../../servicos/names';
import type { CharacterVoice } from '../../dados/tipos';

/** Pinned revision of supertone-oss-archive/supertonic-3: the weights never change under the app. */
export const SUPERTONIC_REVISION = 'aafc6e32416a594460b32413efc49d7fe4ce6d46';
export const SUPERTONIC_BASE = `https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/${SUPERTONIC_REVISION}`;
/**
 * Where the files are kept. It must NOT start with "pai3-": the service worker deletes the app's
 * old "pai3-" caches on every update, and that would throw the voice away (CLAUDE.md, Stack).
 */
export const VOICE_CACHE = `voz-supertonic-3-${SUPERTONIC_REVISION.slice(0, 8)}`;

export const SUPERTONIC_FILES: { path: string; bytes: number }[] = [
  { path: 'onnx/tts.json', bytes: 8253 },
  { path: 'onnx/unicode_indexer.json', bytes: 277676 },
  { path: 'onnx/duration_predictor.onnx', bytes: 3700147 },
  { path: 'onnx/text_encoder.onnx', bytes: 36416150 },
  { path: 'onnx/vector_estimator.onnx', bytes: 256534781 },
  { path: 'onnx/vocoder.onnx', bytes: 101424195 },
  ...['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'].map((v) => ({ path: `voice_styles/${v}.json`, bytes: 292000 })),
];

export const SUPERTONIC_TOTAL_BYTES = SUPERTONIC_FILES.reduce((n, f) => n + f.bytes, 0);

export type LocalVoiceId = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'M1' | 'M2' | 'M3' | 'M4' | 'M5';
export const FEMALE_LOCAL: LocalVoiceId[] = ['F1', 'F2', 'F3', 'F4', 'F5'];
export const MALE_LOCAL: LocalVoiceId[] = ['M1', 'M2', 'M3', 'M4', 'M5'];

export const FEMALE_OPENAI = ['marin', 'coral', 'nova', 'shimmer', 'sage'];
export const MALE_OPENAI = ['cedar', 'ash', 'onyx', 'echo', 'verse'];
/** 7.0.0: the other OpenAI voices, that the automatic choice never uses but a person can pick. */
export const OTHER_OPENAI = ['alloy', 'ballad', 'fable'];
export const ALL_OPENAI = [...FEMALE_OPENAI, ...MALE_OPENAI, ...OTHER_OPENAI];
export const ALL_LOCAL: LocalVoiceId[] = [...FEMALE_LOCAL, ...MALE_LOCAL];

/** A stable small number from the character, so each one always gets the same voice. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/**
 * The voice of a character: the one picked for it in the editor (7.0.0), if it is a real one; if not,
 * by its gender, then always the same one of the five. Unknown gender: female.
 */
export function voiceFor(character: { id?: number; nome: string; genero: string; voice?: CharacterVoice }, engine: 'local' | 'openai'): string {
  const picked = (engine === 'local' ? character.voice?.local : character.voice?.openai) ?? '';
  if (picked && (engine === 'local' ? (ALL_LOCAL as string[]) : ALL_OPENAI).includes(picked)) return picked;
  const male = genderOf(character.genero) === 'm';
  const list = engine === 'local' ? (male ? MALE_LOCAL : FEMALE_LOCAL) : male ? MALE_OPENAI : FEMALE_OPENAI;
  return list[hash(`${character.id ?? ''}:${character.nome}`) % list.length];
}
