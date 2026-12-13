// The characters' voice (6.6.0): reads the lines of a reply out loud with the engine chosen in the
// settings. "local" is Supertonic 3 on the device (free, downloaded once), "openai" is gpt-4o-mini-tts
// with the person's own OpenAI key (the most expressive, paid per use), "sistema" is the device's own
// speech (no download; robotic on the PC, often good on phones). Since 6.9.0, "elevenlabs" is Eleven v4
// with the person's own ElevenLabs key (elevenlabs.ts). Only what the character SAYS is read:
// *actions*, (thoughts), {notes} and phone messages are left out.
import { adultActive } from '../../adult/flag';
import type { CharacterVoice } from '../../dados/tipos';
import { genderOf } from '../../servicos/names';
import { voiceFor } from './catalog';
import { elevenSoundEffect, elevenSpeech, listElevenVoices, pickElevenVoice, type ElevenVoice } from './elevenlabs';
import { speechOf, voiceTimeline, type VoiceStep } from './timeline';
import type { VoiceReply, VoiceRequest } from './voice.worker';

export type VoiceEngine = 'off' | 'local' | 'openai' | 'elevenlabs' | 'sistema';

/** The person's keys the voice may need (each one goes only to its own provider). */
export interface VoiceKeys {
  openai: string;
  elevenlabs: string;
}

/** 7.1.0: extras of the reading. */
export interface VoiceOptions {
  /** With ElevenLabs, play the sounds the AI marked in the actions ([sfx: ...]). */
  soundEffects?: boolean;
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
 * Only the spoken lines of a reply, ready to be read, as one line. The audio tags ([whispers]) stay
 * only when `keepTags` is on (ElevenLabs reads them as directions); the other voices would say the words.
 */
export function spokenText(displayText: string, keepTags = false): string {
  return speechOf(voiceTimeline(displayText, { keepTags, sfx: false }));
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
/** 7.1.0: a reply plays as several pieces (speech, sounds), all scheduled on the same clock. */
let sources: AudioBufferSourceNode[] = [];
let aborter: AbortController | null = null;
let systemTimer: ReturnType<typeof setTimeout> | null = null;
let turn = 0;

function audioContext(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** 7.3.0: resolves when the voice is quiet again (nothing preparing, nothing playing). */
export function waitVoiceIdle(pollMs = 120): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (!voice.preparing && !voice.speaking) resolve();
      else setTimeout(check, pollMs);
    };
    setTimeout(check, pollMs);
  });
}

export function stopVoice(): void {
  turn++;
  aborter?.abort();
  aborter = null;
  for (const s of sources) {
    try {
      s.stop();
    } catch {
      // already stopped
    }
  }
  sources = [];
  if (systemTimer) clearTimeout(systemTimer);
  systemTimer = null;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  voice.preparing = null;
  voice.speaking = null;
}

/**
 * Reads `displayText` (the reply as the screen shows it) with the character's voice. `key` names the
 * message, so the screen knows which one is preparing or playing. Errors land in `voice.error`.
 *
 * 7.1.0: the reply is read in pieces (`voiceTimeline`): each run of speech on its own, a short pause
 * where an action or a thought sits between two runs, and, with ElevenLabs, the sound the AI marked in
 * an action. The next piece is made while the current one plays, so the pauses stay close to the plan.
 */
export async function speak(key: string, displayText: string, c: VoiceCharacter, engine: VoiceEngine, keys: VoiceKeys, options: VoiceOptions = {}): Promise<void> {
  stopVoice();
  voice.error = '';
  if (engine === 'off') return;
  // 9.0.0: in the +18 mode the text never goes to an outside voice: the one on the device reads it.
  if (adultActive() && (engine === 'openai' || engine === 'elevenlabs')) engine = 'local';
  const eleven = engine === 'elevenlabs';
  const steps = voiceTimeline(displayText, { keepTags: eleven, sfx: eleven && !!options.soundEffects && !!keys.elevenlabs });
  if (!steps.some((s) => s.kind === 'speech')) return;
  const mine = ++turn;
  voice.preparing = key;
  try {
    if (engine === 'sistema') {
      speakWithSystem(key, steps, c, mine);
      return;
    }
    if (engine === 'openai' && !keys.openai) throw new Error('falta a chave da OpenAI nas configurações.');
    if (eleven && !keys.elevenlabs) throw new Error('falta a chave da ElevenLabs, em "Voz dos personagens" nas configurações.');
    if (engine === 'local') {
      if (voice.downloaded === null) await checkLocalVoice();
      if (!voice.downloaded) throw new Error('a voz do aparelho ainda não foi baixada. Baixe nas Configurações, em "Voz dos personagens".');
    }
    const ac = audioContext();
    aborter = new AbortController();
    const signal = aborter.signal;

    const make = async (step: Exclude<VoiceStep, { kind: 'pause' }>): Promise<AudioBuffer | null> => {
      if (step.kind === 'sfx') {
        // A sound that fails (no credit for it, a refused prompt) is skipped: the speech goes on.
        try {
          return await ac.decodeAudioData(await elevenSoundEffect(step.prompt, keys.elevenlabs, fetch, signal));
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') throw e;
          console.warn('[voz] o efeito sonoro não saiu:', step.prompt, e);
          return null;
        }
      }
      if (engine === 'openai') return openaiAudio(step.text, c, keys.openai, ac, signal);
      if (eleven) return elevenAudio(step.text, c, keys.elevenlabs, ac, signal);
      const { pcm, sampleRate } = await localAudio(step.text, voiceFor(c, 'local'));
      const b = ac.createBuffer(1, pcm.length, sampleRate);
      b.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
      return b;
    };

    let cursor = 0;
    let gap = 0;
    let lastSource: AudioBufferSourceNode | null = null;
    for (const step of steps) {
      if (step.kind === 'pause') {
        gap += step.seconds;
        continue;
      }
      const buffer = await make(step);
      if (turn !== mine) return;
      if (!buffer) continue;
      const s = ac.createBufferSource();
      s.buffer = buffer;
      s.connect(ac.destination);
      const at = Math.max(ac.currentTime + 0.05, cursor + gap);
      s.start(at);
      cursor = at + buffer.duration;
      gap = 0;
      sources.push(s);
      lastSource = s;
      if (voice.preparing === key) {
        voice.preparing = null;
        voice.speaking = key;
      }
    }
    if (!lastSource) throw new Error('nada para ler nesta fala.');
    const finalSource = lastSource;
    finalSource.onended = () => {
      if (turn === mine) {
        voice.speaking = null;
        sources = [];
      }
    };
  } catch (e) {
    if (turn !== mine || (e instanceof DOMException && e.name === 'AbortError')) return;
    voice.preparing = null;
    voice.speaking = null;
    voice.error = `A voz não saiu: ${e instanceof Error ? e.message : e}`;
  }
}

/** The device's own speech, piece by piece, waiting the pauses between them. */
function speakWithSystem(key: string, steps: VoiceStep[], c: VoiceCharacter, mine: number): void {
  if (typeof speechSynthesis === 'undefined') throw new Error('este aparelho não tem voz do sistema.');
  const v = systemVoice(c);
  let i = 0;
  const next = (): void => {
    if (turn !== mine) return;
    let wait = 0;
    while (i < steps.length && steps[i]!.kind !== 'speech') {
      const s = steps[i]!;
      if (s.kind === 'pause') wait += s.seconds;
      i++;
    }
    const step = steps[i++];
    if (!step || step.kind !== 'speech') {
      voice.speaking = null;
      return;
    }
    systemTimer = setTimeout(() => {
      if (turn !== mine) return;
      const u = new SpeechSynthesisUtterance(step.text);
      u.lang = 'pt-BR';
      if (v) u.voice = v;
      u.onend = u.onerror = () => next();
      speechSynthesis.speak(u);
    }, wait * 1000);
  };
  voice.preparing = null;
  voice.speaking = key;
  next();
}
