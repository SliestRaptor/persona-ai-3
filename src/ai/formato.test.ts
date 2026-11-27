import { describe, expect, it } from 'vitest';
import { segmentos } from './formato';

describe('segmentos', () => {
  it('separa ação, fala e pensamento', () => {
    expect(segmentos('*sorri* Oi (nervoso) tudo bem?')).toEqual([
      { tipo: 'acao', texto: 'sorri' },
      { tipo: 'fala', texto: ' Oi ' },
      { tipo: 'pensamento', texto: '(nervoso)' },
      { tipo: 'fala', texto: ' tudo bem?' },
    ]);
  });
  it('asterisco solto e parêntese sem par ficam como fala', () => {
    expect(segmentos('2 * 3 e (aberto')).toEqual([{ tipo: 'fala', texto: '2 * 3 e (aberto' }]);
  });
  it('texto vazio não gera segmento', () => {
    expect(segmentos('')).toEqual([]);
  });
});
