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
    termos: ['estupr*', 'zoofil*', 'necrofil*', 'bestialidade', 'porno*', 'pornograf*', 'sexo explicito', 'sexo anal', 'sexo oral'],
  },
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

/** Categorias bloqueadas que aparecem no texto (cada uma uma vez). */
export function categoriasEm(texto: string): CategoriaBloqueada[] {
  if (!texto.trim()) return [];
  const n = normalizarParaModeracao(texto);
  const versoes = [n.separado, n.junto];
  const achadas = new Set<CategoriaBloqueada>();
  for (const regra of REGRAS) {
    if (achadas.has(regra.categoria)) continue;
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
export function moderarCampos(campos: { campo: string; texto: string }[]): Achado[] {
  const achados: Achado[] = [];
  for (const { campo, texto } of campos) {
    for (const categoria of categoriasEm(texto)) achados.push({ campo, categoria });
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
