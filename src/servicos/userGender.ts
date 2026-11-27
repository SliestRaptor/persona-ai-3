// 4.7.0: the person who talks ({user}) never has a gender in a character sheet, because the
// character is for anyone. Every generator carries USER_GENDER_RULE; what still slips through is
// found here (only the sentences where the person is the subject) and rewritten in one small call.

import { gerar } from '../ai/cliente';
import { lerObjetoJson, texto } from '../ai/json';
import { ErroIA } from '../ai/tipos';
import type { OpcoesDeCriacao } from './campos';

export const USER_GENDER_RULE =
  '{user} NUNCA tem gênero na ficha: o personagem serve para homem, mulher ou qualquer pessoa. ' +
  'Isso vale para toda palavra que se refere a {user} (e ao "você" das falas): nada de adjetivo ou particípio terminado em o/a ("cansado", "sozinha", "foi colocado", "nova"), ' +
  'nada de "um", "uma", "o" ou "a" antes de um papel ("um funcionário", "a vizinha", "o novo estagiário") e nada de "ele", "ela", "dele" ou "dela" para {user}. ' +
  'Reescreva a frase em vez de escolher um gênero: "você chegou há pouco" (não "você é um funcionário novo"), "{user} ficou na mesma dupla" (não "{user} foi colocado na dupla"), ' +
  '"{user} está sem ninguém por perto" (não "sozinho"), "quem acabou de chegar ao prédio" (não "o vizinho novo"), "você tá com cara de cansaço" (não "você tá cansado"). ' +
  'Antes de responder, releia cada frase que fala de {user} ou com "você" e troque o que tiver gênero. ';

/** Nouns that take "um"/"uma" for anyone ("você é um amor", "uma pessoa"). */
const NEUTRAL_AFTER_UM = 'amor|anjo|doce|charme|perigo|genio|misterio|sonho|caso|alivio|presente|desastre|tesouro|ser humano|ser';
const NEUTRAL_AFTER_UMA = 'pessoa|criatura|vitima|testemunha|crianca|figura|alma|companhia|visita|graca|gracinha|fofura|delicia|peste|ameaca|incognita|estrela';

const SUBJECT = String.raw`(?:\{user\}|voce|vc)`;
const ADVERBS = String.raw`(?:(?:ja|nao|tambem|sempre|ainda|nunca|so|meio|bem|muito|tao|super|todo|toda|mais|um pouco|pouco|realmente|mesmo) )*`;
const VERB = String.raw`(?:foi|e|eh|era|sera|seria|esta|ta|estava|tava|ficou|fica|ficava|ficaria|parece|parecia|anda|andava|continua|chegou|chega|vive|virou|nasceu|acabou)`;
const ADJECTIVE = String.raw`(?:[a-z]+(?:ad|id|os)[oa]s?|(?:sozinh|nov|lind|bonit|maluc|louc|brav|quiet|espert|seri|lent|perfeit|estranh|fof|chat|tont|bob|burr|doid|velh|magr|gord|alt|baix|car|honest|sincer|teimos|lerd|atrasad|pront|absurd)[oa]s?)`;

/** A participle or -ado/-ido word that is not one of the common nouns ending the same way ("lado", "cuidado", "vida"). */
const PARTICIPLE = String.raw`(?!(?:cuidado|nada|vida|estrada|chegada|jornada|entrada|saida|madrugada|ida|lado|recado|passado|mercado|estado|dado|feriado|risada|piada|namorado|namorada|soldado|advogado|advogada)(?![a-z]))[a-z]+(?:ad|id)[oa]s?`;

const SLIPS: RegExp[] = [
  // "{user} foi colocado", "você tá cansada", "{user} ficou sozinho"
  new RegExp(String.raw`(?:^|[^a-z])${SUBJECT} ${ADVERBS}${VERB} ${ADVERBS}${ADJECTIVE}(?![a-z])`),
  // "{user} é um estagiário" (but "você é um amor")
  new RegExp(String.raw`(?:^|[^a-z])${SUBJECT} ${ADVERBS}${VERB} ${ADVERBS}um (?!(?:${NEUTRAL_AFTER_UM})(?![a-z]))[a-z]+`),
  // "{user} é uma estagiária" (but "uma pessoa")
  new RegExp(String.raw`(?:^|[^a-z])${SUBJECT} ${ADVERBS}${VERB} ${ADVERBS}uma (?!(?:${NEUTRAL_AFTER_UMA})(?![a-z]))[a-z]+`),
  // "{user}, o vizinho novo" / "{user}, a primeira a chegar" (but "{user}, a única pessoa")
  new RegExp(String.raw`\{user\}, (?:o|um|os) [a-z]`),
  new RegExp(String.raw`\{user\}, (?:a|uma) (?!(?:(?:primeira|unica|ultima|nova|mesma) )?(?:${NEUTRAL_AFTER_UMA})(?![a-z]))[a-z]`),
  // "{user}, sentado na pedra, ..." / "Sentada numa pedra, {user} ..." (but "Do outro lado, {user}")
  new RegExp(String.raw`\{user\}, ${PARTICIPLE}(?![a-z])`),
  new RegExp(String.raw`(?:^|[,;*] ?|[.!?] )${PARTICIPLE}(?: [^,.;!?*]{1,40})?, \{user\}`),
];

function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function sentencesOf(s: string): string[] {
  return s
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** The gendered bit of a sentence ("{user} e sincero"), normalized; empty when there is none. */
function slipIn(sentence: string): string {
  const n = normalize(sentence);
  for (const re of SLIPS) {
    const m = re.exec(n);
    if (m) return m[0].replace(/^[^a-z{]+/, '');
  }
  return '';
}

/** The sentences of the text that give the person a gender (empty when there are none). */
export function findUserGenderSlips(text: string): string[] {
  return sentencesOf(text).filter((sentence) => slipIn(sentence) !== '');
}

const MAX_SENTENCES = 20;

const REPAIR_SYSTEM =
  'Você revisa frases da ficha de um personagem de ficção. {user} é a pessoa que conversa com o personagem, e o "você" das falas também é essa pessoa. ' +
  USER_GENDER_RULE +
  'Cada frase vem com o trecho que tem gênero. Reescreva a frase de um jeito que esse trecho deixe de existir: troque o adjetivo ou o particípio por uma construção sem gênero ' +
  '("você tá atrasado" vira "você tá chegando tarde", "{user} é sincero" vira "{user} fala com sinceridade", "{user} foi colocado na dupla" vira "{user} ficou na dupla", "{user} é um cliente" vira "{user} compra lá"). ' +
  'Só mudar a ordem ou acrescentar uma palavra não resolve. Mude o mínimo do resto: o mesmo sentido, o mesmo jeito de escrever, {char} e {user} exatamente assim. ' +
  'O gênero do personagem ({char}) e de outras pessoas fica como está. ' +
  'Responda SOMENTE com um objeto JSON que liga o número de cada frase à frase reescrita, como {"1": "...", "2": "..."}.';

/**
 * Finds the slips in the given fields and rewrites just those sentences in one call. Never fails the
 * caller: without slips it costs nothing, and on any error the fields come back as they were
 * (a cancel still stops everything).
 */
export async function repairUserGender<T extends Record<string, string>>(
  fields: T,
  options: OpcoesDeCriacao,
  dep: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {},
): Promise<T> {
  const bad: { key: keyof T; sentence: string }[] = [];
  for (const [key, value] of Object.entries(fields)) {
    for (const sentence of findUserGenderSlips(value)) {
      if (bad.length < MAX_SENTENCES && !bad.some((b) => b.sentence === sentence)) bad.push({ key: key as keyof T, sentence });
    }
  }
  if (!bad.length) return fields;
  try {
    const r = await gerar({
      mensagens: [
        { role: 'system', content: REPAIR_SYSTEM },
        { role: 'user', content: `Frases:\n${bad.map((b, i) => `${i + 1}. ${b.sentence.replace(/\n/g, ' ')}\n   (trecho com gênero: "${slipIn(b.sentence)}")`).join('\n')}` },
      ],
      modelo: options.modelo,
      reserva: options.reserva,
      chaves: options.chaves,
      maxTokens: Math.min(200 + bad.reduce((n, b) => n + Math.ceil(b.sentence.length / 2), 0), 3000),
      fetchImpl: dep.fetchImpl,
      signal: dep.signal,
    });
    const data = lerObjetoJson(r.texto);
    if (!data) return fields;
    const out: Record<string, string> = { ...fields };
    bad.forEach((b, i) => {
      const fixed = texto(data[String(i + 1)], b.sentence.length * 2 + 120);
      // A rewrite that lost the {user}/{char} markers would break the sheet: keep the original then.
      // One that still has a gendered bit is taken anyway only if it is a different sentence.
      const keeps = (mark: string) => b.sentence.includes(mark) === fixed.includes(mark);
      if (fixed && fixed !== b.sentence && keeps('{user}') && keeps('{char}')) out[b.key as string] = out[b.key as string]!.replace(b.sentence, fixed);
    });
    return out as T;
  } catch (e) {
    if (e instanceof ErroIA && e.tipo === 'cancelado') throw e;
    return fields;
  }
}
