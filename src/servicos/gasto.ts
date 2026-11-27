// Medidor de gasto estimado por conversa (só aparece no modo dev).
// É estimativa: soma os tokens que a API informou nas respostas, vezes o preço
// da tabela de modelos. Não conta a atualização da memória.

import { acharModelo } from '../ai/modelos';
import type { Uso } from '../ai/tipos';
import { lerAjuste, gravarAjuste } from '../dados/repositorio';

export interface Gasto {
  entrada: number;
  saida: number;
  usd: number;
  respostas: number;
  /** Input tokens that came from the prompt cache (3.0.0). */
  cacheRead: number;
}

export const GASTO_ZERO: Gasto = { entrada: 0, saida: 0, usd: 0, respostas: 0, cacheRead: 0 };

/** Cache reads cost a tenth of the input price; cache writes (5-minute life) 1.25 times it. */
const CACHE_READ = 0.1;
const CACHE_WRITE = 1.25;

export function custoEmUsd(modeloId: string, uso: Uso): number {
  const m = acharModelo(modeloId);
  if (!m) return 0;
  const read = uso.cacheRead ?? 0;
  const write = uso.cacheWrite ?? 0;
  const plain = Math.max(0, uso.entrada - read - write);
  return ((plain + read * CACHE_READ + write * CACHE_WRITE) * m.entrada + uso.saida * m.saida) / 1_000_000;
}

const chave = (conversaId: number) => `gasto:${conversaId}`;

export async function lerGasto(conversaId: number): Promise<Gasto> {
  return { ...GASTO_ZERO, ...(await lerAjuste<Partial<Gasto>>(chave(conversaId), {})) };
}

export async function registrarGasto(conversaId: number, modeloId: string, uso: Uso | null): Promise<void> {
  if (!uso) return;
  const atual = await lerGasto(conversaId);
  await gravarAjuste(chave(conversaId), {
    entrada: atual.entrada + uso.entrada,
    saida: atual.saida + uso.saida,
    usd: atual.usd + custoEmUsd(modeloId, uso),
    respostas: atual.respostas + 1,
    cacheRead: atual.cacheRead + (uso.cacheRead ?? 0),
  } satisfies Gasto);
}

/** "US$ 0,0123" (4 casas, porque cada resposta custa frações de centavo). */
export function formatarUsd(v: number): string {
  return `US$ ${v.toFixed(4).replace('.', ',')}`;
}
