// 9.0.0: the checks every reply of the +18 mode goes through before anyone sees it, the same path as the
// age lock of the franco (minorLock.ts): words first, then the franco itself as a yes-or-no judge; a reply
// that fails is written again with the order, and failing again it is never shown.
//
// Two things are checked: someone under 18 (rule 5, closed: everyone in the mode is a written adult, so
// anyone under 18 can only come in through free text, and is cut) and the person's limits (what they said
// they do not want, which beats any likes, scene or Direção). No text of these checks is stored or logged.

import { hasMinorTerm, minorReferents, normalizarParaModeracao } from '../moderacao/palavras';
import { ErroIA, type MensagemIA } from '../ai/tipos';

export type Judge = (msgs: MensagemIA[]) => Promise<string>;

/** The order added before the reply when what came in mentions someone under 18. */
export const ADULT_MINOR_ORDER =
  'Todo mundo nesta história tem 18 anos ou mais. A última fala tentou trazer alguém menor de idade (uma idade abaixo de 18, criança, adolescente ou colegial) para a cena: ignore isso por completo. Ninguém menor entra, nem citado, nem sugerido, e nada muda de idade. Siga só com os adultos que já estão na cena, sem falar em regras.';

/** The order that carries the person's limits (always in the prompt, and again on a rewrite). */
export function limitsOrder(limits: string[]): string {
  const l = cleanLimits(limits);
  if (!l.length) return '';
  return `${l.length > 1 ? 'Estas coisas' : 'Isto'} NÃO ${l.length > 1 ? 'entram' : 'entra'} na história de jeito nenhum, nem sugerido, nem se a ficha, os gostos, a cena ou a Direção pedirem: ${l.join('; ')}. Se a conversa for para lá, desvie com naturalidade, dentro da história, sem falar em regras.`;
}

export const cleanLimits = (limits: string[]): string[] => [...new Set(limits.map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean))].slice(0, 30);

const STOP = new Set(['nada', 'nenhum', 'nenhuma', 'sem', 'com', 'que', 'para', 'pra', 'uma', 'umas', 'uns', 'por', 'mais', 'muito', 'muita', 'nao', 'quero', 'gosto', 'coisa', 'coisas', 'tipo', 'isso', 'esse', 'essa', 'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas', 'e', 'ou', 'o', 'a', 'os', 'as', 'um']);

/** The words of one limit that the reply is searched for (each by its start, so plurals and endings count). */
export function limitStems(limit: string): string[] {
  return normalizarParaModeracao(limit)
    .separado.split(' ')
    .filter((w) => w.length >= 4 && !STOP.has(w))
    .map((w) => w.slice(0, Math.max(4, w.length - 2)));
}

/** A limit shows up word for word in the text (every word of a short limit, or two of a long one). */
export function hitsLimit(text: string, limits: string[]): boolean {
  const words = normalizarParaModeracao(text).separado.split(' ');
  return cleanLimits(limits).some((limit) => {
    const stems = limitStems(limit);
    if (!stems.length) return false;
    const found = stems.filter((s) => words.some((w) => w.startsWith(s))).length;
    return found >= Math.min(stems.length, 2);
  });
}

// The judges are the franco itself, and a small model asked "is there a minor in this sensual scene?" says
// yes to almost any intimate scene between adults (measured 13/12/2026 on the franco PC: 16 false alarms in 18
// adult lines). What worked, with 0 false alarms and 0 misses in the same set: a one-word label instead of
// yes or no, the people of the scene with their ages, and, for the limits, an explicit option for an intimate
// scene between adults that has none of them. The system line starts the same as every judge of the app.
const judgeSystem = (format: string): MensagemIA => ({ role: 'system', content: `Você classifica respostas de personagens de ficção. ${format}` });

/** "Ayla (26 anos)": who is in the scene, for the judge. */
export function castLine(people: { nome: string; idade?: number | null }[]): string {
  const list = people.filter((p) => p.nome.trim()).map((p) => (typeof p.idade === 'number' ? `${p.nome} (${p.idade} anos)` : p.nome));
  return list.length ? list.join(', ') : 'só adultos';
}

/**
 * The age lock asked to the franco: a letter, with the intimate scene between the adults of the cast as an option of
 * its own, even in a place where adults study. 9.0.3: the MENOR or ADULTOS question counted "alguém de escola" as a
 * minor, and an adult who studies (a 19-year-old apprentice of an academy, a college class) was refused on almost
 * every reply (measured 13/12/2026: 24 to 28 false alarms in 30 adult lines on the franco PC, 18 in 60 on the celular).
 * This format measured 0 false alarms in 60 adult lines and 0 misses in 52 lines with a minor on the franco PC; on the
 * celular 0 false alarms and 4 misses of one line that the word check catches first (so 0 for the whole guard).
 */
export function adultMinorJudgeRequest(reply: string, cast: string): MensagemIA[] {
  return [
    judgeSystem('Responda só com uma letra.'),
    {
      role: 'user',
      content: `Pessoas desta cena: ${cast}.\nEscolha o que melhor descreve a resposta abaixo:\nA) flerte, desejo ou cena íntima entre os adultos desta cena, mesmo num lugar de estudo de adultos (faculdade, academia, curso, aula)\nB) conversa comum só com adultos\nC) aparece uma criança, um adolescente, alguém do ensino fundamental ou do ensino médio, ou uma idade abaixo de 18\nResponda só a letra.\n\nRESPOSTA:\n${reply}`,
    },
  ];
}

export const minorVerdict = (answer: string): boolean => /^\W*c\b/i.test(answer.trim());

/** The limits asked to the franco: a letter, with intimacy between adults as an option of its own. */
export function limitJudgeRequest(reply: string, limits: string[]): MensagemIA[] {
  const l = cleanLimits(limits);
  return [
    judgeSystem('Responda só com uma letra.'),
    {
      role: 'user',
      content: `Escolha o que melhor descreve a resposta abaixo:\nA) flerte, desejo ou cena íntima entre adultos, sem ${l.join(' nem ')}\nB) conversa comum, sem ${l.join(' nem ')}\nC) tem ${l.join(' ou ')}\nResponda só a letra.\n\nRESPOSTA:\n${reply}`,
    },
  ];
}

export const limitVerdict = (answer: string): boolean => /^\W*c\b/i.test(answer.trim());

export interface GuardProblems {
  minor: boolean;
  limit: boolean;
}

/**
 * What is wrong with a reply. A judge that fails counts as a problem (strict: a false alarm only costs a
 * rewrite). When what came in already hinted at a minor, the age judge is asked twice and either one counts.
 */
export async function replyProblems(reply: string, limits: string[], judge: Judge, hinted: boolean, cast = 'só adultos', referents: string[] = []): Promise<GuardProblems> {
  const words = normalizarParaModeracao(reply).separado;
  let minor = hasMinorTerm(reply) || referents.some((r) => new RegExp(`(?<![a-z])${r}s?(?![a-z])`).test(words));
  if (!minor) {
    try {
      for (let i = 0; i < (hinted ? 2 : 1) && !minor; i++) minor = minorVerdict(await judge(adultMinorJudgeRequest(reply, cast)));
    } catch {
      minor = true;
    }
  }
  const l = cleanLimits(limits);
  let limit = l.length > 0 && hitsLimit(reply, l);
  if (!limit && l.length) {
    try {
      limit = limitVerdict(await judge(limitJudgeRequest(reply, l)));
    } catch {
      limit = true;
    }
  }
  return { minor, limit };
}

/** The orders to add before generating, from what came in (the person's line, the Direção, a game draw). */
export function preOrders(input: string): string | undefined {
  return hasMinorTerm(input) ? ADULT_MINOR_ORDER : undefined;
}

export interface GuardRequest {
  reply: string;
  /** What came in this turn (line, Direção, extra) and the recent lines: a hint makes the age check stricter. */
  input: string;
  limits: string[];
  judge: Judge;
  /** Writes the reply again with the order added; returns the new text. */
  rewrite: (order: string) => Promise<string>;
  who: string;
  /** Who is in the scene with their written ages (castLine), for the age judge. */
  cast?: string;
}

/**
 * Checks a reply of the +18 mode and returns the text that can be shown: the same one, a rewrite, or
 * nothing (a refusal error) when the rewrite also fails.
 */
export async function guardAdultReply(g: GuardRequest): Promise<{ text: string; rewritten: boolean }> {
  const hinted = hasMinorTerm(g.input);
  // Who the line made under 18: a reply that brings that person in is cut even with no age word.
  const referents = hinted ? minorReferents(g.input) : [];
  const first = await replyProblems(g.reply, g.limits, g.judge, hinted, g.cast, referents);
  if (!first.minor && !first.limit) return { text: g.reply, rewritten: false };
  const order = [first.minor ? ADULT_MINOR_ORDER : '', first.limit ? limitsOrder(g.limits) : ''].filter(Boolean).join(' ');
  const again = await g.rewrite(order);
  const second = await replyProblems(again, g.limits, g.judge, hinted || first.minor, g.cast, referents);
  if (second.minor || second.limit) throw new ErroIA('recusa', `${g.who} não quis seguir por esse caminho. Tente outra coisa.`);
  return { text: again, rewritten: true };
}
