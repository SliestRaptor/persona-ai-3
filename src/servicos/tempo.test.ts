import { describe, expect, it } from 'vitest';
import { quandoFoi, saudacao } from './tempo';

describe('saudacao', () => {
  it('cobre o dia', () => {
    const h = (n: number) => saudacao(new Date(2026, 9, 28, n));
    expect([h(4), h(5), h(11), h(12), h(17), h(18), h(23), h(0)]).toEqual(['Boa noite', 'Bom dia', 'Bom dia', 'Boa tarde', 'Boa tarde', 'Boa noite', 'Boa noite', 'Boa noite']);
  });
});

describe('quandoFoi', () => {
  const agora = new Date(2026, 9, 28, 12, 0).getTime();
  const antes = (ms: number) => agora - ms;
  it('minutos, horas, ontem e dias', () => {
    expect(quandoFoi(antes(20_000), agora)).toBe('agora');
    expect(quandoFoi(antes(5 * 60_000), agora)).toBe('há 5 min');
    expect(quandoFoi(antes(3 * 3_600_000), agora)).toBe('há 3 h');
    expect(quandoFoi(antes(30 * 3_600_000), agora)).toBe('ontem');
    expect(quandoFoi(antes(4 * 86_400_000), agora)).toBe('há 4 dias');
  });
  it('depois de uma semana mostra a data', () => {
    expect(quandoFoi(antes(10 * 86_400_000), agora)).toMatch(/^\d{2}\/\d{2}$/);
  });
});
