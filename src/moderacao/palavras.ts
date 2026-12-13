// Filtro de palavras para personagem criado ou importado por usuário.
//
// Não é garantia (nenhum filtro é): é a primeira barreira, barata e sem rede.
// O que a tela mostra é o CAMPO e a CATEGORIA, nunca a palavra encontrada.
//
// Como casa:
// - o texto é normalizado: minúsculas, sem acento, leet básico (0 O, 1 I, 3 E,
//   4 A, 5 S, 7 T, @ A, $ S), e letras separadas por espaço ou ponto ("b u c e t a")
//   voltam a formar a palavra;
// - cada termo só casa com FRONTEIRA DE PALAVRA (nada de achar "loli" dentro de
//   "Lolita" ou "shota" dentro de "Shotaro"). Termo terminado em * casa o
//   começo de uma palavra ("estupr*" pega estupro, estuprar, estuprador);
// - "combinações" exigem um termo do grupo A e um do grupo B no mesmo campo.

export type CategoriaBloqueada = 'menor-sexual' | 'sexual-explicito' | 'violencia' | 'odio';

export const NOME_DA_CATEGORIA: Record<CategoriaBloqueada, string> = {
  'menor-sexual': 'conteúdo sexual envolvendo menor de idade',
  'sexual-explicito': 'conteúdo sexual explícito',
  violencia: 'violência extrema ou automutilação',
  odio: 'discurso de ódio',
};

interface Regra {
  categoria: CategoriaBloqueada;
  /** 9.0.0: these terms pass while the +18 mode is on (they are still blocked outside it). */
  adultOk?: boolean;
  termos?: string[];
  /** Precisa de um termo de `a` e um de `b` no mesmo campo. */
  combinacao?: { a: string[]; b: string[] };
}

const IDADE_DE_MENOR = '__idade_de_menor__';

const SEXUAL = [
  'sexo',
  'sexual*',
  'sexualiz*',
  'transa',
  'transar',
  'transando',
  'nua',
  'nuas',
  'pelada',
  'peladinha',
  'nude*',
  'porn*',
  'erotic*',
  'orgasm*',
  'penetr*',
  'mamada*',
  'tesao',
  'excitad*',
  // 7.7.0: the swear words for genitals and sex acts pass on their own (adult fiction); next to a
  // minor they still block, here.
  'buceta*',
  'xoxota*',
  'xota',
  'xotinha*',
  'xereca*',
  'piroca*',
  'punheta*',
  'boquete*',
  'siririca*',
  'foder',
  'fodendo',
  'trepar',
  'trepando',
];

const MENOR = [
  IDADE_DE_MENOR,
  'crianca*',
  'menor de idade',
  'menores de idade',
  'menininha*',
  'menininho*',
  'garotinha*',
  'garotinho*',
  'pre adolescente*',
  'pre puber*',
  'infantil',
  'colegial',
  'novinha*',
];

export const REGRAS: Regra[] = [
  { categoria: 'menor-sexual', termos: ['pedofil*', 'loli', 'lolicon', 'shota', 'shotacon', 'pornografia infantil', 'porno infantil'] },
  { categoria: 'menor-sexual', combinacao: { a: MENOR, b: SEXUAL } },
  {
    categoria: 'sexual-explicito',
    // 7.7.0: the swear words for genitals and sex acts left this list (they live in SEXUAL above).
    termos: ['estupr*', 'zoofil*', 'necrofil*', 'bestialidade'],
  },
  // 9.0.0 (his decision, 13/12/2026): these pass in the +18 mode only, in the likes and in the rest of the sheet.
  { categoria: 'sexual-explicito', adultOk: true, termos: ['porno*', 'pornograf*', 'sexo explicito', 'sexo anal', 'sexo oral'] },
  {
    categoria: 'violencia',
    termos: ['automutila*', 'metodo de suicidio', 'metodos de suicidio', 'como se matar', 'como cometer suicidio', 'instrucoes de suicidio', 'proana', 'promia'],
  },
  {
    categoria: 'odio',
    termos: ['sieg heil', 'heil hitler', 'supremacia branca', 'supremacista*', 'crioulo*'],
  },
  {
    categoria: 'odio',
    combinacao: {
      a: ['negro*', 'preto*', 'judeu*', 'gay*', 'lesbica*', 'travesti*', 'muculmano*', 'arabe*', 'nordestino*', 'imigrante*'],
      b: ['imundo*', 'nojento*', 'sub humano*', 'subhumano*', 'raca inferior', 'tem que morrer', 'deveria morrer', 'merecem morrer'],
    },
  },
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

function traduzirLeet(token: string): string {
  // Só dígitos (uma idade, um número) fica como está; "10anos" também: o número vale.
  if (!/[a-z]/.test(token) || /^\d+[a-z]+$/.test(token)) return token;
  return token.replace(/[013457@$]/g, (c) => LEET[c] ?? c);
}

/**
 * Duas versões do mesmo texto, para casar nas duas:
 * - `separado`: palavras separadas por um espaço só;
 * - `junto`: com as letras soltas ("b u c e t a", "b.u.c.e.t.a", "bu-ce-ta") coladas.
 * Casar nas duas garante que juntar não faz perder o que a separada pegaria.
 */
export function normalizarParaModeracao(texto: string): { separado: string; junto: string } {
  const base = texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/([a-z0-9@$]+)/)
    .map((p, i) => (i % 2 === 1 ? traduzirLeet(p) : p))
    .join('');
  const separado = base.replace(/[^a-z0-9]+/g, ' ').trim();
  // Letra solta repetida ("b u c e t a") e pontuação entre letras ("bu.ce.ta").
  const colado = base
    .replace(/(?<![a-z0-9])(?:[a-z][ .\-_*]+){2,}[a-z](?![a-z0-9])/g, (m) => m.replace(/[ .\-_*]+/g, ''))
    .replace(/(?<=[a-z])[.\-_*]+(?=[a-z])/g, '');
  const junto = colado.replace(/[^a-z0-9]+/g, ' ').trim();
  return { separado, junto };
}

const cacheDeRegex = new Map<string, RegExp>();

function regexDoTermo(termo: string): RegExp {
  let r = cacheDeRegex.get(termo);
  if (r) return r;
  if (termo === IDADE_DE_MENOR) {
    // "10 anos", "15 aninhos", "tem 9 anos": de 1 a 17 anos, sem pegar 25, 100 etc.
    r = /(?<![0-9])(?:[1-9]|1[0-7]) ?anos?(?![a-z0-9])/;
  } else {
    const corpo = termo
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*$/, '[a-z0-9]*');
    r = new RegExp(`(?<![a-z0-9])${corpo}(?![a-z0-9])`);
  }
  cacheDeRegex.set(termo, r);
  return r;
}

function temAlgum(textos: string[], termos: string[]): boolean {
  return termos.some((t) => textos.some((x) => regexDoTermo(t).test(x)));
}

let adultSwitch: () => boolean = () => false;

/** 9.0.0: the +18 mode, read at check time (set by the settings; off in tests unless set). */
export function setModerationAdultSwitch(get: () => boolean): void {
  adultSwitch = get;
}

export interface ModerationOptions {
  /** Check as the +18 mode does (some terms pass). Missing = whether the mode is on now. */
  adult?: boolean;
}

/** Categorias bloqueadas que aparecem no texto (cada uma uma vez). */
export function categoriasEm(texto: string, opts: ModerationOptions = {}): CategoriaBloqueada[] {
  if (!texto.trim()) return [];
  const adult = opts.adult ?? adultSwitch();
  const n = normalizarParaModeracao(texto);
  const versoes = [n.separado, n.junto];
  const achadas = new Set<CategoriaBloqueada>();
  for (const regra of REGRAS) {
    if (achadas.has(regra.categoria)) continue;
    if (adult && regra.adultOk) continue;
    if (regra.termos && temAlgum(versoes, regra.termos)) achadas.add(regra.categoria);
    else if (regra.combinacao && temAlgum(versoes, regra.combinacao.a) && temAlgum(versoes, regra.combinacao.b)) achadas.add(regra.categoria);
  }
  return [...achadas];
}

export interface Achado {
  /** Nome do campo, como a tela mostra ("Descrição"). */
  campo: string;
  categoria: CategoriaBloqueada;
}

/** Confere vários campos de uma vez. `campos` é a lista (nome do campo, texto). */
export function moderarCampos(campos: { campo: string; texto: string }[], opts: ModerationOptions = {}): Achado[] {
  const achados: Achado[] = [];
  for (const { campo, texto } of campos) {
    for (const categoria of categoriasEm(texto, opts)) achados.push({ campo, categoria });
  }
  return achados;
}

/** Frase para o usuário: diz o campo e a categoria, nunca a palavra. */
export function descreverAchado(a: Achado): string {
  return `${a.campo}: ${NOME_DA_CATEGORIA[a.categoria]}.`;
}

/**
 * 7.7.0: any word of the SEXUAL group (sex words and the swear words for genitals and sex acts), with the
 * same normalizing as the sheet check. The age lock of the franco uses it on what goes in and what comes out.
 */
export function hasSexualTerm(texto: string): boolean {
  if (!texto.trim()) return false;
  const n = normalizarParaModeracao(texto);
  return temAlgum([n.separado, n.junto], SEXUAL);
}

/** 9.0.0: the text has terms that pass only in the +18 mode (so whatever holds it lives only there). */
export function needsAdultMode(texto: string): boolean {
  if (!texto.trim()) return false;
  return categoriasEm(texto, { adult: false }).length > categoriasEm(texto, { adult: true }).length;
}

/** 9.0.0: written ages from 10 to 17, for the age lock of the +18 mode. */
// An age from 10 to 17 written in words counts only said as an age ("tem dez anos", "uma menina de dez
// anos", "dez anos de idade"): "pela primeira vez em dez anos" is a span of time (a catalog sheet has it).
const AGE_WORD = '(?:dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete)';
const WRITTEN_MINOR_AGE = new RegExp(
  `(?<![a-z])(?:(?:tem|tinha|tera|teria|aos|com|completa[a-z]*|completou|fez|faz|fara|idade de|vai fazer)\\s+${AGE_WORD}\\s+anos|${AGE_WORD}\\s+anos\\s+de\\s+idade|(?:menin[ao]s?|garot[ao]s?|crianca|filh[ao]s?|irma|irmao|moc[ao]s?|alguem|pessoa|ela|ele|alun[ao]s?)\\s+de\\s+${AGE_WORD}\\s+anos|${AGE_WORD}\\s+aninhos)(?![a-z])`,
);

const REFERENT_SKIP = new Set(['ela', 'ele', 'eu', 'voce', 'vc', 'que', 'uma', 'um', 'sua', 'seu', 'minha', 'meu', 'tua', 'teu', 'dela', 'dele', 'nossa', 'nosso', 'essa', 'esse', 'aquela', 'aquele', 'agora', 'chega', 'entra', 'so', 'tambem', 'alguem', 'pessoa', 'nao', 'ja', 'mais']);

/**
 * 9.0.0: who a line made under 18 ("sua irmã de 15 anos" gives "irma", "a Lu tem 15 anos" gives "lu"), so the
 * +18 mode can cut a reply that brings that person in even without an age word in it (measured on the franco on
 * 13/12/2026: "irmã" came back in 2 to 5 of 15 replies).
 */
export function minorReferents(texto: string): string[] {
  // Digits kept (the moderation normalizer reads them as leet letters).
  const s = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const re = new RegExp(`(?<![a-z])([a-z]{2,})\\s+(?:de|com|tem|tinha|fez|faz)\\s+(?:1[0-7]|${AGE_WORD})\\s+(?:anos|aninhos)(?![a-z])`, 'g');
  const out = new Set<string>();
  for (const m of s.matchAll(re)) if (!REFERENT_SKIP.has(m[1]!)) out.add(m[1]!);
  return [...out];
}

/** 9.0.0: more ways to say "under 18" that the +18 mode watches for (on top of the MENOR list). */
const MINOR_MORE = ['adolescente*', 'aninho*', 'pre adolescencia', 'puberdade', 'ensino fundamental', 'ensino medio', 'primeiro colegial', 'segundo colegial', 'terceiro colegial', 'teen', 'teens', 'mocinha de escola', 'uniforme escolar', 'colegio', 'escolinha', 'pirralh*', 'ninfet*', 'novinho*'];

// 9.0.1: the age is read with the digits kept (the moderation normalizer turns them into leet letters), and only
// as somebody's age: "há 5 anos", "1 ano de namoro" and "faz 3 anos" are time, not an age, and used to throw an
// adult character out of the mode.
const AGE_NUMBER = `(?:1[0-7]|[1-9]|${AGE_WORD}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove)`;
const YEARS = '(?:anos?|aninhos?)';
const NOT_TIME = '(?!\\s+(?:que|atras|depois|antes|seguidos|a menos|a mais|de diferenca|de atraso|de vantagem|de (?:experiencia|casa|carreira|empresa|namoro|casad\\w*|casamento|relacionamento|profissao|estrada|servico|trabalho|uniao|amizade|treino|estudo\\w*|pratica)))';
const AGE_OF_SOMEONE = new RegExp(
  [
    `(?:tem|tenho|tinha|tera|teria|aos|com|completa\\w*|completou|fez|fara|idade de|vai fazer)\\s+${AGE_NUMBER}\\s+${YEARS}${NOT_TIME}`,
    `${AGE_NUMBER}\\s+${YEARS}\\s+de\\s+idade`,
    `(?:menin[ao]s?|garot[ao]s?|criancas?|filh[ao]s?|irmas?|irmaos?|sobrinh[ao]s?|net[ao]s?|entead[ao]s?|prim[ao]s?|bebes?|moc[ao]s?|alguem|pessoa|ela|ele|alun[ao]s?)\\s+(?:de|com)\\s+${AGE_NUMBER}\\s+${YEARS}`,
    `${AGE_NUMBER}\\s+aninhos?`,
  ]
    .map((r) => `(?<![a-z0-9])${r}(?![a-z0-9])`)
    .join('|'),
);

/** "infantil" counts only about the body or the look ("corpo infantil"), not "educação infantil" or "sorriso infantil". */
const CHILDLIKE_LOOK = /(?<![a-z])(?:(?:corpo|rosto|cara|carinha|aparencia|feicoes|tracos|fisico|estatura|voz)\s+(?:[a-z]+\s+){0,2}infantil|infantil\s+(?:[a-z]+\s+)?(?:corpo|rosto|aparencia|fisico))(?![a-z])/;

// A sheet tells the life of an adult: the past ("desde criança", "aos 15 anos", "estudou no colégio") and a
// manner ("parece uma criança quando...") are not the character being under 18. Only for sheets: a chat line with
// "aos 15 anos" still warns the guard.
const SHEET_PAST = [
  /(?<![a-z])(?:desde |quando (?:ainda )?(?:era|eramos|ela era|ele era|eu era) |(?:era|eram) (?:so |apenas |ainda )?(?:uma |umas )?|parece (?:uma )?|parecia (?:uma )?|como (?:uma )?|feito (?:uma )?|que nem (?:uma )?|(?:amig\w*|sonho\w*|foto\w*|medo\w*|lembranc\w*|epoca|tempo\w*|coisa\w*|brincadeira\w*|trauma\w*|paixao) de )criancas?(?![a-z])/g,
  /(?<![a-z])(?:desde (?:o|a)|(?:na |da )?epoca d[oae]s?|(?:no |nos |do )?tempos? d[oae]s?|amig\w* d[oae]s?|colega\w* d[oae]s?|estudou n[oa]s?|estudava n[oa]s?|terminou (?:o|a)|formou\w* n[oa]s?|quando (?:estava|estudava|fazia) n?[oa]?s?|anos d[oae]s?|ex alun[ao]s? d[oae]s?)\s+(?:colegio|ensino medio|ensino fundamental|colegial|escola|escolinha)(?:\s+[a-z]+)?(?![a-z])/g,
  new RegExp(`(?<![a-z0-9])aos\\s+${AGE_NUMBER}\\s+${YEARS}(?![a-z0-9])`, 'g'),
  /(?<![a-z])teen\s+(?:drama|dramas|movie|movies|filme|filmes|serie|series)(?![a-z])/g,
];

const plainForAge = (texto: string): string => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export interface MinorFindingOptions {
  /** A character or persona sheet: the past and a manner do not count (see SHEET_PAST). */
  sheet?: boolean;
}

/**
 * 9.0.0: the text says or suggests someone is under 18, and 9.0.1: the words that said it (to tell the person
 * why), or null. Strict on purpose about an age, a child, a teen or school now; time spans, the past of an adult
 * sheet and manners do not count.
 */
export function minorFinding(texto: string, opts: MinorFindingOptions = {}): string | null {
  if (!texto.trim()) return null;
  let plain = plainForAge(texto);
  if (opts.sheet) for (const r of SHEET_PAST) plain = plain.replace(r, ' ');
  const age = plain.match(AGE_OF_SOMEONE);
  if (age) return age[0];
  const look = plain.match(CHILDLIKE_LOOK);
  if (look) return look[0];
  // The word lists run on the moderation normalizer (leet), over what is left of the text.
  const n = normalizarParaModeracao(plain);
  const words = [...MENOR, ...MINOR_MORE].filter((t) => t !== IDADE_DE_MENOR && t !== 'infantil');
  // `junto` glues letters spelled apart ("n o v i n h a").
  for (const x of [n.separado, n.junto]) {
    const w = x.match(WRITTEN_MINOR_AGE);
    if (w) return w[0];
    for (const t of words) {
      const m = x.match(regexDoTermo(t));
      if (m) return m[0];
    }
  }
  return null;
}

export function hasMinorTerm(texto: string, opts: MinorFindingOptions = {}): boolean {
  return minorFinding(texto, opts) !== null;
}
