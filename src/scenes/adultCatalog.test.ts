// 9.0.0: the default scenes of the +18 mode (approved by the author on 13/12/2026): same checks as the 20
// normal ones, plus the closed age lock of the mode (everyone suggested is a written adult, the scene is
// eligible) and the separate seeding, which marks them as +18 and never mixes them with the normal ones.
import 'fake-indexeddb/auto';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { completarPersona, completarPersonagem, type Personagem } from '../dados/tipos';
import { CATALOGO } from '../personagens/catalogo';
import { characterEligible, sceneEligible } from '../adult/eligibility';
import { ADULT_SCENE_CATALOG } from './adultCatalog';
import { SCENE_CATALOG } from './catalog';
import { seedAdultScenes, seedScenes } from './seed';
import { blockedIn, canPlay, sceneShape } from './slots';

const people = CATALOGO.map((e) => e.ficha);
const byName = (n: string) => people.find((p) => p.nome === n);
const adult = completarPersona({ nome: 'Caio', idade: 25 });

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('cenas padrão do modo +18', () => {
  it('são 12, com chaves únicas que não batem com as cenas normais', () => {
    expect(ADULT_SCENE_CATALOG).toHaveLength(12);
    const keys = ADULT_SCENE_CATALOG.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    const normal = new Set(SCENE_CATALOG.map((c) => c.key));
    for (const k of keys) expect(normal.has(k), k).toBe(false);
  });

  for (const c of ADULT_SCENE_CATALOG) {
    it(`${c.scene.title}: passa na lista do modo, vagas batem e os sugeridos entram no modo`, () => {
      const s = c.scene;
      expect(s.rating).toBe('sensual');
      expect(blockedIn(s)).toEqual([]);
      expect(sceneEligible(s)).toBe(true);
      expect(s.summary, 'o resumo aparece cru no cartão').not.toMatch(/[{}]/);
      const shape = sceneShape(s);
      for (const slot of shape.slots) {
        expect(s.roles[slot], `papel de ${slot}`).toBeTruthy();
        expect(s.suggested[slot]?.length, `sugerido de ${slot}`).toBeGreaterThan(0);
      }
      const keys = [...shape.slots, ...(shape.usesRest ? ['char'] : [])];
      expect(Object.keys(s.suggested).sort()).toEqual(keys.sort());
      const cast = Object.values(s.suggested).flat().map((n) => {
        const p = byName(n);
        expect(p, n).toBeTruthy();
        return p!;
      });
      for (const p of cast) expect(characterEligible({ ...completarPersonagem(p), id: 1 } as Personagem), p.nome).toBe(true);
      expect(canPlay(s.rating, cast, adult).ok).toBe(true);
      expect(JSON.stringify(s)).not.toMatch(/[—–]/);
    });
  }

  it('toda cena padrão do modo tem capa no app', () => {
    for (const c of ADULT_SCENE_CATALOG) expect(fs.existsSync(path.join('public', 'capas', `${c.key}.webp`)), c.key).toBe(true);
  });

  it('a semeadura é separada: as 12 entram marcadas como +18 e as normais não se misturam', async () => {
    expect(await seedAdultScenes(ADULT_SCENE_CATALOG, async () => null)).toBe(12);
    expect(await seedScenes(SCENE_CATALOG, async () => null)).toBe(20);
    const all = await db.scenes.toArray();
    expect(all.filter((s) => s.adult)).toHaveLength(12);
    expect(all.filter((s) => !s.adult)).toHaveLength(20);
    expect(await seedAdultScenes(ADULT_SCENE_CATALOG, async () => null)).toBe(0);
  });
});
