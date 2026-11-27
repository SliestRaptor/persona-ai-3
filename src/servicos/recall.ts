// Recall by subject (3.0.0): finds, in the long memory, what has to do with what was just said,
// so a chapter from 8000 messages ago can come back when the person mentions it. Runs on the
// device with no AI call: BM25 over the words of each chapter (title, summary and facts).
//
// The words are normalized (no accents, lower case), common Portuguese words are dropped and
// each word is cut to a short stem, so "beijou", "beijo" and "beijos" meet.

const STOPWORDS = new Set(
  (
    'a o e é de da do das dos em no na nos nas um uma uns umas para pra pro por com sem que se ' +
    'mas ou como mais menos muito muita muitos muitas pouco ja já nao não sim eu tu ele ela eles elas ' +
    'voce você voces vocês nos nós me te lhe lhes meu minha meus minhas seu sua seus suas teu tua ' +
    'isso isto esse essa esses essas este esta aquele aquela aquilo ai aí ali la lá aqui entao então ' +
    'quando onde porque pq tambem também so só ate até foi era ser estar esta está estou estava ' +
    'tem ter tinha vai vou ia fazer faz fez dele dela deles delas num numa pelo pela pelos pelas ' +
    'ao aos as os ne né tipo coisa coisas tudo nada algo alguem alguém agora depois antes ainda ' +
    'bem mal oi ola olá ok kkk haha hm hmm ah oh uh sei acho quer queria pode posso olha'
  )
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/\s+/),
);

/** Lower case, no accents, only letters and digits. */
export function normalizeText(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The words that carry meaning, each cut to a short stem. */
export function terms(t: string): string[] {
  const out: string[] = [];
  for (const w of normalizeText(t).split(' ')) {
    if (w.length < 3 || STOPWORDS.has(w)) continue;
    const singular = w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w;
    out.push(singular.slice(0, 6));
  }
  return out;
}

export interface Searchable {
  /** Everything the document says, in one string. */
  text: string;
  /** Stable id of this text: its words are cut once and reused (a long story is re-ranked every turn). */
  key?: string;
}

const termCache = new Map<string, string[]>();
const MAX_CACHED = 5000;

function termsOf(d: Searchable): string[] {
  if (!d.key) return terms(d.text);
  const hit = termCache.get(d.key);
  if (hit) return hit;
  if (termCache.size >= MAX_CACHED) termCache.clear();
  const t = terms(d.text);
  termCache.set(d.key, t);
  return t;
}

export interface Scored<T> {
  item: T;
  score: number;
  /** How many different query words the document has. */
  matched: number;
}

const K1 = 1.2;
const B = 0.75;

/**
 * Ranks `docs` against `query` with BM25. Only documents with at least one query word come
 * back, best first.
 */
export function rank<T extends Searchable>(docs: T[], query: string): Scored<T>[] {
  const q = [...new Set(terms(query))];
  if (!q.length || !docs.length) return [];
  const docTerms = docs.map(termsOf);
  const avg = docTerms.reduce((s, t) => s + t.length, 0) / docTerms.length || 1;
  const df = new Map<string, number>();
  for (const t of docTerms) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
  const n = docs.length;

  const out: Scored<T>[] = [];
  docTerms.forEach((t, i) => {
    const tf = new Map<string, number>();
    for (const w of t) tf.set(w, (tf.get(w) ?? 0) + 1);
    let score = 0;
    let matched = 0;
    for (const w of q) {
      const f = tf.get(w);
      if (!f) continue;
      matched++;
      const idf = Math.log(1 + (n - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
      score += (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * t.length) / avg));
    }
    if (matched) out.push({ item: docs[i]!, score, matched });
  });
  return out.sort((a, b) => b.score - a.score);
}

/**
 * The best matches that are worth sending: a minimum score, and two different words in common
 * unless the one word is rare (a name, a place). Weak matches would only add noise to the prompt.
 */
export function pickRelevant<T extends Searchable>(docs: T[], query: string, max: number, minScore = 1.2): Scored<T>[] {
  const ranked = rank(docs, query);
  const top = ranked[0]?.score ?? 0;
  return ranked.filter((r) => r.score >= minScore && (r.matched >= 2 || r.score >= minScore * 1.8) && r.score >= top * 0.35).slice(0, max);
}

/** A short excerpt of `text` around the first query word it has (or its start). */
export function excerpt(text: string, query: string, max = 240): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const q = new Set(terms(query));
  const words = flat.split(' ');
  let at = 0;
  for (let i = 0; i < words.length; i++) {
    const t = terms(words[i]!);
    if (t.length && q.has(t[0]!)) {
      at = i;
      break;
    }
  }
  let start = Math.max(0, at - 12);
  let out = words.slice(start).join(' ');
  while (out.length > max && start < at) out = words.slice(++start).join(' ');
  out = out.length > max ? `${out.slice(0, max - 3).replace(/\s+\S*$/, '')}...` : out;
  return start > 0 ? `...${out}` : out;
}
