// Comparar texto em português sem se enganar com acento, caixa e pedaços de palavra.

export const semAcento = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * O termo aparece como palavra (ou expressão) inteira? Fronteira por letra e número, e não
 * por `\b`: o `\b` do JavaScript não trata acento como letra, e sem fronteira um nome curto
 * como "Ren" casaria dentro de "correndo". `textoNormalizado` já vem sem acento e em minúsculas.
 */
export function contemTermo(textoNormalizado: string, termo: string): boolean {
  const t = semAcento(termo).trim();
  if (!t) return false;
  const escapado = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapado}(?![\\p{L}\\p{N}])`, 'u').test(textoNormalizado);
}
