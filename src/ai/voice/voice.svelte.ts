// The characters' voice (6.6.0): reads the lines of a reply out loud with the engine chosen in the
// settings. "local" is Supertonic 3 on the device (free, downloaded once), "openai" is gpt-4o-mini-tts
// with the person's own OpenAI key (the most expressive, paid per use), "sistema" is the device's own
// speech (no download; robotic on the PC, often good on phones). Since 6.9.0, "elevenlabs" is Eleven v4
// with the person's own ElevenLabs key (elevenlabs.ts). Only what the character SAYS is read:
// *actions*, (thoughts), {notes} and phone messages are left out.
import { dividirEmPartes } from '../blocos';
import { segmentos, stripAudioTags } from '../formato';
import type { CharacterVoice } from '../../dados/tipos';
import { genderOf } from '../../servicos/names';
import { voiceFor } from './catalog';
import { elevenSpeech, listElevenVoices, pickElevenVoice, type ElevenVoice } from './elevenlabs';
import type { VoiceReply, VoiceRequest } from './voice.worker';

export type VoiceEngine = 'off' | 'local' | 'openai' | 'elevenlabs' | 'sistema';

/** The person's keys the voice may need (each one goes only to its own provider). */
export interface VoiceKeys {
  openai: string;
  elevenlabs: string;
}

export interface VoiceCharacter {
  id?: number;
  nome: string;
  genero: string;
  papel?: string;
  personalidade?: string;
  /** 7.0.0: the voice picked in the editor, per engine. */
  voice?: CharacterVoice;
}

export const voice = $state({
  /** The local voice is in this device's cache. null = not checked yet. */
  downloaded: null as boolean | null,
  downloading: false,
  progress: 0,
  /** Where the local voice runs once loaded. */
  device: null as 'webgpu' | 'wasm' | null,
  /** The message being prepared (the AI is "thinking" the audio) and the one being heard. */
  preparing: null as string | null,
  speaking: null as string | null,
  error: '',
});

/**
 * Only the spoken lines of a reply, ready to be read. The audio tags ([whispers], [laughs]) stay only
 * when `keepTags` is on (ElevenLabs reads them as directions); the other voices would say the words.
 */
export function spokenText(displayText: string, keepTags = false): string {
  const lines: string[] = [];
  for (const part of dividirEmPartes(displayText)) {
    if (part.tipo !== 'fala') continue;
    for (const s of segmentos(part.texto)) if (s.tipo === 'fala') lines.push(s.texto);
  }
  const joined = lines.join(' ');
  const tags: string[] = [];
  // Keep the tags apart while the brackets of everything else are cleaned up.
  const marked = keepTags ? joined.replace(/\[[a-z][a-z'-]*(?: [a-z][a-z'-]*){0,2}\]/g, (m) => `\u0000${tags.push(m) - 1}\u0000`) : stripAudioTags(joined);
  return marked
    .replace(/[*{}()[\]]/g, ' ')
    .replace(/\u0000(\d+)\u0000/g, (_, i: string) => tags[Number(i)] ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------- local voice (worker)

let worker: Worker | null = null;
const waiting = new Map<number, { resolve: (v: { pcm: Float32Array; sampleRate: number }) => void; reject: (e: Error) => void }>();
let onceListeners: ((m: VoiceReply) => void)[] = [];

function voiceWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<VoiceReply>) => {
    const m = e.data;
    if (m.type === 'progress') voice.progress = m.total ? m.loaded / m.total : 0;
    else if (m.type === 'ready') voice.device = m.device;
    else if (m.type === 'audio') {
      waiting.get(m.id)?.resolve({ pcm: m.pcm, sampleRate: m.sampleRate });
      waiting.delete(m.id);
    } else if (m.type === 'error' && m.id !== undefined) {
      waiting.get(m.id)?.reject(new Error(m.message));
      waiting.delete(m.id);
    }
    const ls = onceListeners;
    onceListeners = [];
    for (const l of ls) l(m);
  };
  return worker;
}

/** Sends a request and waits for the first reply of one of the given types. */
function ask(req: VoiceRequest, until: VoiceReply['type'][]): Promise<VoiceReply> {
  return new Promise((resolve) => {
    const listen = (m: VoiceReply) => {
      if (until.includes(m.type) || (m.type === 'error' && m.id === undefined)) resolve(m);
      else onceListeners.push(listen);
    };
    onceListeners.push(listen);
    voiceWorker().postMessage(req);
  });
}

export async function checkLocalVoice(): Promise<boolean> {
  const r = await ask({ type: 'status' }, ['status']);
  voice.downloaded = r.type === 'status' && r.downloaded;
  return voice.downloaded;
}

export async function downloadLocalVoice(): Promise<void> {
  if (voice.downloading) return;
  voice.downloading = true;
  voice.error = '';
  voice.progress = 0;
  try {
    const r = await ask({ type: 'download' }, ['downloaded']);
    if (r.type === 'error') throw new Error(r.message);
    voice.downloaded = true;
  } catch (e) {
    voice.error = `Não deu para baixar a voz: ${e instanceof Error ? e.message : e}. Tente de novo (o que já baixou fica guardado).`;
  } finally {
    voice.downloading = false;
  }
}

export async function deleteLocalVoice(): Promise<void> {
  stopVoice();
  await ask({ type: 'delete' }, ['deleted']);
  voice.downloaded = false;
  voice.device = null;
}

let nextId = 1;
function localAudio(text: string, voiceId: string): Promise<{ pcm: Float32Array; sampleRate: number }> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    voiceWorker().postMessage({ type: 'speak', id, text, voice: voiceId, speed: 1.05 } satisfies VoiceRequest);
  });
}

// ---------------------------------------------------------------- OpenAI voice

/** Short directions for the OpenAI voice: who is talking and how, never the story itself. */
export function openaiInstructions(c: VoiceCharacter): string {
  const who = [c.nome, c.papel].filter(Boolean).join(', ');
  const firstSentence = (c.personalidade ?? '').replace(/\{char\}/g, c.nome).split(/(?<=[.!?])\s/)[0]?.slice(0, 220) ?? '';
  const style = (c.voice?.style ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return [
    `Fale em português do Brasil, com sotaque brasileiro e naturalidade, como ${who} falaria numa conversa.`,
    firstSentence ? `Jeito: ${firstSentence}` : '',
    // 7.0.0: how this character's voice sounds, written by the person in the editor.
    style ? `A voz: ${style}` : '',
    'Leia só o texto, com a emoção que ele pede, sem narrar nem anunciar nada.',
  ]
    .filter(Boolean)
    .join(' ');
}

async function openaiAudio(text: string, c: VoiceCharacter, key: string, ctx: AudioContext, signal: AbortSignal): Promise<AudioBuffer> {
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: voiceFor(c, 'openai'), input: text.slice(0, 4000), instructions: openaiInstructions(c), response_format: 'mp3' }),
    signal,
  });
  if (!res.ok) {
    let why = `${res.status}`;
    try {
      why = ((await res.json()) as { error?: { message?: string } }).error?.message ?? why;
    } catch {
      // the status is enough
    }
    throw new Error(res.status === 401 ? 'a chave da OpenAI foi recusada.' : res.status === 429 ? 'a conta da OpenAI está sem crédito ou no limite.' : why);
  }
  return ctx.decodeAudioData(await res.arrayBuffer());
}

// ---------------------------------------------------------------- ElevenLabs voice

/** The account's voices, asked once per key while the app is open. */
const elevenVoices = new Map<string, Promise<ElevenVoice[]>>();

/** 7.0.0: the account's voices for the editor's picker (same list the automatic choice uses). */
export function elevenVoiceList(key: string): Promise<ElevenVoice[]> {
  return voicesOf(key);
}

function voicesOf(key: string): Promise<ElevenVoice[]> {
  let p = elevenVoices.get(key);
  if (!p) {
    p = listElevenVoices(key);
    elevenVoices.set(key, p);
    // A failed list (wrong key, no network) is not kept: the next try asks again.
    p.catch(() => elevenVoices.delete(key));
  }
  return p;
}

async function elevenAudio(text: string, c: VoiceCharacter, key: string, ac: AudioContext, signal: AbortSignal): Promise<AudioBuffer> {
  // 7.0.0: the voice picked in the editor goes straight; only the automatic one needs the list.
  const chosen = c.voice?.elevenlabs?.trim();
  const voiceId = chosen || pickElevenVoice(await voicesOf(key), c)?.voice_id;
  if (!voiceId) throw new Error('a sua conta da ElevenLabs não tem nenhuma voz. Adicione uma em "My Voices", no site deles.');
  return ac.decodeAudioData(await elevenSpeech(text, voiceId, key, fetch, signal));
}

// ---------------------------------------------------------------- system voice

/** 7.0.0: the device's Portuguese voices, for the editor's picker. */
export function systemVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return [];
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('pt'));
}

function systemVoice(c: VoiceCharacter): SpeechSynthesisVoice | null {
  const chosen = c.voice?.sistema && speechSynthesis.getVoices().find((v) => v.name === c.voice?.sistema);
  if (chosen) return chosen;
  const all = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('pt'));
  const br = all.filter((v) => v.lang.toLowerCase() === 'pt-br');
  const pool = br.length ? br : all;
  const male = genderOf(c.genero) === 'm';
  const femaleNames = /maria|francisca|thalita|luciana|vit[oó]ria|camila|fernanda|let[ií]cia|female|feminin/i;
  const maleNames = /daniel|antonio|ant[oô]nio|ricardo|male|masculin/i;
  return pool.find((v) => (male ? maleNames : femaleNames).test(v.name)) ?? pool[0] ?? null;
}

// ---------------------------------------------------------------- playing

let ctx: AudioContext | null = null;
let source: AudioBufferSourceNode | null = null;
let aborter: AbortController | null = null;
let turn = 0;

function audioContext(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function stopVoice(): void {
  turn++;
  aborter?.abort();
  aborter = null;
  try {
    source?.stop();
  } catch {
    // already stopped
  }
  source = null;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  voice.preparing = null;
  voice.speaking = null;
}

/**
 * Reads `displayText` (the reply as the screen shows it) with the character's voice. `key` names the
 * message, so the screen knows which one is preparing or playing. Errors land in `voice.error`.
 */
export async function speak(key: string, displayText: string, c: VoiceCharacter, engine: VoiceEngine, keys: VoiceKeys): Promise<void> {
  stopVoice();
  voice.error = '';
  const text = spokenText(displayText, engine === 'elevenlabs');
  if (!text || engine === 'off') return;
  const mine = ++turn;
  voice.preparing = key;
  try {
    if (engine === 'sistema') {
      if (typeof speechSynthesis === 'undefined') throw new Error('este aparelho não tem voz do sistema.');
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR';
      const v = systemVoice(c);
      if (v) u.voice = v;
      u.onend = u.onerror = () => {
        if (turn === mine) voice.speaking = null;
      };
      voice.preparing = null;
      voice.speaking = key;
      speechSynthesis.speak(u);
      return;
    }
    const ac = audioContext();
    let buffer: AudioBuffer;
    if (engine === 'openai') {
      if (!keys.openai) throw new Error('falta a chave da OpenAI nas configurações.');
      aborter = new AbortController();
      buffer = await openaiAudio(text, c, keys.openai, ac, aborter.signal);
    } else if (engine === 'elevenlabs') {
      if (!keys.elevenlabs) throw new Error('falta a chave da ElevenLabs, em "Voz dos personagens" nas configurações.');
      aborter = new AbortController();
      buffer = await elevenAudio(text, c, keys.elevenlabs, ac, aborter.signal);
    } else {
      if (voice.downloaded === null) await checkLocalVoice();
      if (!voice.downloaded) throw new Error('a voz do aparelho ainda não foi baixada. Baixe nas Configurações, em "Voz dos personagens".');
      const { pcm, sampleRate } = await localAudio(text, voiceFor(c, 'local'));
      buffer = ac.createBuffer(1, pcm.length, sampleRate);
      buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
    }
    if (turn !== mine) return;
    const s = ac.createBufferSource();
    s.buffer = buffer;
    s.connect(ac.destination);
    s.onended = () => {
      if (turn === mine) {
        voice.speaking = null;
        source = null;
      }
    };
    source = s;
    voice.preparing = null;
    voice.speaking = key;
    s.start();
  } catch (e) {
    if (turn !== mine || (e instanceof DOMException && e.name === 'AbortError')) return;
    voice.preparing = null;
    voice.speaking = null;
    voice.error = `A voz não saiu: ${e instanceof Error ? e.message : e}`;
  }
}
