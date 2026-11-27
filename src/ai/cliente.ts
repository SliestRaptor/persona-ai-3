// Ponto único para gerar texto com IA: escolhe a casa pelo id do modelo e troca
// para o modelo de reserva SÓ em falha técnica (ver `ErroIA.tecnica`).
//
// Regras (CLAUDE.md, item 3):
// - falha técnica = rede, timeout, servidor, limite por minuto, crédito
//   esgotado, resposta vazia;
// - chave recusada, pedido inválido e RECUSA DE CONTEÚDO nunca trocam de modelo
//   (senão a reserva escreveria o que o modelo principal recusou);
// - só troca se houver chave da casa da reserva.

import { chamarClaude } from './claude';
import { chamarOpenAI } from './openai';
import { chamarLocal } from './local/engine';
import { ladoDe, MODELO_RESERVA_PADRAO, nomeDoLado } from './modelos';
import { ErroIA, type Chaves, type Lado, type MensagemIA, type Uso } from './tipos';

export interface OpcoesGerar {
  mensagens: MensagemIA[];
  modelo: string;
  /** Modelo que assume em falha técnica. `null` desliga a reserva. */
  reserva: string | null;
  chaves: Chaves;
  maxTokens?: number;
  onTexto?: (parcial: string) => void;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  /** Relógio injetável, para os testes do disjuntor. */
  agora?: () => number;
}

export interface ResultadoGerar {
  texto: string;
  /** O modelo que de fato respondeu. */
  modelo: string;
  trocou: boolean;
  /** Por que trocou (mensagem do erro do modelo principal), quando trocou. */
  motivoDaTroca: string | null;
  uso: Uso | null;
}

// Depois de uma falha técnica, o lado fica "de molho" por 2 minutos: um servidor
// fora do ar não faz cada mensagem esperar o prazo inteiro antes de trocar.
const MS_DE_MOLHO = 2 * 60 * 1000;
const deMolhoAte: Partial<Record<Lado, number>> = {};

export function limparDisjuntor(): void {
  delete deMolhoAte.claude;
  delete deMolhoAte.openai;
}

function chaveDo(lado: Lado, chaves: Chaves): string | undefined {
  // The model on the device needs no key: it is "always there" (whether it was downloaded is checked when it runs).
  if (lado === 'local') return 'local';
  const c = lado === 'claude' ? chaves.anthropic : chaves.openai;
  return c?.trim() || undefined;
}

async function chamar(modelo: string, o: OpcoesGerar, maxTokens: number) {
  const lado = ladoDe(modelo);
  const chave = chaveDo(lado, o.chaves);
  if (!chave) {
    throw new ErroIA('sem-chave', `Falta a chave da ${nomeDoLado(lado)}, que é a casa do modelo ${modelo}.`);
  }
  if (lado === 'local') return chamarLocal({ modelo, mensagens: o.mensagens, maxTokens, onTexto: o.onTexto, signal: o.signal });
  const base = { chave, modelo, mensagens: o.mensagens, maxTokens, onTexto: o.onTexto, signal: o.signal, fetchImpl: o.fetchImpl };
  return lado === 'claude' ? chamarClaude(base) : chamarOpenAI(base);
}

/** A reserva que vale: a pedida, ou o par de outro lado quando há só a chave de lá. */
export function reservaEfetiva(modelo: string, reserva: string | null, chaves: Chaves): string | null {
  if (reserva === null) return null;
  const alvo = reserva || MODELO_RESERVA_PADRAO;
  // Reserva do mesmo lado do principal não serve: o crédito e a falha acabam juntos.
  if (ladoDe(alvo) === ladoDe(modelo)) return null;
  return chaveDo(ladoDe(alvo), chaves) ? alvo : null;
}

export async function gerar(o: OpcoesGerar): Promise<ResultadoGerar> {
  const maxTokens = o.maxTokens ?? 700;
  const agora = o.agora ?? Date.now;
  const ladoPrincipal = ladoDe(o.modelo);
  const reserva = reservaEfetiva(o.modelo, o.reserva, o.chaves);

  // The model on the device does not see images (the photo check): with a reserve that has a key,
  // that request goes straight to it, without marking the device model as failed.
  if (ladoPrincipal === 'local' && reserva && o.mensagens.some((m) => m.imagem)) {
    const r = await chamar(reserva, o, maxTokens);
    return { texto: r.texto, modelo: reserva, trocou: true, motivoDaTroca: 'A IA do aparelho não enxerga imagens.', uso: r.uso };
  }
  const molhado = (deMolhoAte[ladoPrincipal] ?? 0) > agora();
  if (!molhado || !reserva) {
    try {
      const r = await chamar(o.modelo, o, maxTokens);
      return { texto: r.texto, modelo: o.modelo, trocou: false, motivoDaTroca: null, uso: r.uso };
    } catch (e) {
      if (!(e instanceof ErroIA) || !e.tecnica || !reserva) throw e;
      deMolhoAte[ladoPrincipal] = agora() + MS_DE_MOLHO;
      return await usarReserva(o, reserva, maxTokens, e);
    }
  }
  return await usarReserva(o, reserva, maxTokens, new ErroIA('servidor', `A ${nomeDoLado(ladoPrincipal)} está de molho depois de uma falha recente.`, { tecnica: true }));
}

async function usarReserva(o: OpcoesGerar, reserva: string, maxTokens: number, original: ErroIA): Promise<ResultadoGerar> {
  try {
    const r = await chamar(reserva, o, maxTokens);
    return { texto: r.texto, modelo: reserva, trocou: true, motivoDaTroca: original.message, uso: r.uso };
  } catch (e) {
    if (e instanceof ErroIA && e.tipo === 'cancelado') throw e;
    const motivo = e instanceof Error ? e.message : String(e);
    throw new ErroIA(original.tipo, `${original.message} A reserva (${reserva}) também falhou: ${motivo}`, { status: original.status, tecnica: false });
  }
}
