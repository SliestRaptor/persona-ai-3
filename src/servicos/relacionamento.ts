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

export type IdDoConjunto = 'romance' | 'ficcao' | 'rivalidade';

/** Os três conjuntos de estágios, para quem precisa listar todos (apelidos por estágio, por exemplo). */
export const CONJUNTOS_DE_ESTAGIOS: { id: IdDoConjunto; nome: string; estagios: Estagio[] }[] = [
  { id: 'romance', nome: 'Romance', estagios: ROMANCE },
  { id: 'ficcao', nome: 'Ficção', estagios: FICCAO },
  { id: 'rivalidade', nome: 'Rivalidade', estagios: RIVALIDADE },
];

type SoORelacionamento = Pick<Personagem, 'tipoDeHistoria' | 'relacionamento'>;

/** O conjunto de estágios que vale para esse personagem. */
export function estagiosDe(p: SoORelacionamento): Estagio[] {
  if (p.relacionamento.rivalidade) return RIVALIDADE;
  return p.tipoDeHistoria === 'romance' ? ROMANCE : FICCAO;
}

/** Aplica a direção que a IA devolveu: no máximo um passo, sem sair da lista. */
export function moverEstagio(atual: number, direcao: Direcao, total: number): number {
  const base = Number.isInteger(atual) ? Math.min(Math.max(atual, 0), total - 1) : 0;
  if (direcao === 'subiu') return Math.min(base + 1, total - 1);
  if (direcao === 'desceu') return Math.max(base - 1, 0);
  return base;
}

/** O estágio em que a conversa está (índice guardado, sempre dentro da lista). */
export function estagioAtual(p: SoORelacionamento, estado: Pick<EstadoDaConversa, 'estagio'>): Estagio {
  const lista = estagiosDe(p);
  const i = Math.min(Math.max(Number.isInteger(estado.estagio) ? estado.estagio : 0, 0), lista.length - 1);
  return lista[i]!;
}

/** Lê a palavra que a IA escreveu e a leva às três direções possíveis. */
export function lerDirecao(valor: unknown): Direcao {
  const t = typeof valor === 'string' ? valor.trim().toLowerCase() : '';
  if (/^(subiu|sobe|subir|avancou|avançou)/.test(t)) return 'subiu';
  if (/^(desceu|desce|descer|recuou|regrediu)/.test(t)) return 'desceu';
  return 'igual';
}
