// 8.1.0: puts the default scenes in the library once. A key in the ledger is never seeded again, so a
// default scene the person deleted stays deleted. Covers come from public/capas/<key>.webp.

import { db } from '../dados/db';
import { completeScene } from '../dados/tipos';
import { SCENE_CATALOG, type CatalogScene } from './catalog';
import { ADULT_SCENE_CATALOG } from './adultCatalog';

const LEDGER = 'cenas-semeadas';
/** 9.0.0: the +18 default scenes have their own ledger (seeded only once the mode is turned on). */
const ADULT_LEDGER = 'cenas-adultas-semeadas';

export async function loadCoverFromApp(key: string): Promise<string | null> {
  try {
    const r = await fetch(new URL(`capas/${key}.webp`, document.baseURI));
    if (!r.ok) return null;
    const blob = await r.blob();
    if (!blob.type.startsWith('image/')) return null;
    return await new Promise<string | null>((ok) => {
      const reader = new FileReader();
      reader.onload = () => ok(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => ok(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** 9.0.0: the +18 default scenes, marked +18. */
export function seedAdultScenes(catalog: CatalogScene[] = ADULT_SCENE_CATALOG, loadCover: (key: string) => Promise<string | null> = loadCoverFromApp): Promise<number> {
  return seedScenes(catalog, loadCover, ADULT_LEDGER, true);
}

export async function seedScenes(catalog: CatalogScene[] = SCENE_CATALOG, loadCover: (key: string) => Promise<string | null> = loadCoverFromApp, LEDGER_KEY = LEDGER, adult = false): Promise<number> {
  const LEDGER = LEDGER_KEY;
  const done = ((await db.ajustes.get(LEDGER))?.valor as string[] | undefined) ?? [];
  const fresh = catalog.filter((c) => !done.includes(c.key));
  if (!fresh.length) return 0;
  const covers = new Map<string, string | null>();
  for (const c of fresh) covers.set(c.key, await loadCover(c.key));
  return db.transaction('rw', [db.scenes, db.ajustes], async () => {
    const now = ((await db.ajustes.get(LEDGER))?.valor as string[] | undefined) ?? [];
    const todo = catalog.filter((c) => !now.includes(c.key));
    const all = await db.scenes.toArray();
    const ids = new Map<string, number>(all.filter((s) => s.catalogKey && s.id != null).map((s) => [s.catalogKey!, s.id!]));
    let made = 0;
    const t = Date.now();
    for (const c of todo) {
      if (ids.has(c.key)) continue;
      // Older first, so the newest default sits at the top of the list in catalog order.
      const id = (await db.scenes.add(completeScene({ ...c.scene, catalogKey: c.key, cover: covers.get(c.key) ?? null, createdAt: t - made, updatedAt: t - made, ...(adult ? { adult: true } : {}) }))) as number;
      ids.set(c.key, id);
      made++;
    }
    // Sequences: link by key, only scenes that exist now.
    for (const c of catalog) {
      if (!c.next || !ids.has(c.key) || !ids.has(c.next)) continue;
      const s = await db.scenes.get(ids.get(c.key)!);
      if (s && s.nextId == null && todo.some((x) => x.key === c.key)) await db.scenes.update(s.id!, { nextId: ids.get(c.next)! });
    }
    await db.ajustes.put({ chave: LEDGER, valor: [...new Set([...now, ...todo.map((c) => c.key)])] });
    return made;
  });
}
