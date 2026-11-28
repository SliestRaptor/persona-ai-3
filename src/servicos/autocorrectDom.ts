// Wires the autocorrect (servicos/autocorrect.ts) into a whole screen with one listener (6.5.0):
// `use:autocorrect={() => config.autocorrect}` on the screen's root. Every plain text field and text
// area inside it is corrected while typing. Left alone: password, number, search and the like, and any
// field inside [data-sem-corretor] (names). Inside [data-sem-maiuscula] (the "Papel", written in
// lowercase on purpose) words are fixed but never capitalized.
import { finishText, fixSpaceBeforePunctuation, fixWordBefore, isBoundary, type Fix } from './autocorrect';

type Field = HTMLTextAreaElement | HTMLInputElement;

const ignoredOf = new WeakMap<Field, Set<string>>();
const lastFixOf = new WeakMap<Field, { fix: Fix; caret: number }>();
let applying = false;

function fieldOf(target: EventTarget | null): Field | null {
  if (target instanceof HTMLTextAreaElement) return target.closest('[data-sem-corretor]') ? null : target;
  if (target instanceof HTMLInputElement && (target.type === 'text' || target.type === '')) {
    return target.closest('[data-sem-corretor]') ? null : target;
  }
  return null;
}

function ignored(el: Field): Set<string> {
  let s = ignoredOf.get(el);
  if (!s) ignoredOf.set(el, (s = new Set()));
  return s;
}

/** Writes the new text and caret, and tells Svelte's bind:value (it listens to "input"). */
function apply(el: Field, text: string, caret: number) {
  el.value = text;
  el.setSelectionRange(caret, caret);
  applying = true;
  try {
    el.dispatchEvent(new Event('input', { bubbles: true }));
  } finally {
    applying = false;
  }
}

/** Corrects the last word of a field (on Enter to send, on leaving the field). */
export function finishField(el: Field): void {
  const capitalize = !el.closest('[data-sem-maiuscula]');
  const next = finishText(el.value, ignored(el), capitalize);
  if (next !== el.value) {
    const fromEnd = el.value.length - (el.selectionEnd ?? el.value.length);
    apply(el, next, Math.max(0, next.length - fromEnd));
  }
}

export function autocorrect(root: HTMLElement, enabled: () => boolean) {
  function onInput(e: Event) {
    if (applying || !enabled()) return;
    const el = fieldOf(e.target);
    if (!el) return;
    const ev = e as InputEvent;
    lastFixOf.delete(el);
    if (ev.isComposing) return;
    const typed = ev.inputType === 'insertLineBreak' || ev.inputType === 'insertParagraph' ? '\n' : ev.inputType === 'insertText' ? (ev.data ?? '') : '';
    const last = typed.slice(-1);
    if (!last || !isBoundary(last)) return;
    const caret = el.selectionStart ?? el.value.length;
    if (caret !== el.selectionEnd) return;
    let text = el.value;
    let at = caret;
    let fix: Fix | null = null;
    const word = fixWordBefore(text, at, 1, ignored(el), !el.closest('[data-sem-maiuscula]'));
    if (word) {
      ({ text, caret: at, fix } = word);
    }
    const punct = fixSpaceBeforePunctuation(text, at);
    if (punct) ({ text, caret: at } = punct);
    if (text === el.value) return;
    apply(el, text, at);
    if (fix && !punct) lastFixOf.set(el, { fix, caret: at });
  }

  function onKeydown(e: KeyboardEvent) {
    if (!enabled()) return;
    const el = fieldOf(e.target);
    if (!el) return;
    // Backspace right after a fix brings back what was typed, and that word is left alone afterwards.
    const last = lastFixOf.get(el);
    if (e.key === 'Backspace' && last && !e.ctrlKey && !e.altKey && !e.metaKey && el.selectionStart === last.caret && el.selectionEnd === last.caret) {
      e.preventDefault();
      const { fix } = last;
      const text = el.value.slice(0, fix.start) + fix.original + el.value.slice(fix.end);
      ignored(el).add(fix.original.toLowerCase());
      lastFixOf.delete(el);
      apply(el, text, last.caret - (fix.replacement.length - fix.original.length));
      return;
    }
    if (e.key !== 'Shift') lastFixOf.delete(el);
    // Enter that sends the message: the last word is fixed before the screen reads the text.
    if (e.key === 'Enter' && !e.shiftKey && el.dataset.corretorEnviar !== undefined) finishField(el);
  }

  function onFocusOut(e: FocusEvent) {
    if (!enabled()) return;
    const el = fieldOf(e.target);
    if (el) finishField(el);
  }

  root.addEventListener('input', onInput);
  // capture: runs before the field's own Enter handler, which sends the message
  root.addEventListener('keydown', onKeydown, true);
  root.addEventListener('focusout', onFocusOut);
  return {
    destroy() {
      root.removeEventListener('input', onInput);
      root.removeEventListener('keydown', onKeydown, true);
      root.removeEventListener('focusout', onFocusOut);
    },
  };
}
