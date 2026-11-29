// Sound effects (4.4.0), synthesized on the spot with Web Audio: no audio files to load, nothing
// to license, and each sound is a few notes long. Quiet on purpose (a chat app is read at night,
// often with other people around), and switched off in the settings with `config.sons`.
// 6.8.0 added the story sounds (she wrote on her own, closer, more distant, thunder) and the small
// ones for deleting, switching versions and creating a character. Some use filtered noise instead
// of a tone (the swish, the paper flick, the thunder).

export type SoundId =
  | 'send'
  | 'receive'
  | 'phone'
  | 'achievement'
  | 'coin'
  | 'error'
  | 'initiative'
  | 'closer'
  | 'distant'
  | 'delete'
  | 'version'
  | 'created'
  | 'thunder';

interface Note {
  /** Start, in seconds after the sound begins. */
  at: number;
  freq: number;
  /** Frequency at the end (a slide), when different from `freq`. */
  to?: number;
  dur: number;
  wave: OscillatorType;
  gain: number;
  /**
   * White noise through a filter instead of a tone; `freq` and `to` move the filter. The filter keeps
   * only a slice of the noise, so noise notes need a bigger `gain` to sound as loud as a tone.
   */
  noise?: BiquadFilterType;
  /** Filter sharpness for noise (default 1). */
  q?: number;
  /** Seconds the note takes to reach full volume (default 12 ms). */
  attack?: number;
}

/**
 * The notes of each sound. Kept short: everything ends in under half a second except the thunder,
 * which rolls for about a second and a half (still quiet, and only when the scene turns stormy).
 */
export const SOUNDS: Record<SoundId, Note[]> = {
  // A soft "pop" going up: the message left.
  send: [{ at: 0, freq: 520, to: 880, dur: 0.07, wave: 'sine', gain: 0.5 }],
  // Two warm notes (E5, A5): someone answered.
  receive: [
    { at: 0, freq: 659.25, dur: 0.12, wave: 'triangle', gain: 0.45 },
    { at: 0.09, freq: 880, dur: 0.18, wave: 'triangle', gain: 0.4 },
  ],
  // Two short buzzes, like a phone on the table: a [CELULAR] message arrived.
  phone: [
    { at: 0, freq: 170, dur: 0.11, wave: 'square', gain: 0.14 },
    { at: 0.16, freq: 170, dur: 0.11, wave: 'square', gain: 0.14 },
  ],
  // A rising arpeggio (C6, E6, G6, C7): an achievement paid out.
  achievement: [
    { at: 0, freq: 1046.5, dur: 0.1, wave: 'triangle', gain: 0.35 },
    { at: 0.07, freq: 1318.5, dur: 0.1, wave: 'triangle', gain: 0.35 },
    { at: 0.14, freq: 1568, dur: 0.1, wave: 'triangle', gain: 0.35 },
    { at: 0.21, freq: 2093, dur: 0.22, wave: 'triangle', gain: 0.3 },
  ],
  // Two quick bright notes (B5, E6): diamonds came in or were spent.
  coin: [
    { at: 0, freq: 987.8, dur: 0.06, wave: 'square', gain: 0.12 },
    { at: 0.06, freq: 1318.5, dur: 0.16, wave: 'square', gain: 0.12 },
  ],
  // A low tone sliding down: something went wrong.
  error: [{ at: 0, freq: 320, to: 190, dur: 0.22, wave: 'sine', gain: 0.45 }],
  // 6.8.0. Two soft knocks and a little ping: she wrote on her own, without you saying anything.
  initiative: [
    { at: 0, freq: 210, to: 150, dur: 0.07, wave: 'sine', gain: 0.5 },
    { at: 0.11, freq: 210, to: 150, dur: 0.07, wave: 'sine', gain: 0.45 },
    { at: 0.22, freq: 1174.7, dur: 0.22, wave: 'triangle', gain: 0.28 },
  ],
  // A warm rising major chord, played one note after the other (F5, A5, C6): you got closer.
  closer: [
    { at: 0, freq: 698.5, dur: 0.3, wave: 'sine', gain: 0.38, attack: 0.03 },
    { at: 0.08, freq: 880, dur: 0.3, wave: 'sine', gain: 0.34, attack: 0.03 },
    { at: 0.16, freq: 1046.5, dur: 0.32, wave: 'sine', gain: 0.32, attack: 0.03 },
  ],
  // Two notes falling, the second minor (E5 to C#5 to A4): things got colder between you.
  distant: [
    { at: 0, freq: 659.25, dur: 0.18, wave: 'triangle', gain: 0.32 },
    { at: 0.13, freq: 554.4, dur: 0.18, wave: 'triangle', gain: 0.3 },
    { at: 0.26, freq: 440, dur: 0.22, wave: 'triangle', gain: 0.28 },
  ],
  // A short swish going down: a message was deleted.
  delete: [{ at: 0, freq: 2400, to: 500, dur: 0.16, wave: 'sine', gain: 1.3, noise: 'bandpass', q: 1.4, attack: 0.02 }],
  // A paper flick: another version of the reply is on screen.
  version: [
    { at: 0, freq: 3200, dur: 0.05, wave: 'sine', gain: 0.4, noise: 'highpass', q: 0.8, attack: 0.004 },
    { at: 0.015, freq: 1567.98, dur: 0.06, wave: 'sine', gain: 0.18 },
  ],
  // A quick sparkle up high and a soft bell under it: a new character was created.
  created: [
    { at: 0, freq: 1318.5, dur: 0.08, wave: 'triangle', gain: 0.26 },
    { at: 0.05, freq: 1568, dur: 0.08, wave: 'triangle', gain: 0.26 },
    { at: 0.1, freq: 1975.5, dur: 0.08, wave: 'triangle', gain: 0.26 },
    { at: 0.15, freq: 2637, dur: 0.12, wave: 'triangle', gain: 0.22 },
    { at: 0.15, freq: 659.25, dur: 0.32, wave: 'sine', gain: 0.3, attack: 0.02 },
  ],
  // Thunder far away: low noise that swells and rolls off. Only when the scene turns stormy.
  thunder: [
    { at: 0, freq: 380, to: 140, dur: 1.4, wave: 'sine', gain: 2.6, noise: 'lowpass', q: 0.7, attack: 0.18 },
    { at: 0.35, freq: 260, to: 110, dur: 1.1, wave: 'sine', gain: 2, noise: 'lowpass', q: 0.7, attack: 0.25 },
  ],
};

/** Overall volume, low: the loudest note peaks at about 15% of full scale. */
const MASTER = 0.3;

let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let enabled = () => true;

// ---------------------------------------------------------------- recorded sounds (7.2.0)
// Thirteen short files made with ElevenLabs (SFX v3, on a paid plan, so they can ship with the app),
// cut and levelled by ferramentas/sons.py into public/sons/<id>.mp3. They play when they are loaded;
// until then, if a file fails, or with "Sons gravados" off, the synthesized sound above plays instead.

/** The recorded sounds, one file per sound. */
export const RECORDED_SOUNDS: SoundId[] = ['send', 'receive', 'phone', 'achievement', 'coin', 'error', 'initiative', 'closer', 'distant', 'delete', 'version', 'created', 'thunder'];
/** The files are levelled a bit above the synthesized notes; this brings them to the same place. */
export const RECORDED_GAIN = 0.8;

let recordedOn = () => true;
const recorded = new Map<SoundId, AudioBuffer | 'failed'>();
let preloading: Promise<void> | null = null;

export function soundFileUrl(id: SoundId): string {
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}sons/${id}.mp3`;
}

/** Who decides between the recorded and the synthesized sounds (the settings); set once by the app. */
export function setRecordedSwitch(isOn: () => boolean): void {
  recordedOn = isOn;
}

/**
 * Loads every recorded sound once (about 230 KB). Decoding goes through an offline context, so it
 * needs no tap from the person and never wakes the audio output; the buffers play in any context.
 */
export function preloadSounds(fetchImpl: typeof fetch = fetch): Promise<void> {
  if (preloading) return preloading;
  if (typeof OfflineAudioContext === 'undefined') return Promise.resolve();
  const decoder = new OfflineAudioContext(1, 1, 44100);
  preloading = Promise.all(
    RECORDED_SOUNDS.map(async (id) => {
      try {
        const res = await fetchImpl(soundFileUrl(id));
        if (!res.ok) throw new Error(String(res.status));
        recorded.set(id, await decoder.decodeAudioData(await res.arrayBuffer()));
      } catch {
        recorded.set(id, 'failed');
      }
    }),
  ).then(() => undefined);
  return preloading;
}

/** The recorded sound ready to play, or null (not loaded yet, failed, or switched off). */
export function recordedBuffer(id: SoundId): AudioBuffer | null {
  if (!recordedOn()) return null;
  const b = recorded.get(id);
  return b && b !== 'failed' ? b : null;
}

/** Two seconds of white noise, made once and reused by every noise note. */
function noise(ac: BaseAudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) return noiseBuffer;
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 2), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buf;
  return buf;
}

/** Who decides whether sounds play (the settings); set once by the app. */
export function setSoundSwitch(isOn: () => boolean): void {
  enabled = isOn;
}

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  // Browsers start audio suspended until a tap; resuming here works once the person has touched the page.
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

/**
 * Schedules the notes of a sound on any audio context, starting at `now` (seconds on its clock).
 * The app plays through the live context; the checks render through an offline one.
 */
export function scheduleSound(ac: BaseAudioContext, id: SoundId, now: number, destination: AudioNode = ac.destination): void {
  for (const n of SOUNDS[id]) {
      const start = now + n.at;
      const end = start + n.dur;
      const amp = ac.createGain();
      // Fast attack and a smooth fade, so no note clicks.
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(n.gain * MASTER, start + (n.attack ?? 0.012));
      amp.gain.exponentialRampToValueAtTime(0.0001, end);
      amp.connect(destination);
      if (n.noise) {
        const src = ac.createBufferSource();
        src.buffer = noise(ac);
        const filter = ac.createBiquadFilter();
        filter.type = n.noise;
        filter.Q.value = n.q ?? 1;
        filter.frequency.setValueAtTime(n.freq, start);
        if (n.to) filter.frequency.exponentialRampToValueAtTime(n.to, end);
        src.connect(filter).connect(amp);
        // A random spot in the buffer, so two thunders never sound exactly alike.
        src.start(start, Math.random() * Math.max(0, 2 - n.dur - 0.05));
        src.stop(end + 0.02);
      } else {
        const osc = ac.createOscillator();
        osc.type = n.wave;
        osc.frequency.setValueAtTime(n.freq, start);
        if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, end);
        osc.connect(amp);
        osc.start(start);
        osc.stop(end + 0.02);
      }
  }
}

/** Plays a sound; `delay` (seconds) lets a second sound follow another without stepping on it. */
export function playSound(id: SoundId, delay = 0): void {
  if (!enabled() || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
  const ac = context();
  if (!ac) return;
  try {
    if (recordedOn()) void preloadSounds();
    const buffer = recordedBuffer(id);
    if (buffer) {
      const src = ac.createBufferSource();
      const amp = ac.createGain();
      src.buffer = buffer;
      amp.gain.value = RECORDED_GAIN;
      src.connect(amp).connect(ac.destination);
      src.start(ac.currentTime + 0.01 + delay);
      return;
    }
    scheduleSound(ac, id, ac.currentTime + 0.01 + delay);
  } catch {
    // No sound is better than a broken screen.
  }
}

/**
 * The reply came in as a phone message ([CELULAR]...)? Then it buzzes instead of chiming. Since 6.8.0,
 * a message she wrote on her own knocks first (unless it is a phone message, which still buzzes).
 */
export function soundForReply(text: string, initiative = false): SoundId {
  if (/\[CELULAR\]/i.test(text)) return 'phone';
  return initiative ? 'initiative' : 'receive';
}

/**
 * 6.8.0: the sound that follows the reply, if the story moved: closer or more distant, or thunder when
 * the scene just turned stormy. The thunder does not depend on the drawn weather effects (off by
 * default): it follows the story, and the sound switch is what turns it off.
 */
export function storySound(step: -1 | 0 | 1, effectBefore: string, effectAfter: string): SoundId | null {
  if (step > 0) return 'closer';
  if (step < 0) return 'distant';
  if (effectAfter === 'tempestade' && effectBefore !== 'tempestade') return 'thunder';
  return null;
}
