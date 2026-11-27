// A lore do personagem: um texto grande que, na criação, a IA dividiu em tópicos.
// Na conversa só entram os tópicos cujo gatilho aparece nas últimas falas, e com
// orçamento: sem teto, a lore desfaria sozinha todo o trabalho de manter o prompt curto
// (lição do P.AI 1: o usuário só adiciona entrada, nunca remove).

import type { TopicoDeLore } from '../dados/tipos';
import { contemTermo, semAcento } from './texto';

/** Caracteres de lore que cabem no prompt de uma resposta (cerca de 600 tokens). */
export const ORCAMENTO_DE_LORE = 2400;
export const TETO_POR_TOPICO = 420;
export const MAX_TOPICOS_ATIVOS = 6;

/** As últimas falas juntas, que é onde se procura o gatilho. */
export function textoRecente(falas: { texto: string }[], quantas = 6): string {
  return falas
    .slice(-quantas)
    .map((f) => f.texto)
    .join('\n');
}

/**
 * Os tópicos que valem para o momento, do mais ligado à cena ao menos, dentro do orçamento.
 * `fator` encolhe ou estica o orçamento (o foco da cena usa isso: conversa de dia a dia
 * pede pouca lore, mistério pede muita).
 */
export function selecionarLore(topicos: TopicoDeLore[], recente: string, fator = 1): TopicoDeLore[] {
  if (!topicos.length) return [];
  const alvo = semAcento(recente);
  const ativos = topicos
    .map((t, i) => ({ t, i, pontos: t.gatilhos.filter((g) => contemTermo(alvo, g)).length + (contemTermo(alvo, t.titulo) ? 1 : 0) }))
    .filter((x) => x.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos || a.i - b.i);

  const orcamento = Math.max(0, Math.round(ORCAMENTO_DE_LORE * fator));
  const saida: TopicoDeLore[] = [];
  let usado = 0;
  for (const { t } of ativos) {
    const texto = t.texto.slice(0, TETO_POR_TOPICO);
    if (usado + texto.length > orcamento) continue; // um menor ainda pode caber
    saida.push({ ...t, texto });
    usado += texto.length;
    if (saida.length >= MAX_TOPICOS_ATIVOS) break;
  }
  return saida;
}
