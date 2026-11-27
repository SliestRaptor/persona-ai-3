// Sound effects (4.4.0), synthesized on the spot with Web Audio: no audio files to load, nothing
// to license, and each sound is a few notes long. Quiet on purpose (a chat app is read at night,
// often with other people around), and switched off in the settings with `config.sons`.

export type SoundId = 'send' | 'receive' | 'phone' | 'achievement' | 'coin' | 'error';

interface Note {
  /** Start, in seconds after the sound begins. */
  at: number;
  freq: number;
  /** Frequency at the end (a slide), when different from `freq`. */
  to?: number;
  dur: number;
  wave: OscillatorType;
  gain: number;
}

/** The notes of each sound. Kept short: the longest is the achievement, under half a second. */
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
};

/** Overall volume, low: the loudest note peaks at about 15% of full scale. */
const MASTER = 0.3;

let ctx: AudioContext | null = null;
let enabled = () => true;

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

export function playSound(id: SoundId): void {
  if (!enabled() || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
  const ac = context();
  if (!ac) return;
  try {
    const now = ac.currentTime + 0.01;
    for (const n of SOUNDS[id]) {
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      osc.type = n.wave;
      osc.frequency.setValueAtTime(n.freq, now + n.at);
      if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, now + n.at + n.dur);
      // Fast attack and a smooth fade, so no note clicks.
      amp.gain.setValueAtTime(0.0001, now + n.at);
      amp.gain.exponentialRampToValueAtTime(n.gain * MASTER, now + n.at + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + n.at + n.dur);
      osc.connect(amp).connect(ac.destination);
      osc.start(now + n.at);
      osc.stop(now + n.at + n.dur + 0.02);
    }
  } catch {
    // No sound is better than a broken screen.
  }
}

/** The reply came in as a phone message ([CELULAR]...)? Then it buzzes instead of chiming. */
export function soundForReply(text: string): SoundId {
  return /\[CELULAR\]/i.test(text) ? 'phone' : 'receive';
}
