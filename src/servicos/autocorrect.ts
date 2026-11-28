// The autocorrect that works while typing (6.5.0), like a phone's: no AI, no cost, on the device.
// When a word ends (space, punctuation, line break), it is checked against a list of common slips
// in Brazilian Portuguese (chat shorthand and missing accents) and the first word of a sentence gets
// a capital letter. Only unambiguous fixes are in the list: "esta"/"está", "e"/"é", "pq" ("porque" or
// "por que") and "obg" ("obrigado" or "obrigada") stay as typed, because a wrong fix is worse than none.
// Backspace right after a fix brings back what was typed, and that word is left alone afterwards.

/** Wrong (lowercase) -> right. */
export const CORRECTIONS: Record<string, string> = {
  // chat shorthand
  vc: 'você',
  vcs: 'vocês',
  voce: 'você',
  voces: 'vocês',
  tb: 'também',
  tbm: 'também',
  tmb: 'também',
  tambem: 'também',
  nao: 'não',
  naum: 'não',
  q: 'que',
  oq: 'o que',
  qnd: 'quando',
  qdo: 'quando',
  qm: 'quem',
  msm: 'mesmo',
  mto: 'muito',
  mt: 'muito',
  mta: 'muita',
  mtos: 'muitos',
  mtas: 'muitas',
  td: 'tudo',
  tds: 'todos',
  hj: 'hoje',
  agr: 'agora',
  dps: 'depois',
  cmg: 'comigo',
  ctg: 'contigo',
  blz: 'beleza',
  vlw: 'valeu',
  pf: 'por favor',
  pfv: 'por favor',
  pfvr: 'por favor',
  ngm: 'ninguém',
  nd: 'nada',
  kd: 'cadê',
  sla: 'sei lá',
  bjs: 'beijos',
  bj: 'beijo',
  aki: 'aqui',
  axo: 'acho',
  // missing accents (words that do not exist without the accent)
  entao: 'então',
  ja: 'já',
  so: 'só',
  la: 'lá',
  ate: 'até',
  porem: 'porém',
  alguem: 'alguém',
  ninguem: 'ninguém',
  estao: 'estão',
  sao: 'são',
  tao: 'tão',
  mae: 'mãe',
  maes: 'mães',
  mao: 'mão',
  maos: 'mãos',
  irmao: 'irmão',
  irma: 'irmã',
  coracao: 'coração',
  sera: 'será',
  ola: 'olá',
  ta: 'tá',
  to: 'tô',
  agua: 'água',
  musica: 'música',
  rapido: 'rápido',
  facil: 'fácil',
  dificil: 'difícil',
  possivel: 'possível',
  impossivel: 'impossível',
  historia: 'história',
  ultimo: 'último',
  ultima: 'última',
  proximo: 'próximo',
  proxima: 'próxima',
  numero: 'número',
  pe: 'pé',
  cafe: 'café',
  tres: 'três',
  mes: 'mês',
  atras: 'atrás',
  ingles: 'inglês',
  portugues: 'português',
  familia: 'família',
  amanha: 'amanhã',
  aviao: 'avião',
  cao: 'cão',
  pao: 'pão',
  chao: 'chão',
  vo: 'vou',
  sabado: 'sábado',
  ferias: 'férias',
  saude: 'saúde',
  pessimo: 'péssimo',
  otimo: 'ótimo',
  obvio: 'óbvio',
  serio: 'sério',
  ninguen: 'ninguém',
  tambén: 'também',
};

const WORD_END = /[\p{L}\p{M}]+$/u;
const LAUGH = /^(?:k{2,}|(?:ha){2,}h?|(?:he){2,}h?|(?:hi){2,}h?|rs+|ksks\w*)$/i;
const BOUNDARY = /[\s.,;:!?…)\]}*"'”’-]/u;

function withCaseOf(original: string, fix: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return fix.toUpperCase();
  if (original[0] === original[0]?.toUpperCase() && original[0] !== original[0]?.toLowerCase()) return fix[0].toUpperCase() + fix.slice(1);
  return fix;
}

/** True when the word starting at `start` begins a sentence (start of text, after . ! ? … or a line break). */
function startsSentence(text: string, start: number): boolean {
  const before = text.slice(0, start);
  // right after a marker (*action*, (thought), {note}) or inside a name like {user}: leave the case alone
  if (/[*({[_]$/.test(before)) return false;
  const trimmed = before.replace(/[ \t]+$/, '');
  if (!trimmed) return true;
  if (/\n$/.test(trimmed) || /\n[ \t]*$/.test(before)) return true;
  return /[.!?…]["”’)]?$/.test(trimmed) && trimmed !== before;
}

export interface Fix {
  start: number;
  end: number;
  original: string;
  replacement: string;
}

/**
 * Checks the word that ends right before `caret - boundaryLength` (the boundary is what was just
 * typed). Returns the corrected text and caret, or null when nothing changes.
 */
export function fixWordBefore(
  text: string,
  caret: number,
  boundaryLength: number,
  ignored: Set<string> = new Set(),
  /** false for fields written in lowercase on purpose (the character's "Papel"). */
  capitalize = true,
): { text: string; caret: number; fix: Fix } | null {
  const end = caret - boundaryLength;
  if (end <= 0) return null;
  const m = WORD_END.exec(text.slice(0, end));
  if (!m) return null;
  const start = end - m[0].length;
  // part of a longer token (a link, a number, a name with digits, {user}) or of a hyphenated word
  // ("vê-la" must not become "vê-lá"): leave it
  if (start > 0 && /[\p{N}_@/{\-'’]/u.test(text[start - 1])) return null;
  const original = m[0];
  const lower = original.toLowerCase();
  if (ignored.has(lower)) return null;
  let replacement = original;
  const fix = CORRECTIONS[lower];
  if (fix) replacement = withCaseOf(original, fix);
  if (capitalize && startsSentence(text, start) && !LAUGH.test(replacement) && replacement[0] === replacement[0].toLowerCase()) {
    replacement = replacement[0].toUpperCase() + replacement.slice(1);
  }
  if (replacement === original) return null;
  const out = text.slice(0, start) + replacement + text.slice(end);
  return { text: out, caret: caret + (replacement.length - original.length), fix: { start, end: start + replacement.length, original, replacement } };
}

/** "oi ," -> "oi,": no space before , ; : ! ? when a word comes before it. */
export function fixSpaceBeforePunctuation(text: string, caret: number): { text: string; caret: number } | null {
  const ch = text[caret - 1];
  if (!ch || !/[,;:!?]/.test(ch)) return null;
  if (text[caret - 2] !== ' ' || !/[\p{L}\p{N}]/u.test(text[caret - 3] ?? '')) return null;
  return { text: text.slice(0, caret - 2) + ch + text.slice(caret), caret: caret - 1 };
}

/** Is this character the end of a word (so the word before it gets checked)? */
export function isBoundary(ch: string): boolean {
  return BOUNDARY.test(ch);
}

/** Corrects the last word of a text that is about to be sent or left (no boundary typed after it). */
export function finishText(text: string, ignored: Set<string> = new Set(), capitalize = true): string {
  const trailing = /[\s.,;:!?…)\]}*"'”’-]*$/u.exec(text)?.[0] ?? '';
  const r = fixWordBefore(text, text.length, trailing.length, ignored, capitalize);
  return r ? r.text : text;
}
