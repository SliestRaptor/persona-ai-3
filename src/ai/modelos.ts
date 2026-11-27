// Catálogo curto de modelos e como cada um é chamado.
// Preços em US$ por milhão de tokens (conferidos em 14/10/2026 no P.AI 1).

import type { Lado } from './tipos';
import { findLocalModel, isLocalModel } from './local/models';

export interface Modelo {
  id: string;
  nome: string;
  lado: Lado;
  entrada: number;
  saida: number;
  nota: string;
}

export const MODELO_PADRAO = 'claude-haiku-5-5';
export const MODELO_RESERVA_PADRAO = 'gpt-6-luna';

export const MODELOS: Modelo[] = [
  { id: 'claude-haiku-5-5', nome: 'Claude Haiku 5.5', lado: 'claude', entrada: 0.1, saida: 0.5, nota: 'O padrão: rápido e barato.' },
  { id: 'claude-sonnet-5-5', nome: 'Claude Sonnet 5.5', lado: 'claude', entrada: 2, saida: 10, nota: 'Mais forte, 20 vezes o preço do Haiku.' },
  { id: 'claude-opus-5-5', nome: 'Claude Opus 5.5', lado: 'claude', entrada: 4, saida: 20, nota: 'O mais inteligente, e o mais caro dos três.' },
  { id: 'gpt-6-luna', nome: 'GPT-6 luna', lado: 'openai', entrada: 0.1, saida: 0.5, nota: 'Reserva padrão e alternativa barata.' },
  { id: 'gpt-6.1-sol', nome: 'GPT-6.1 sol', lado: 'openai', entrada: 2, saida: 10, nota: 'O forte da OpenAI.' },
];

export function ladoDe(id: string): Lado {
  if (isLocalModel(id)) return 'local';
  return id.trim().toLowerCase().startsWith('claude') ? 'claude' : 'openai';
}

export function nomeDoLado(lado: Lado): string {
  return lado === 'claude' ? 'Anthropic' : lado === 'openai' ? 'OpenAI' : 'IA do aparelho';
}

export function acharModelo(id: string): Modelo | undefined {
  const local = isLocalModel(id) ? findLocalModel(id) : undefined;
  // A local model is free: no price, just the name, for the notices.
  if (local) return { id, nome: `${local.name} (no aparelho)`, lado: 'local', entrada: 0, saida: 0, nota: local.about };
  return MODELOS.find((m) => m.id === id);
}

/** O pensamento conta dentro do teto de saída; quem pode pensar ganha esta folga. */
const FOLGA_RACIOCINIO = 4000;

/**
 * Parâmetros opcionais de uma chamada ao Claude para CONVERSA: sem pensar e com
 * esforço baixo, porque o chat precisa de resposta rápida e curta.
 * Nunca vai `temperature` (o Claude atual responde 400 a ela).
 * O Haiku 5.5 aceita `thinking: disabled`; o Sonnet 5.5 desliga com
 * `between_tools`; o Opus 5.5 não desliga, então ganha folga no teto.
 */
export function parametrosClaude(id: string, maxTokens: number): Record<string, unknown> {
  if (id.includes('haiku')) {
    return { max_tokens: maxTokens, thinking: { type: 'disabled' }, output_config: { effort: 'low' } };
  }
  if (id.includes('sonnet')) {
    return { max_tokens: maxTokens, thinking: { type: 'between_tools' }, output_config: { effort: 'low' } };
  }
  return { max_tokens: maxTokens + FOLGA_RACIOCINIO, output_config: { effort: 'low' } };
}

/** Só o essencial, para repetir um pedido que a API recusou por causa de um parâmetro opcional. */
export function parametrosMinimosClaude(maxTokens: number): Record<string, unknown> {
  return { max_tokens: maxTokens };
}

export function parametrosOpenAI(maxTokens: number): Record<string, unknown> {
  return { max_completion_tokens: maxTokens + FOLGA_RACIOCINIO, reasoning_effort: 'low' };
}

export function parametrosMinimosOpenAI(maxTokens: number): Record<string, unknown> {
  return { max_completion_tokens: maxTokens };
}
