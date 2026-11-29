// How a reply is read out loud (7.1.0): not one block of text, but a line of steps. Each run of speech
// is said on its own; an *action* or a (thought) between two runs becomes a short pause, the size of
// the action; and, with ElevenLabs, an action the AI marked with [sfx: ...] plays that sound in the
// pause ("*abro a mochila [sfx: backpack zipper opening]*").
import { dividirEmPartes } from '../blocos';
import { segmentos } from '../formato';

export type VoiceStep = { kind: 'speech'; text: string } | { kind: 'pause'; seconds: number } | { kind: 'sfx'; prompt: string };

/** The sound-effect mark the AI writes inside an action: [sfx: a short English description]. */
export const SFX_TAG = /\[sfx:\s*([^\]\n]{2,80})\]/gi;
/** The ElevenLabs delivery tags ([whispers], [clears throat]): lowercase, one to three words. */
const DELIVERY_TAG = /\[[a-z][a-z'-]*(?: [a-z][a-z'-]*){0,2}\]/g;

export interface TimelineOptions {
  /** Keep the delivery tags in the speech (only ElevenLabs reads them). */
  keepTags: boolean;
  /** Turn the [sfx: ...] marks into sound steps (only ElevenLabs makes them). */
  sfx: boolean;
}

/** A pause the size of what happens between the lines: a short gesture is quick, a long one less so. */
export function pauseFor(kind: 'acao' | 'pensamento' | 'paragrafo', text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (kind === 'paragrafo') return 0.4;
  if (kind === 'pensamento') return Math.min(0.9, Math.max(0.4, 0.35 + 0.03 * words));
  return Math.min(1.2, Math.max(0.5, 0.4 + 0.06 * words));
}

/** Speech ready for a voice: no sfx marks, delivery tags only when kept, no stray brackets. */
function cleanSpeech(text: string, keepTags: boolean): string {
  const withoutSfx = text.replace(SFX_TAG, ' ');
  const tags: string[] = [];
  const marked = keepTags
    ? withoutSfx.replace(DELIVERY_TAG, (m) => `\u0000${tags.push(m) - 1}\u0000`)
    : withoutSfx.replace(DELIVERY_TAG, ' ');
  return marked
    .replace(/[*{}()[\]]/g, ' ')
    .replace(/\u0000(\d+)\u0000/g, (_, i: string) => tags[Number(i)] ?? '')
    .replace(/\s+/g, ' ')
    .replace(/ +([.,!?…])/g, '$1')
    .trim();
}

/** The steps of a reply, in order. Phone messages are not read (they are texts, not speech). */
export function voiceTimeline(displayText: string, opts: TimelineOptions): VoiceStep[] {
  const steps: VoiceStep[] = [];
  const last = () => steps.at(-1);

  const pause = (seconds: number) => {
    const l = last();
    // Only between things that are heard; two pauses in a row become the longer one.
    if (!l) return;
    if (l.kind === 'pause') l.seconds = Math.max(l.seconds, seconds);
    else steps.push({ kind: 'pause', seconds });
  };
  const sounds = (text: string) => {
    if (!opts.sfx) return;
    for (const m of text.matchAll(SFX_TAG)) {
      const prompt = m[1]!.trim();
      if (prompt) steps.push({ kind: 'sfx', prompt });
    }
  };

  for (const part of dividirEmPartes(displayText)) {
    if (part.tipo !== 'fala') continue;
    pause(pauseFor('paragrafo', ''));
    for (const s of segmentos(part.texto)) {
      if (s.tipo === 'fala') {
        sounds(s.texto);
        const text = cleanSpeech(s.texto, opts.keepTags);
        if (!text || !/[\p{L}\p{N}]/u.test(text.replace(DELIVERY_TAG, ''))) continue;
        const l = last();
        if (l?.kind === 'speech') l.text = `${l.text} ${text}`;
        else steps.push({ kind: 'speech', text });
      } else if (s.tipo === 'acao' || s.tipo === 'pensamento') {
        const visible = s.texto.replace(SFX_TAG, ' ').replace(/[()]/g, ' ');
        // With a sound in it, the sound fills the gap: only a short breath before it.
        const hasSound = opts.sfx && new RegExp(SFX_TAG.source, 'i').test(s.texto);
        pause(hasSound ? 0.2 : pauseFor(s.tipo, visible));
        sounds(s.texto);
        // A sound is followed by a breath before the next line.
        if (last()?.kind === 'sfx') steps.push({ kind: 'pause', seconds: 0.25 });
      }
      // {notes} are outside the story: never read, no pause.
    }
  }
  while (last()?.kind === 'pause') steps.pop();
  // A pause at the very start (before anything is heard) is dropped too.
  while (steps[0]?.kind === 'pause') steps.shift();
  return steps;
}

/** Just the words, as one line (what the single-shot voices and the tests read). */
export function speechOf(steps: VoiceStep[]): string {
  return steps
    .filter((s): s is Extract<VoiceStep, { kind: 'speech' }> => s.kind === 'speech')
    .map((s) => s.text)
    .join(' ');
}
