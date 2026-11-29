// ElevenLabs voice (6.9.0), with the person's own ElevenLabs key, straight from the device like the
// other providers (the API answers CORS with "*", checked on 28/11/2026). The voices are the ones the
// account has (GET /v2/voices): each character gets one by the gender label, always the same one,
// preferring voices marked as Portuguese or Brazilian. The model is Eleven v4 (90+ languages,
// Portuguese among them); if the account cannot use it, Multilingual v2 takes over.
import { genderOf } from '../../servicos/names';

export const ELEVENLABS_API = 'https://api.elevenlabs.io';
export const ELEVENLABS_MODEL = 'eleven_v4';
export const ELEVENLABS_FALLBACK_MODEL = 'eleven_multilingual_v2';
/** Plenty for a reply; the models take thousands of characters per request. */
export const ELEVENLABS_MAX_CHARS = 4000;

export interface ElevenVoice {
  voice_id: string;
  name: string;
  category?: string;
  labels?: { gender?: string; accent?: string; language?: string; age?: string; [k: string]: string | undefined };
}

export interface ElevenCharacter {
  id?: number;
  nome: string;
  genero: string;
}

/** A readable reason from an ElevenLabs error ("detail" with a "status" and a "message"). */
export async function elevenError(res: Response): Promise<Error> {
  let status = '';
  let message = '';
  try {
    const body = (await res.json()) as { detail?: { status?: string; message?: string } | string };
    if (typeof body.detail === 'string') message = body.detail;
    else {
      status = body.detail?.status ?? '';
      message = body.detail?.message ?? '';
    }
  } catch {
    // the HTTP status is enough
  }
  if (status === 'invalid_api_key' || (res.status === 401 && !status)) return new Error('a chave da ElevenLabs foi recusada.');
  if (status === 'quota_exceeded' || /quota/i.test(message)) return new Error('a conta da ElevenLabs está sem créditos neste mês.');
  if (status === 'detected_unusual_activity' || /unusual activity/i.test(message))
    return new Error('a ElevenLabs bloqueou o plano grátis desta conta por "atividade incomum" (acontece com VPN ou outra conta grátis na mesma rede).');
  if (status === 'voice_not_found' || (res.status === 404 && /voice/i.test(message)))
    return new Error('a voz escolhida para este personagem não existe mais na sua conta da ElevenLabs. Escolha outra no editor do personagem.');
  if (status === 'missing_permissions' || /permission/i.test(message)) return new Error('a chave da ElevenLabs não tem permissão de voz (Text to Speech e Voices, em "Read").');
  if (res.status === 429) return new Error('a ElevenLabs está no limite de pedidos agora. Tente de novo em instantes.');
  return new Error(message || `a ElevenLabs respondeu ${res.status}.`);
}

/** The voices of the account (up to 100, which covers the default ones and the ones the person saved). */
export async function listElevenVoices(key: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<ElevenVoice[]> {
  const res = await fetchImpl(`${ELEVENLABS_API}/v2/voices?page_size=100`, { headers: { 'xi-api-key': key }, signal });
  if (!res.ok) throw await elevenError(res);
  const body = (await res.json()) as { voices?: ElevenVoice[] };
  return (body.voices ?? []).filter((v) => v && typeof v.voice_id === 'string' && v.voice_id);
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

const speaksPortuguese = (v: ElevenVoice) => /^pt|portug|brazil|brasil/i.test(`${v.labels?.language ?? ''} ${v.labels?.accent ?? ''}`.trim());

/**
 * The voice of a character: same gender as the sheet (unknown gender: female, like the other engines),
 * Portuguese voices first when the account has any, then always the same one for that character.
 */
export function pickElevenVoice(voices: ElevenVoice[], c: ElevenCharacter): ElevenVoice | null {
  if (!voices.length) return null;
  const wanted = genderOf(c.genero) === 'm' ? 'male' : 'female';
  const sameGender = voices.filter((v) => (v.labels?.gender ?? '').toLowerCase() === wanted);
  const pool = sameGender.length ? sameGender : voices;
  const pt = pool.filter(speaksPortuguese);
  const list = (pt.length ? pt : pool).slice().sort((a, b) => a.voice_id.localeCompare(b.voice_id));
  return list[hash(`${c.id ?? ''}:${c.nome}`) % list.length] ?? null;
}

/** The account cannot use the model asked for (old plan, model off): worth one try with the older one. */
function modelRefused(status: number, text: string): boolean {
  return (status === 400 || status === 403 || status === 422) && /model/i.test(text);
}

/**
 * The audio (MP3) of `text` in the voice `voiceId`. Eleven v4 first, asked for Portuguese and a looser
 * stability (more feeling, as the docs advise for v4); Multilingual v2 if the account refuses v4.
 */
export async function elevenSpeech(text: string, voiceId: string, key: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<ArrayBuffer> {
  const url = `${ELEVENLABS_API}/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;
  const post = (body: object) =>
    fetchImpl(url, { method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' }, body: JSON.stringify(body), signal });
  const input = text.slice(0, ELEVENLABS_MAX_CHARS);
  let res = await post({ text: input, model_id: ELEVENLABS_MODEL, language_code: 'pt', voice_settings: { stability: 0.4 } });
  if (!res.ok) {
    const copy = res.clone();
    let detail = '';
    try {
      detail = await copy.text();
    } catch {
      // nothing to read
    }
    if (!modelRefused(res.status, detail)) throw await elevenError(res);
    res = await post({ text: input, model_id: ELEVENLABS_FALLBACK_MODEL });
    if (!res.ok) throw await elevenError(res);
  }
  return res.arrayBuffer();
}

// ---------------------------------------------------------------- sound effects (7.1.0)

/** The newest sound model (v2 is the default but goes away on 01/03/2027, says the documentation). */
export const ELEVENLABS_SFX_MODEL = 'eleven_text_to_sound_v3';
/** Where the sounds already made are kept, so the same sound is paid for once. Not "pai3-": the service worker would delete it. */
export const SFX_CACHE = 'voz-efeitos-elevenlabs';
/** Short on purpose: a gesture between two lines, not a scene. */
export const SFX_SECONDS = 1.5;

const sfxKey = (prompt: string) => `https://efeitos.pai3.local/${ELEVENLABS_SFX_MODEL}/${encodeURIComponent(prompt.toLowerCase().trim())}`;

/**
 * The sound of `prompt` ("backpack zipper opening") as MP3: from the cache if it was made before, or
 * made now by the Sound Effects API (and kept). Costs credits only the first time.
 */
export async function elevenSoundEffect(prompt: string, key: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<ArrayBuffer> {
  const text = prompt.replace(/\s+/g, ' ').trim().slice(0, 120);
  let cache: Cache | null = null;
  try {
    cache = typeof caches === 'undefined' ? null : await caches.open(SFX_CACHE);
    const hit = await cache?.match(sfxKey(text));
    if (hit) return await hit.arrayBuffer();
  } catch {
    cache = null; // no cache here (private window, old browser): just make it
  }
  const res = await fetchImpl(`${ELEVENLABS_API}/v1/sound-generation?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: ELEVENLABS_SFX_MODEL, duration_seconds: SFX_SECONDS, prompt_influence: 0.6 }),
    signal,
  });
  if (!res.ok) throw await elevenError(res);
  const audio = await res.arrayBuffer();
  try {
    await cache?.put(sfxKey(text), new Response(audio.slice(0), { headers: { 'Content-Type': 'audio/mpeg' } }));
  } catch {
    // keeping it is a bonus, never a failure
  }
  return audio;
}
