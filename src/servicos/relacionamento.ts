// Estágios do relacionamento entre o personagem e o usuário.
//
// Quem decide quando muda é a IA, pela leitura da conversa: ela devolve só a
// direção (subiu, desceu ou igual), nunca um número (no P.AI 1 o modelo inflava
// números). A única trava do app: o estágio sobe no máximo 1 por vez e desce no
// máximo 1 por vez. Cada estágio vira uma frase de tom no prompt.

import type { EstadoDaConversa, Personagem } from '../dados/tipos';

export interface Estagio {
  nome: string;
  /** Como {char} se comporta nesse estágio (vai para o prompt). */
  tom: string;
}

export type Direcao = 'subiu' | 'desceu' | 'igual';

const ROMANCE: Estagio[] = [
  { nome: 'Desconhecidos', tom: 'mal se conhecem: {char} é educada e mede o que fala, sem intimidade nenhuma.' },
  { nome: 'Conhecidos', tom: 'já se viram e trocam conversa leve; ainda há certa cerimônia e curiosidade.' },
  { nome: 'Amigos', tom: 'há confiança e piada interna; carinho sem declarar nada.' },
  { nome: 'Próximos', tom: 'há tensão boa no ar: olhares que demoram, ciúme disfarçado, vontade de ficar perto, mas nada dito.' },
  { nome: 'Apaixonados', tom: 'os dois sabem que se querem; carinho aberto, ainda com frio na barriga.' },
  { nome: 'Juntos', tom: 'são um casal: intimidade, cuidado e rotina compartilhada.' },
];

const FICCAO: Estagio[] = [
  { nome: 'Estranhos', tom: 'acabaram de se encontrar: {char} desconfia e fala pouco.' },
  { nome: 'Conhecidos', tom: 'já trocaram algumas palavras e se reconhecem; a desconfiança diminuiu um pouco.' },
  { nome: 'Aliados', tom: 'estão do mesmo lado por um motivo: cooperam, mas ainda guardam coisas.' },
  { nome: 'Amigos', tom: 'confiam um no outro e se importam de verdade.' },
  { nome: 'Inseparáveis', tom: 'um vai atrás do outro sem pensar; lealdade total e segredos divididos.' },
];

const RIVALIDADE: Estagio[] = [
  { nome: 'Inimigos', tom: 'se detestam abertamente: ironia afiada, provocação e nenhuma gentileza de graça.' },
  { nome: 'Rivais', tom: 'disputam tudo e se respeitam a contragosto: competição com faíscas.' },
  { nome: 'Trégua', tom: 'baixaram a guarda por enquanto; ainda se provocam, mas já dividem algum cuidado.' },
  { nome: 'Atraídos', tom: 'a rivalidade virou tensão: {char} implica para disfarçar o interesse.' },
  { nome: 'Juntos', tom: 'o que era briga virou parceria e carinho, ainda com humor afiado.' },
];

// 7.4.0: a couple from before the story (dating, engaged, married). The stages are the moment of the
// couple, not how far they got: it starts at "Apaixonados" and can cool down or get even closer.
const CASAL: Estagio[] = [
  { nome: 'Em crise', tom: 'o casal está por um fio: mágoa, silêncio pesado e pouca paciência; ainda se amam, mas dói, e qualquer coisa vira briga.' },
  { nome: 'Distantes', tom: 'continuam juntos, mas afastados: a rotina engoliu o carinho, conversam só do básico e sentem falta um do outro sem dizer.' },
  { nome: 'Na rotina', tom: 'o dia a dia de casal, confortável: carinho de costume, implicâncias pequenas, piadas internas e planos simples.' },
  { nome: 'Apaixonados', tom: 'a paixão de casal está acesa: carinho aberto, saudade quando se separam, intimidade de quem já se conhece de cor.' },
  { nome: 'Inseparáveis', tom: 'o melhor momento do casal: cumplicidade total, planos juntos, ciúme que vira brincadeira e um cuidado que não precisa ser pedido.' },
];

/** Where a couple starts: "Apaixonados", with room to cool down and to get closer. */
export const INICIO_DO_CASAL = 3;

export type IdDoConjunto = 'romance' | 'ficcao' | 'rivalidade' | 'casal';

/** Os três conjuntos de estágios, para quem precisa listar todos (apelidos por estágio, por exemplo). */
export const CONJUNTOS_DE_ESTAGIOS: { id: IdDoConjunto; nome: string; estagios: Estagio[] }[] = [
  { id: 'romance', nome: 'Romance', estagios: ROMANCE },
  { id: 'ficcao', nome: 'Ficção', estagios: FICCAO },
  { id: 'rivalidade', nome: 'Rivalidade', estagios: RIVALIDADE },
  { id: 'casal', nome: 'Casal', estagios: CASAL },
];

type SoORelacionamento = Pick<Personagem, 'tipoDeHistoria' | 'relacionamento'> & { idade?: number | null };

/** 7.8.0 (his decision, 10/12/2026): a character under this age is never a romance, not even a light one. */
export const NO_ROMANCE_UNDER = 14;

/** Under 14: no romance at all. An unknown age does not lock anything, like the rest of the age lock. */
export function tooYoungForRomance(p: { idade?: number | null }): boolean {
  return p.idade != null && p.idade < NO_ROMANCE_UNDER;
}

/** The story is a romance: chosen as one and the character is old enough for it. */
export function ehRomance(p: SoORelacionamento): boolean {
  return p.tipoDeHistoria === 'romance' && !tooYoungForRomance(p);
}

/** 7.4.0: the two already are a couple when the story starts (romance only). */
export function ehCasal(p: SoORelacionamento): boolean {
  const c = p.relacionamento.comeco;
  return ehRomance(p) && !!c && c !== 'zero';
}

/** What they are, for the prompt and the screen ("casados"), or null when they start from scratch. */
export function statusDoCasal(p: SoORelacionamento): string | null {
  if (!ehCasal(p)) return null;
  return { namorando: 'namorados', noivos: 'noivos', casados: 'casados' }[p.relacionamento.comeco as 'namorando' | 'noivos' | 'casados'];
}

/** Which list of stages is this character's. */
export function conjuntoDe(p: SoORelacionamento): IdDoConjunto {
  if (ehCasal(p)) return 'casal';
  if (p.relacionamento.rivalidade) return 'rivalidade';
  return ehRomance(p) ? 'romance' : 'ficcao';
}

/** O conjunto de estágios que vale para esse personagem. */
export function estagiosDe(p: SoORelacionamento): Estagio[] {
  return { casal: CASAL, rivalidade: RIVALIDADE, romance: ROMANCE, ficcao: FICCAO }[conjuntoDe(p)];
}

/** The stage a new story starts at. */
export function estagioInicial(p: SoORelacionamento): number {
  return conjuntoDe(p) === 'casal' ? INICIO_DO_CASAL : 0;
}

/**
 * 7.4.0: the stage index of this conversation, always inside the character's list. A conversation that
 * was saved with another list (or, for a couple, with no list noted) starts at the list's beginning,
 * so a story switched to "already married" does not land on "Em crise" by accident.
 */
export function indiceDoEstagio(p: SoORelacionamento, estado: Pick<EstadoDaConversa, 'estagio' | 'estagioConjunto'>): number {
  const id = conjuntoDe(p);
  const lista = estagiosDe(p);
  const saved = estado.estagioConjunto;
  const same = saved ? saved === id : id !== 'casal';
  if (!same) return estagioInicial(p);
  return Math.min(Math.max(Number.isInteger(estado.estagio) ? estado.estagio : 0, 0), lista.length - 1);
}

/** Aplica a direção que a IA devolveu: no máximo um passo, sem sair da lista. */
export function moverEstagio(atual: number, direcao: Direcao, total: number): number {
  const base = Number.isInteger(atual) ? Math.min(Math.max(atual, 0), total - 1) : 0;
  if (direcao === 'subiu') return Math.min(base + 1, total - 1);
  if (direcao === 'desceu') return Math.max(base - 1, 0);
  return base;
}

/** O estágio em que a conversa está (índice guardado, sempre dentro da lista). */
export function estagioAtual(p: SoORelacionamento, estado: Pick<EstadoDaConversa, 'estagio' | 'estagioConjunto'>): Estagio {
  return estagiosDe(p)[indiceDoEstagio(p, estado)]!;
}

/** Lê a palavra que a IA escreveu e a leva às três direções possíveis. */
export function lerDirecao(valor: unknown): Direcao {
  const t = typeof valor === 'string' ? valor.trim().toLowerCase() : '';
  if (/^(subiu|sobe|subir|avancou|avançou)/.test(t)) return 'subiu';
  if (/^(desceu|desce|descer|recuou|regrediu)/.test(t)) return 'desceu';
  return 'igual';
}
