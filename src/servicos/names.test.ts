import { describe, expect, it } from 'vitest';
import { GENRES, NO_PHONE_GENRES, phoneAllowed } from './genres';
import { NAME_STYLES, genderOf, randomName, styleForGenres } from './names';

describe('random names', () => {
  it('reads the free-text gender field', () => {
    expect(genderOf('Feminino')).toBe('f');
    expect(genderOf('mulher trans')).toBe('f');
    expect(genderOf('ela/dela')).toBe('f');
    expect(genderOf('Masculino')).toBe('m');
    expect(genderOf('rapaz')).toBe('m');
    expect(genderOf('')).toBe('any');
    expect(genderOf('não-binário')).toBe('any');
  });

  it('follows the genres, modern when none says anything', () => {
    expect(styleForGenres(['fantasy', 'action'])).toBe('fantasy');
    expect(styleForGenres(['comedy', 'cyberpunk'])).toBe('future');
    expect(styleForGenres(['royalty'])).toBe('classic');
    expect(styleForGenres(['slice'])).toBe('modern');
    expect(styleForGenres([])).toBe('modern');
  });

  it('gives a first name and a surname, never the current one, in every style', () => {
    for (const s of NAME_STYLES) {
      for (let i = 0; i < 40; i++) {
        const n = randomName(s.id, 'any');
        expect(n.split(' ').length, n).toBeGreaterThanOrEqual(2);
        expect(n.length, n).toBeLessThanOrEqual(40);
        expect(randomName(s.id, 'f', n)).not.toBe(n);
      }
    }
  });

  it('the gender picks the list', () => {
    const always0 = () => 0;
    expect(randomName('modern', 'f', '', always0).startsWith('Lívia')).toBe(true);
    expect(randomName('modern', 'm', '', always0).startsWith('Caio')).toBe(true);
  });
});

describe('genres from 1.9.0', () => {
  it('there are 22 genres with unique ids and names', () => {
    expect(GENRES.length).toBe(22);
    expect(new Set(GENRES.map((g) => g.id)).size).toBe(22);
    expect(new Set(GENRES.map((g) => g.name)).size).toBe(22);
  });

  it('worlds without phones start with phone messages off', () => {
    for (const id of ['steampunk', 'isekai', 'royalty', 'pirates', 'western', 'mythology'] as const) {
      expect(NO_PHONE_GENRES).toContain(id);
      expect(phoneAllowed({ genres: [id] })).toBe(false);
    }
    for (const id of ['cyberpunk', 'crime', 'sports', 'workplace'] as const) expect(phoneAllowed({ genres: [id] })).toBe(true);
  });
});
