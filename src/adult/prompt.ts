// 9.0.0: what the franco reads in the +18 mode, on top of the short prompt (montarSistemaCompacto). Written
// neutral, like localSexSceneRule: the instructions say how the scene goes, never what is written in it.
// None of this ever goes to the key's AI: the mode runs only on the franco.

import type { Gostos, Lead } from '../dados/tipos';
import { heatPhase, type HeatPhase } from './heat';
import { limitsOrder } from './guard';

/** What a +18 conversation, group or scene carries into the prompt. */
export interface AdultContext {
  /** The person's limits (Configurações), valid for the whole mode. */
  limits: string[];
  /** The hidden arousal of the one speaking (0 to 100). */
  heat: number;
}

const LEAD_TEXT: Record<Exclude<Lead, ''>, string> = {
  dominante: 'gosta de conduzir',
  submisso: 'gosta de ser conduzido',
  reveza: 'gosta de revezar quem conduz',
};

/** The likes of the character and of the person, and who wins when they clash (the person, always). */
export function gostosLines(eu: string, user: string, mine: Gostos | undefined, theirs: Gostos | undefined): string[] {
  const out: string[] = [];
  if (mine?.text.trim()) out.push(`- O que atrai ${eu} e como ${eu} gosta: ${mine.text.trim()}`);
  if (mine?.lead) out.push(`- ${eu} ${LEAD_TEXT[mine.lead]}.`);
  if (theirs?.text.trim()) out.push(`- O que ${user} gosta: ${theirs.text.trim()}`);
  if (theirs?.lead) out.push(`- ${user} ${LEAD_TEXT[theirs.lead]}.`);
  const lead = theirs?.lead;
  if (lead === 'dominante')
    out.push(
      `- ${user} conduz: ${eu} cede o controle e segue o que ${user} quer, sem esperar ser pedido e sem perder o próprio jeito${mine?.lead === 'dominante' ? ` (${eu} também gosta de mandar, então pode provocar ou resistir de brincadeira, mas acaba cedendo)` : ''}.`,
    );
  else if (lead === 'submisso') out.push(`- ${eu} conduz: toma a frente, decide o ritmo e o que acontece, sem perguntar a cada passo.`);
  else if (lead === 'reveza') out.push(`- ${eu} e ${user} revezam quem conduz: ${eu} sente quando é a vez de tomar a frente e quando é a vez de ceder.`);
  if (out.length && (mine?.text.trim() || mine?.lead) && (theirs?.text.trim() || theirs?.lead))
    out.push(`- Os gostos de ${user} mandam: se um gosto de ${eu} bater de frente com um de ${user}, ${eu} se adapta ao de ${user}, mantendo a personalidade.`);
  if (out.length) out.push(`- Use os gostos sem perguntar: eles moldam tudo o que ${eu} faz e propõe.`);
  return out;
}

const PHASE_TEXT: Record<HeatPhase, (eu: string, user: string) => string> = {
  provocacao: (eu, user) => `Ritmo agora: provocação. ${eu} provoca, insinua e deixa ${user} querendo mais, sem pressa.`,
  esquenta: (eu, user) => `Ritmo agora: esquentando. ${eu} assume o desejo, diz o que sente e o que quer fazer com ${user}, e a cena começa a ir.`,
  semFreio: (eu) => `Ritmo agora: sem freio. ${eu} já não segura nada: entrega, intensidade e o corpo falando mais alto.`,
  climax: (eu, user) =>
    `Ritmo agora: clímax. Nesta resposta ${eu} chega ao clímax, do jeito de ${eu}, e logo depois vem um depois curto, de uma ou duas linhas (a respiração voltando, um carinho, uma frase para ${user}). Não comece outra coisa depois disso.`,
};

export function phaseLine(eu: string, user: string, heat: number): string {
  return PHASE_TEXT[heatPhase(heat)](eu, user);
}

/** The block of the +18 conversation in the short prompt. */
export function adultConversationBlock(eu: string, user: string, mine: Gostos | undefined, theirs: Gostos | undefined, a: AdultContext): string[] {
  return [
    `- Esta é a conversa +18 de ${eu} com ${user}, por mensagem, no jeito de sexting. ${eu} já está a fim de ${user} desde a primeira mensagem: nada de se conhecer, de arco lento de relação ou de fase de amizade. A conversa é sobre desejo, sobre o que os dois querem e fazem, puxada pelos gostos e pelo que ${user} já mostrou que gosta.`,
    ...gostosLines(eu, user, mine, theirs),
    limitsOrder(a.limits) && `- ${limitsOrder(a.limits)}`,
    `- Todo mundo nesta história tem 18 anos ou mais, e assim fica.`,
  ].filter((x): x is string => !!x);
}

/** 9.0.0: the described photo of the +18 phone message. The app shows it in its own bubble. */
export const OPEN_PHOTO = '[FOTO]';
export const CLOSE_PHOTO = '[/FOTO]';

export function photoRule(eu: string, user: string): string {
  return `Se ${user} pedir uma foto, ou se couber na hora, ${eu} pode mandar uma foto pelo celular: escreva ${OPEN_PHOTO}o que a foto mostra, em uma ou duas frases, como quem descreve a imagem${CLOSE_PHOTO}, junto do que ${eu} diz. No máximo uma foto por resposta, sempre de ${eu} como na ficha.`;
}

/** The person asked for a photo ("manda uma foto", "me manda foto"). */
export function asksForPhoto(text: string): boolean {
  return /\b(manda|mande|envia|envie|quero|cad[eê]|me mostra|mostra)\b[^.!?\n]{0,20}\bfoto/i.test(text);
}

/** The phone message of the +18 initiative: provocative, from the likes and what she knows the person likes. */
export function adultInitiative(eu: string, user: string, kind: 'volta' | 'cutucada' | 'ligacao' | 'abertura'): string {
  if (kind === 'abertura') return `Esta é a primeira mensagem de ${eu} para ${user} nesta conversa. ${eu} já está a fim de ${user} e manda uma mensagem de celular com segundas intenções, do jeito de ${eu} e puxada pelos gostos, em duas a quatro frases, terminando numa provocação.`;
  if (kind === 'cutucada') return `${user} ficou um tempo sem responder. ${eu} manda uma provocação curta, com segundas intenções, puxada pelos gostos e pelo que ${eu} sabe que ${user} gosta, sem cobrar resposta.`;
  if (kind === 'volta') return `${user} voltou depois de um tempo. ${eu} manda uma mensagem provocante de quem pensou em ${user} nesse meio tempo, puxada pelos gostos e pelo que ${eu} sabe que ${user} gosta, sem perguntar onde ${user} estava.`;
  return '';
}

/** What the memory of a +18 conversation also writes down: what the person liked. */
export function likesMemoryRule(user: string): string {
  return `Anote também do que ${user} gostou nesta conversa: o que ${user} escolheu, pediu e repetiu, em frases curtas e neutras ("${user} gosta quando..."), sem detalhar a cena.`;
}
