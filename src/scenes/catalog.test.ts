// The default scenes (approved by the author on 12/12/2026): each one has to be playable with the characters it
// suggests, pass the word list, and keep its slots, roles and suggestions in agreement.
import 'fake-indexeddb/auto';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { completarPersona } from '../dados/tipos';
import { CATALOGO } from '../personagens/catalogo';
import { SCENE_CATALOG } from './catalog';
import { seedScenes } from './seed';
import { blockedIn, canPlay, effectiveRating, sceneShape } from './slots';

const people = CATALOGO.map((e) => e.ficha);
const byName = (n: string) => people.find((p) => p.nome === n);
const adult = completarPersona({ nome: 'Caio', idade: 25 });

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('cenas padrão', () => {
  it('são 20, com chaves únicas e uma sequência que aponta para quem existe', () => {
    expect(SCENE_CATALOG).toHaveLength(20);
    const keys = SCENE_CATALOG.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const c of SCENE_CATALOG) if (c.next) expect(keys).toContain(c.next);
  });

  for (const c of SCENE_CATALOG) {
    it(`${c.scene.title}: passa na lista, vagas batem e os sugeridos podem jogar`, () => {
      const s = c.scene;
      expect(blockedIn(s)).toEqual([]);
      expect(s.summary, 'o resumo aparece cru no cartão').not.toMatch(/[{}]/);
      expect(effectiveRating(s)).toBe(s.rating);
      const shape = sceneShape(s);
      for (const slot of shape.slots) {
        expect(s.roles[slot], `papel de ${slot}`).toBeTruthy();
        expect(s.suggested[slot]?.length, `sugerido de ${slot}`).toBeGreaterThan(0);
      }
      for (const f of shape.fields) expect(s.fieldExamples[f], `exemplo de {${f}}`).toBeTruthy();
      const keys = [...shape.slots, ...(shape.usesRest ? ['char'] : [])];
      expect(Object.keys(s.suggested).sort()).toEqual(keys.sort());
      const cast = Object.values(s.suggested).flat().map((n) => {
        const p = byName(n);
        expect(p, n).toBeTruthy();
        return p!;
      });
      expect(new Set(cast.map((p) => p.nome)).size).toBe(cast.length);
      expect(canPlay(s.rating, cast, adult).ok).toBe(true);
      expect(JSON.stringify(s)).not.toMatch(/[—–]/);
    });
  }

  it('toda cena padrão tem capa no app', () => {
    for (const c of SCENE_CATALOG) expect(fs.existsSync(path.join('public', 'capas', `${c.key}.webp`)), c.key).toBe(true);
  });

  it('a semeadura põe as 20 e liga a parte 2 na parte 1', async () => {
    expect(await seedScenes(SCENE_CATALOG, async () => null)).toBe(20);
    const all = await db.scenes.toArray();
    const one = all.find((s) => s.catalogKey === 'naufragio-em-kerys')!;
    const two = all.find((s) => s.catalogKey === 'a-noite-da-lua-cheia')!;
    expect(one.nextId).toBe(two.id);
    expect(await seedScenes(SCENE_CATALOG, async () => null)).toBe(0);
  });
});
