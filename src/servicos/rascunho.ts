// Rascunho automático do Editor: o que a pessoa digitou fica guardado no banco
// do aparelho (tabela de ajustes) e volta quando ela reabre a tela.
// Vale 40 dias; depois some sozinho.

import { apagarAjuste, gravarAjuste, lerAjuste } from '../dados/repositorio';
import { db } from '../dados/db';
import type { Ficha } from './ficha';

export const VALIDADE_DO_RASCUNHO_MS = 40 * 24 * 60 * 60 * 1000;
const PREFIXO = 'rascunho:';

export interface Rascunho {
  ficha: Ficha;
  etapa: number;
  salvoEm: number;
}

/** `null` = personagem novo; número = edição de um personagem que já existe. */
export function chaveDoRascunho(personagemId: number | null): string {
  return personagemId == null ? `${PREFIXO}novo` : `${PREFIXO}editar:${personagemId}`;
}

export async function gravarRascunho(personagemId: number | null, ficha: Ficha, etapa: number, agora = Date.now()): Promise<void> {
  const r: Rascunho = { ficha: copiaSimples(ficha), etapa, salvoEm: agora };
  await gravarAjuste(chaveDoRascunho(personagemId), r);
}

/** Cópia simples do objeto (a ficha do Editor é um proxy reativo do Svelte). */
function copiaSimples<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export async function lerRascunho(personagemId: number | null, agora = Date.now()): Promise<Rascunho | null> {
  const chave = chaveDoRascunho(personagemId);
  const r = await lerAjuste<Rascunho | null>(chave, null);
  if (!r || typeof r !== 'object' || !r.ficha || typeof r.salvoEm !== 'number') return null;
  if (agora - r.salvoEm > VALIDADE_DO_RASCUNHO_MS) {
    await apagarAjuste(chave);
    return null;
  }
  return r;
}

export async function apagarRascunho(personagemId: number | null): Promise<void> {
  await apagarAjuste(chaveDoRascunho(personagemId));
}

/** Limpa os vencidos de todos os personagens (roda ao abrir o app). */
export async function apagarRascunhosVencidos(agora = Date.now()): Promise<number> {
  const todos = await db.ajustes.toArray();
  let apagados = 0;
  for (const a of todos) {
    if (!a.chave.startsWith(PREFIXO)) continue;
    const r = a.valor as Partial<Rascunho> | null;
    if (!r || typeof r.salvoEm !== 'number' || agora - r.salvoEm > VALIDADE_DO_RASCUNHO_MS) {
      await db.ajustes.delete(a.chave);
      apagados++;
    }
  }
  return apagados;
}
