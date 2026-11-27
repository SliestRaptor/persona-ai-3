import { describe, expect, it } from 'vitest';
import { backdropFor, lightOf, mix } from './backdrop';

const empty = { sceneAmbient: '', sceneLight: '', sceneMood: '', sceneEffect: '', hora: '' } as const;
const noon = new Date(2026, 10, 6, 12, 0);
const midnight = new Date(2026, 10, 6, 0, 30);
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
};

describe('dynamic background', () => {
  it('a tavern is warm: brown base and amber glow', () => {
    const b = backdropFor({ ...empty, sceneAmbient: 'quente', sceneLight: 'dia' }, [], 'escuro', noon);
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(b.glow.slice(i, i + 2), 16));
    expect(r!).toBeGreaterThan(g!);
    expect(g!).toBeGreaterThan(bl!);
  });

  it('night darkens the scene and day does not', () => {
    expect(backdropFor({ ...empty, sceneAmbient: 'cidade', sceneLight: 'noite' }, [], 'escuro', noon).dim).toBeGreaterThan(0.3);
    expect(backdropFor({ ...empty, sceneAmbient: 'cidade', sceneLight: 'dia' }, [], 'escuro', noon).dim).toBe(0);
  });

  it('without a light tag the story clock decides, then the device clock', () => {
    expect(lightOf('', '22:10', noon)).toBe('noite');
    expect(lightOf('', '', midnight)).toBe('noite');
    expect(lightOf('', '', noon)).toBe('dia');
    expect(lightOf('entardecer', '22:10', noon)).toBe('entardecer');
  });

  it('a romantic scene washes the place in wine red, an intimate one more so', () => {
    const romance = backdropFor({ ...empty, sceneMood: 'romantico' }, [], 'escuro', noon);
    const intimate = backdropFor({ ...empty, sceneMood: 'intimo' }, [], 'escuro', noon);
    expect(romance.tint).toBe('#8c1d3f');
    expect(intimate.tintStrength).toBeGreaterThan(romance.tintStrength);
  });

  it('the genre sets the mood until the AI tags one', () => {
    expect(backdropFor(empty, ['horror'], 'escuro', noon).tintStrength).toBeGreaterThan(0.4);
    expect(backdropFor({ ...empty, sceneMood: 'calmo' }, ['horror'], 'escuro', noon).tintStrength).toBe(0);
  });

  it('the light theme keeps the same hue but stays light, so text keeps its contrast', () => {
    const dark = backdropFor({ ...empty, sceneAmbient: 'natureza', sceneLight: 'noite' }, [], 'escuro', noon);
    const light = backdropFor({ ...empty, sceneAmbient: 'natureza', sceneLight: 'noite' }, [], 'claro', noon);
    expect(lum(light.top)).toBeGreaterThan(200);
    expect(lum(light.bottom)).toBeGreaterThan(200);
    expect(light.dim).toBeLessThan(dark.dim);
  });

  it('the effect comes from the tag and "nenhum" means none', () => {
    expect(backdropFor({ ...empty, sceneEffect: 'chuva' }, [], 'escuro', noon).effect).toBe('chuva');
    expect(backdropFor({ ...empty, sceneEffect: 'nenhum' }, [], 'escuro', noon).effect).toBe('nenhum');
    expect(backdropFor(empty, [], 'escuro', noon).effect).toBe('nenhum');
  });

  it('every place has a second colour for the patches, and romance pulls it toward wine red', () => {
    const calm = backdropFor({ ...empty, sceneAmbient: 'cidade', sceneLight: 'dia' }, [], 'escuro', noon);
    const romantic = backdropFor({ ...empty, sceneAmbient: 'cidade', sceneLight: 'dia', sceneMood: 'romantico' }, [], 'escuro', noon);
    expect(calm.spot).toMatch(/^#[0-9a-f]{6}$/);
    expect(calm.spot).not.toBe(calm.glow);
    const red = (h: string) => parseInt(h.slice(1, 3), 16);
    expect(red(romantic.spot)).toBeGreaterThan(red(calm.spot));
  });

  it('mix blends two colours', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});
