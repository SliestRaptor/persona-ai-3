import { beforeEach, describe, expect, it } from 'vitest';
import { markTourSeen, placeBalloon, resetTours, tourFor, TOURS, toursSeen } from './tour';

// A small localStorage for the Node test environment.
const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  },
});

describe('guia do app (6.4.0)', () => {
  beforeEach(() => store.clear());

  it('cada tela tem o seu guia, e o do início vem sempre primeiro', () => {
    expect(tourFor('lista')).toBe('inicio');
    expect(tourFor('chat')).toBeNull();
    expect(tourFor('novo')).toBeNull();
    markTourSeen('inicio');
    expect(tourFor('chat')).toBe('chat');
    expect(tourFor('novo')).toBe('editor');
    expect(tourFor('config')).toBeNull();
    expect(tourFor('bemvindo')).toBeNull();
  });

  it('cada guia aparece uma vez só, e "ver de novo" traz todos de volta', () => {
    for (const id of ['inicio', 'chat', 'editor'] as const) markTourSeen(id);
    expect(toursSeen().sort()).toEqual(['chat', 'editor', 'inicio']);
    expect(tourFor('lista')).toBeNull();
    expect(tourFor('chat')).toBeNull();
    resetTours();
    expect(tourFor('lista')).toBe('inicio');
  });

  it('a chave começa com pai3_, então "Apagar todos os dados" leva junto', () => {
    markTourSeen('inicio');
    expect([...store.keys()]).toEqual(['pai3_tours_vistos']);
  });

  it('lixo guardado não quebra nada', () => {
    store.set('pai3_tours_vistos', '{não é json');
    expect(toursSeen()).toEqual([]);
    store.set('pai3_tours_vistos', JSON.stringify(['inicio', 'qualquer', 3]));
    expect(toursSeen()).toEqual(['inicio']);
  });

  it('todo passo tem título e texto, e nenhum texto tem travessão', () => {
    for (const steps of Object.values(TOURS)) {
      expect(steps.length).toBeGreaterThan(2);
      for (const s of steps) {
        expect(s.title.trim()).not.toBe('');
        expect(s.text.trim()).not.toBe('');
        expect(`${s.title} ${s.text}`).not.toMatch(/[—–]/);
      }
    }
  });

  it('o balão vai à direita do alvo; sem espaço, embaixo; sem espaço, em cima; e nunca sai da tela', () => {
    const b = { width: 340, height: 180 };
    const wide = { width: 1440, height: 900 };
    const phone = { width: 390, height: 844 };
    const box = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height });
    expect(placeBalloon(box(100, 300, 200, 60), b, wide).side).toBe('direita');
    expect(placeBalloon(box(20, 100, 350, 60), b, phone).side).toBe('baixo');
    const up = placeBalloon(box(20, 760, 350, 60), b, phone);
    expect(up.side).toBe('cima');
    for (const p of [up, placeBalloon(box(300, 10, 80, 40), b, phone), placeBalloon(box(1400, 880, 30, 20), b, wide)]) {
      expect(p.x).toBeGreaterThanOrEqual(12);
      expect(p.y).toBeGreaterThanOrEqual(12);
    }
    const right = placeBalloon(box(20, 760, 350, 60), b, phone);
    expect(right.x + b.width).toBeLessThanOrEqual(phone.width - 12);
  });
});
