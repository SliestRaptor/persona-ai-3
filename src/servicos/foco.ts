// O foco da cena: que tipo de momento é este (romântico, tensão, consolo, humor...).
// Detectado sem chamar IA (o chat não pode pagar uma requisição a mais por turno), a
// partir do que foi dito e do estágio da relação. O foco muda a ênfase do prompt e o
// peso do que entra nele: lore e memória encolhem ou esticam, nunca ligam e desligam
// (cortar a área inteira apagaria justamente a entrada certa da cena).

import { semAcento } from './texto';

export type IdDoFoco = 'romantico' | 'flerte' | 'tensao' | 'conflito' | 'consolo' | 'humor' | 'misterio' | 'cotidiano' | 'saudade' | 'intimo';

export interface Foco {
  id: IdDoFoco;
  nome: string;
  /** Uma frase para o prompt. {char} é trocado quem monta. */
  enfase: string;
  /** Multiplica o orçamento de lore. */
  fatorLore: number;
  /** Quantas memórias, no máximo, entram nesta cena. */
  maxMemorias: number;
}

export const FOCOS: Record<IdDoFoco, Foco> = {
  romantico: { id: 'romantico', nome: 'Romântico', enfase: 'A cena é romântica: dê espaço ao carinho, aos silêncios que dizem algo e aos detalhes pequenos, sem acelerar.', fatorLore: 0.7, maxMemorias: 14 },
  flerte: { id: 'flerte', nome: 'Flerte', enfase: 'A cena é de flerte: provocações leves, olhares e o jogo de quem cede primeiro.', fatorLore: 0.6, maxMemorias: 10 },
  tensao: { id: 'tensao', nome: 'Tensão', enfase: 'A cena é de tensão: mantenha o impasse vivo, com o que não é dito pesando mais do que o que é.', fatorLore: 0.9, maxMemorias: 10 },
  conflito: { id: 'conflito', nome: 'Conflito', enfase: 'A cena é de conflito: {char} tem razões próprias e não cede de graça; nada de resolver tudo de uma vez.', fatorLore: 1, maxMemorias: 14 },
  consolo: { id: 'consolo', nome: 'Acolhimento', enfase: 'A cena é de acolhimento: escute de verdade e responda com um gesto concreto, sem discurso e sem tom de terapeuta.', fatorLore: 0.5, maxMemorias: 16 },
  humor: { id: 'humor', nome: 'Leve', enfase: 'A cena é leve e divertida: piada, implicância e ritmo rápido.', fatorLore: 0.5, maxMemorias: 8 },
  misterio: { id: 'misterio', nome: 'Mistério', enfase: 'A cena é de mistério: solte pistas aos poucos e não explique demais.', fatorLore: 1.2, maxMemorias: 10 },
  cotidiano: { id: 'cotidiano', nome: 'Dia a dia', enfase: 'A cena é de dia a dia: conversa solta, com detalhes concretos do momento.', fatorLore: 0.6, maxMemorias: 8 },
  saudade: { id: 'saudade', nome: 'Reencontro', enfase: 'A cena é de reencontro ou saudade: o tempo passou, e isso aparece no que {char} nota e no que evita dizer.', fatorLore: 1, maxMemorias: 16 },
  intimo: { id: 'intimo', nome: 'Íntimo', enfase: 'A cena é íntima: sensual e só sugerida; corte ou avance o tempo no auge, nada explícito.', fatorLore: 0.4, maxMemorias: 12 },
};

// Pedaços de palavra (sem acento, em minúsculas) que puxam cada foco.
const LEXICO: Record<IdDoFoco, string[]> = {
  romantico: ['apaixon', 'te amo', 'namor', 'coracao', 'carinho', 'abraco', 'abrac', 'beij', 'meu bem', 'querid', 'te quero'],
  flerte: ['flert', 'provoc', 'sorris', 'piscad', 'charm', 'cantada', 'bonit', 'lindo', 'linda', 'gostosinh'],
  tensao: ['tensao', 'silencio', 'ameac', 'perigo', 'medo', 'nervos', 'suspeit', 'encar', 'prende a respiracao'],
  conflito: ['briga', 'discut', 'raiva', 'gritou', 'grita', 'odeio', 'mentiu', 'mentir', 'traic', 'ciume', 'culpa', 'ofend', 'magoou', 'magoar'],
  consolo: ['chor', 'triste', 'sozinh', 'desabaf', 'ansied', 'cansad', 'luto', 'perdi', 'doeu', 'machuc', 'consol', 'nao aguento'],
  humor: ['kkk', 'haha', 'piada', 'engrac', 'zoei', 'rindo', 'risada', 'rsrs'],
  misterio: ['misteri', 'pista', 'investig', 'descobr', 'estranho', 'desapare', 'enigma', 'trancad', 'mascara', 'segredo'],
  cotidiano: ['cafe', 'almoc', 'janta', 'trabalho', 'faculdade', 'mercado', 'caminh', 'onibus', 'filme', 'serie', 'dormir', 'acord'],
  saudade: ['saudade', 'faz tempo', 'quanto tempo', 'reencontr', 'ausenc', 'voltou', 'lembranca', 'senti sua falta'],
  intimo: ['sozinhos', 'quarto', 'cama', 'sussurr', 'toque', 'tocou', 'perto demais', 'pele', 'colo'],
};

// Em empate, o que pede mais cuidado vem primeiro.
const PRIORIDADE: IdDoFoco[] = ['conflito', 'consolo', 'intimo', 'tensao', 'saudade', 'romantico', 'flerte', 'misterio', 'humor', 'cotidiano'];

export interface EntradaDoFoco {
  /** O que foi dito nas últimas falas (a mais recente pesa mais). */
  recente: string;
  /** A fala mais recente sozinha, que vale em dobro. */
  ultima?: string;
  estagio?: number;
  totalDeEstagios?: number;
}

function pontos(texto: string, id: IdDoFoco): number {
  let n = 0;
  for (const p of LEXICO[id]) if (texto.includes(p)) n += 1;
  return n;
}

export function detectarFoco(e: EntradaDoFoco): Foco {
  const recente = semAcento(e.recente);
  const ultima = semAcento(e.ultima ?? '');
  const placar = new Map<IdDoFoco, number>();
  for (const id of PRIORIDADE) placar.set(id, pontos(recente, id) + pontos(ultima, id) * 2);
  // Perto do fim da lista de estágios a cena tende ao romântico mesmo sem a palavra.
  if (e.estagio != null && e.totalDeEstagios && e.estagio >= e.totalDeEstagios - 2) placar.set('romantico', (placar.get('romantico') ?? 0) + 1);

  let melhor: IdDoFoco = 'cotidiano';
  let maior = 0;
  for (const id of PRIORIDADE) {
    const v = placar.get(id) ?? 0;
    if (v > maior) {
      maior = v;
      melhor = id;
    }
  }
  return FOCOS[melhor];
}
