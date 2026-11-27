// 4.8.0: dashes (— and –) are forbidden in what the characters say (his rule). The prompt asks for
// "..." for a pause; this cleans what still comes with a dash, in the reply, in the history the AI
// reads back and in the character lines of the sheet, so no dash ever reaches the screen.

/**
 * Line-opening dashes go away (the line is speech without a mark); a dash in the middle of a
 * sentence becomes "...". A number range ("10–20") becomes a plain hyphen.
 */
export function withoutDashes(text: string): string {
  if (!/[—–]/.test(text)) return text;
  return (
    text
      .replace(/(\d)[ \t]*[—–][ \t]*(\d)/g, '$1-$2')
      // "— Então é você." and "*— Oi*": the opening dash of a line of speech.
      .replace(/^([ \t]*(?:[*(][ \t]*)?)[—–]+[ \t]*/gm, '$1')
      // "Espera —" at the end, or right before punctuation or the end of an action: just the pause.
      .replace(/[ \t]*[—–]+[ \t]*(?=[.,;:!?)*\n]|$)/gm, '...')
      // "Eu — eu não sei": a pause in the middle.
      .replace(/[ \t]*[—–]+[ \t]*/g, '... ')
      .replace(/\.{4,}/g, '...')
      .replace(/ {2,}/g, ' ')
  );
}
