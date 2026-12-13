// Listening (7.3.0): what the person says in a call becomes text. Four engines (research in
// docs/pesquisa-stt.md): Whisper on the device (free, a download of about 565 MB), ElevenLabs Scribe and
// OpenAI with the person's own keys, and the browser's own speech recognition (phones; not in the PC app).
// The microphone part is here too: it waits for speech, records it and notices when the person stopped.
import { adultActive } from '../../adult/flag';
import type { ListenReply, ListenRequest } from './listen.worker';

export type ListenEngine = 'local' | 'elevenlabs' | 'openai' | 'navegador';
export type ListenChoice = 'auto' | ListenEngine;

export interface ListenKeys {
  openai: string;
  elevenlabs: string;
}

export const listening = $state({
  /** The device model is being downloaded or loaded. */
  loading: false,
  progress: 0,
  device: null as 'webgpu' | 'wasm' | null,
  error: '',
});

/** The browser's recognizer, when there is one (Chrome on Android, Safari; never the PC app). */
export function browserRecognizer(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
  // Electron exposes the object but it never hears anything (it needs a Google key it does not have).
  if (/Electron/i.test(navigator.userAgent)) return null;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** "Automatic": the best the person has. A key they already use wins over the 565 MB download. */
export function resolveListenEngine(choice: ListenChoice, keys: ListenKeys, voiceEngine: string): ListenEngine {
  // 9.0.0: in the +18 mode nothing goes to an outside service: the ear on the device only.
  if (adultActive()) return 'local';
  if (choice !== 'auto') return choice;
  if (voiceEngine === 'elevenlabs' && keys.elevenlabs) return 'elevenlabs';
  if (voiceEngine === 'openai' && keys.openai) return 'openai';
  if (keys.elevenlabs) return 'elevenlabs';
  if (keys.openai) return 'openai';
  return 'local';
}

// ---------------------------------------------------------------- audio helpers

/** Mono audio at `from` Hz to 16 kHz (what Whisper and the services want), by linear interpolation. */
export function resampleTo16k(pcm: Float32Array, from: number): Float32Array {
  if (from === 16000) return pcm;
  const ratio = from / 16000;
  const out = new Float32Array(Math.floor(pcm.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const x = i * ratio;
    const i0 = Math.floor(x);
    const i1 = Math.min(i0 + 1, pcm.length - 1);
    out[i] = pcm[i0]! + (pcm[i1]! - pcm[i0]!) * (x - i0);
  }
  return out;
}

/** 16-bit PCM WAV, accepted by both services. */
export function encodeWav(pcm: Float32Array, sampleRate = 16000): Blob {
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length * 2, true);
  w(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i]!)) * 32767, true);
  return new Blob([buf], { type: 'audio/wav' });
}

// ---------------------------------------------------------------- the services

async function serviceError(res: Response, who: string): Promise<Error> {
  let msg = '';
  try {
    const body = (await res.json()) as { error?: { message?: string }; detail?: { status?: string; message?: string } | string };
    msg = body.error?.message ?? (typeof body.detail === 'string' ? body.detail : (body.detail?.message ?? ''));
    if (typeof body.detail === 'object' && body.detail?.status === 'invalid_api_key') return new Error(`a chave da ${who} foi recusada.`);
    if (typeof body.detail === 'object' && body.detail?.status === 'quota_exceeded') return new Error(`a conta da ${who} está sem créditos.`);
  } catch {
    // the status is enough
  }
  if (res.status === 401) return new Error(`a chave da ${who} foi recusada.`);
  if (res.status === 429) return new Error(`a ${who} está no limite agora. Tente de novo em instantes.`);
  return new Error(msg || `a ${who} respondeu ${res.status}.`);
}

/** ElevenLabs Scribe v2. The answer has `text`, or `transcripts[].text` for audio with several channels. */
export async function transcribeElevenLabs(wav: Blob, key: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<string> {
  const form = new FormData();
  form.append('file', wav, 'fala.wav');
  form.append('model_id', 'scribe_v2');
  form.append('language_code', 'pt');
  form.append('tag_audio_events', 'false');
  const res = await fetchImpl('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': key }, body: form, signal });
  if (!res.ok) throw await serviceError(res, 'ElevenLabs');
  const body = (await res.json()) as { text?: string; transcripts?: { text?: string }[] };
  return (body.text ?? body.transcripts?.map((t) => t.text ?? '').join(' ') ?? '').trim();
}

/** OpenAI gpt-transcribe (Portuguese expected). */
export async function transcribeOpenAI(wav: Blob, key: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<string> {
  const form = new FormData();
  form.append('file', wav, 'fala.wav');
  form.append('model', 'gpt-transcribe');
  form.append('languages[]', 'pt');
  const res = await fetchImpl('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal });
  if (!res.ok) throw await serviceError(res, 'OpenAI');
  const body = (await res.json()) as { text?: string };
  return (body.text ?? '').trim();
}

// ---------------------------------------------------------------- Whisper on the device

let worker: Worker | null = null;
const waiting = new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>();
let ready: Promise<void> | null = null;
let nextId = 1;

function listenWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./listen.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<ListenReply>) => {
    const m = e.data;
    if (m.type === 'progress') listening.progress = m.total ? m.loaded / m.total : 0;
    else if (m.type === 'text') {
      waiting.get(m.id)?.resolve(m.text);
      waiting.delete(m.id);
    } else if (m.type === 'error' && m.id !== undefined) {
      waiting.get(m.id)?.reject(new Error(m.message));
      waiting.delete(m.id);
    }
  };
  return worker;
}

/** Downloads (the first time) and loads Whisper; the screen shows `listening.progress`. */
export function loadLocalListener(): Promise<void> {
  if (ready) return ready;
  listening.loading = true;
  listening.error = '';
  ready = new Promise<void>((resolve, reject) => {
    const w = listenWorker();
    const onMessage = (e: MessageEvent<ListenReply>) => {
      if (e.data.type === 'ready') {
        listening.device = e.data.device;
        w.removeEventListener('message', onMessage);
        resolve();
      } else if (e.data.type === 'error' && e.data.id === undefined) {
        w.removeEventListener('message', onMessage);
        reject(new Error(e.data.message));
      }
    };
    w.addEventListener('message', onMessage);
    w.postMessage({ type: 'load' } satisfies ListenRequest);
  }).finally(() => {
    listening.loading = false;
  });
  ready.catch((e) => {
    ready = null;
    listening.error = `Não deu para carregar o reconhecimento de voz: ${e instanceof Error ? e.message : e}`;
  });
  return ready;
}

export async function transcribeLocal(pcm16k: Float32Array): Promise<string> {
  await loadLocalListener();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    listenWorker().postMessage({ type: 'transcribe', id, pcm: pcm16k } satisfies ListenRequest, [pcm16k.buffer]);
  });
}

/** Whether the device model is already in this device's cache (transformers.js keeps it there). */
export async function localListenerDownloaded(): Promise<boolean> {
  try {
    if (typeof caches === 'undefined') return false;
    const cache = await caches.open('transformers-cache');
    const keys = await cache.keys();
    return keys.some((r) => r.url.includes('whisper-large-v3-turbo') && r.url.includes('encoder_model'));
  } catch {
    return false;
  }
}

export async function deleteLocalListener(): Promise<void> {
  worker?.terminate();
  worker = null;
  ready = null;
  listening.device = null;
  if (typeof caches !== 'undefined') await caches.delete('transformers-cache');
}

/** One utterance (16 kHz) to text with the chosen engine. */
export async function transcribe(engine: Exclude<ListenEngine, 'navegador'>, pcm16k: Float32Array, keys: ListenKeys, signal?: AbortSignal): Promise<string> {
  if (engine === 'local') return transcribeLocal(pcm16k);
  const wav = encodeWav(pcm16k);
  if (engine === 'elevenlabs') {
    if (!keys.elevenlabs) throw new Error('falta a chave da ElevenLabs.');
    return transcribeElevenLabs(wav, keys.elevenlabs, fetch, signal);
  }
  if (!keys.openai) throw new Error('falta a chave da OpenAI.');
  return transcribeOpenAI(wav, keys.openai, fetch, signal);
}

// ---------------------------------------------------------------- the microphone

export interface UtteranceOptions {
  /** Silence after speech that ends the utterance. */
  endSilenceMs?: number;
  /** Longest utterance; it is cut there. */
  maxMs?: number;
}

/**
 * Speech activity from loudness: the threshold follows the room's noise floor (measured in the quiet
 * moments), so a fan or a TV does not count as speech, and a soft voice still does.
 */
export class VoiceActivity {
  private floor = 0.004;
  speaking = false;
  private loudFor = 0;
  private quietFor = 0;

  constructor(private readonly endSilenceMs = 900) {}

  /** Feed the RMS of a frame of `ms` milliseconds; returns 'start', 'end' or null. */
  push(rms: number, ms: number): 'start' | 'end' | null {
    const threshold = Math.max(0.012, this.floor * 3);
    if (!this.speaking) {
      if (rms > threshold) {
        this.loudFor += ms;
        if (this.loudFor >= 120) {
          this.speaking = true;
          this.quietFor = 0;
          return 'start';
        }
      } else {
        this.loudFor = 0;
        // The floor drifts toward the quiet level (slowly up, fast down).
        this.floor = rms < this.floor ? this.floor * 0.7 + rms * 0.3 : this.floor * 0.98 + rms * 0.02;
      }
      return null;
    }
    if (rms < threshold * 0.8) {
      this.quietFor += ms;
      if (this.quietFor >= this.endSilenceMs) {
        this.speaking = false;
        this.loudFor = 0;
        return 'end';
      }
    } else this.quietFor = 0;
    return null;
  }
}

export interface Microphone {
  /** Waits for the person to speak and resolves with what was said (16 kHz), or null if stopped. */
  nextUtterance(onState?: (s: 'waiting' | 'hearing') => void): Promise<Float32Array | null>;
  /** Stops waiting (the current utterance resolves null). */
  pause(): void;
  close(): void;
  /** Loudness of the last frame (0 to 1), for the screen's level ring. */
  level(): number;
}

/** Opens the microphone (with echo cancellation, so the character's voice is not taken as the person's). */
export async function openMicrophone(opts: UtteranceOptions = {}): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  const ac = new AudioContext();
  const src = ac.createMediaStreamSource(stream);
  // ScriptProcessor is old but everywhere, and enough for one mono stream of speech.
  const proc = ac.createScriptProcessor(2048, 1, 1);
  const mute = ac.createGain();
  mute.gain.value = 0;
  src.connect(proc);
  proc.connect(mute).connect(ac.destination);

  const frameMs = (2048 / ac.sampleRate) * 1000;
  const maxMs = opts.maxMs ?? 30_000;
  let current: { resolve: (v: Float32Array | null) => void; chunks: Float32Array[]; vad: VoiceActivity; ms: number; onState?: (s: 'waiting' | 'hearing') => void } | null = null;
  // A little audio from before the speech started, so the first syllable is not cut.
  const preroll: Float32Array[] = [];
  let lastLevel = 0;

  const finish = (value: Float32Array | null) => {
    const c = current;
    current = null;
    c?.resolve(value);
  };

  proc.onaudioprocess = (e) => {
    const data = new Float32Array(e.inputBuffer.getChannelData(0));
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i]! * data[i]!;
    const rms = Math.sqrt(sum / data.length);
    lastLevel = Math.min(1, rms * 8);
    if (!current) return;
    preroll.push(data);
    if (preroll.length > 6) preroll.shift();
    const event = current.vad.push(rms, frameMs);
    if (event === 'start') {
      current.chunks.push(...preroll);
      current.onState?.('hearing');
    } else if (current.vad.speaking) {
      current.chunks.push(data);
      current.ms += frameMs;
    }
    if (event === 'end' || (current.vad.speaking && current.ms >= maxMs)) {
      const total = current.chunks.reduce((n, c) => n + c.length, 0);
      const all = new Float32Array(total);
      let o = 0;
      for (const c of current.chunks) {
        all.set(c, o);
        o += c.length;
      }
      finish(resampleTo16k(all, ac.sampleRate));
    }
  };

  return {
    nextUtterance(onState) {
      if (ac.state === 'suspended') void ac.resume();
      finish(null);
      preroll.length = 0;
      return new Promise((resolve) => {
        current = { resolve, chunks: [], vad: new VoiceActivity(opts.endSilenceMs ?? 900), ms: 0, onState };
        onState?.('waiting');
      });
    },
    pause() {
      finish(null);
    },
    close() {
      finish(null);
      proc.onaudioprocess = null;
      try {
        src.disconnect();
        proc.disconnect();
      } catch {
        // already disconnected
      }
      for (const t of stream.getTracks()) t.stop();
      void ac.close();
    },
    level: () => lastLevel,
  };
}

// ---------------------------------------------------------------- the browser's own recognizer

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

/** One utterance through the browser's recognizer; resolves '' when nothing was heard. */
export function hearWithBrowser(): { result: Promise<string>; stop: () => void } {
  const Ctor = browserRecognizer();
  if (!Ctor) return { result: Promise.reject(new Error('este aparelho não tem o reconhecimento de voz do navegador.')), stop: () => {} };
  const rec = new Ctor();
  rec.lang = 'pt-BR';
  rec.continuous = false;
  rec.interimResults = false;
  let text = '';
  const result = new Promise<string>((resolve, reject) => {
    rec.onresult = (e) => {
      for (let i = 0; i < e.results.length; i++) if (e.results[i]!.isFinal) text += e.results[i]![0]!.transcript;
    };
    rec.onerror = (e) => (e.error === 'no-speech' || e.error === 'aborted' ? resolve('') : reject(new Error(`o reconhecimento de voz falhou (${e.error}).`)));
    rec.onend = () => resolve(text.trim());
  });
  rec.start();
  return { result, stop: () => rec.abort() };
}
