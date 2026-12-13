// Scenes (8.1.0): the library of reusable scripts. Each play of a scene is a group with `play` set
// (dados/groups.ts), so deleting a scene also deletes its plays, with their lines and memory.

import { adultActive } from '../adult/flag';
import { sceneEligible } from '../adult/eligibility';
import { db } from './db';
import { deleteGroup, listGroups } from './groups';
import { completeScene, type Group, type Scene } from './tipos';

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** 9.0.0: only the scenes of the mode on now (the +18 library or the normal one); `mode` 'all' skips that. */
export async function listScenes(mode: boolean | 'all' = adultActive()): Promise<Scene[]> {
  const list = (await db.scenes.orderBy('updatedAt').reverse().toArray()).map(completeScene);
  if (mode === 'all') return list;
  return list.filter((s) => !!s.adult === mode && (!mode || sceneEligible(s)));
}

export async function getScene(id: number): Promise<Scene | undefined> {
  const s = await db.scenes.get(id);
  return s ? completeScene(s) : undefined;
}

export async function saveScene(s: Scene): Promise<number> {
  const now = Date.now();
  // 9.0.0: a scene made while the +18 mode is on is a +18 scene.
  const adult = s.adult ?? (s.id == null && adultActive());
  return (await db.scenes.put(completeScene(plain({ ...s, ...(adult ? { adult: true } : {}), createdAt: s.createdAt || now, updatedAt: now })))) as number;
}

/** A copy the person can edit (a default scene is never edited, only copied). */
export async function duplicateScene(id: number): Promise<number | null> {
  const s = await getScene(id);
  if (!s) return null;
  const { id: _id, catalogKey: _key, ...rest } = s;
  return saveScene({ ...rest, title: `${s.title} (cópia)`, favorite: false, createdAt: 0, updatedAt: 0 });
}

export async function setFavorite(id: number, favorite: boolean): Promise<void> {
  await db.scenes.update(id, { favorite });
}

/** Every play of this scene, newest first. */
export async function playsOf(sceneId: number): Promise<Group[]> {
  return (await listGroups(true, 'all')).filter((g) => g.play?.sceneId === sceneId);
}

/** Deletes the scene and every play of it. Scenes that pointed to it as the next one lose the link. */
export async function deleteScene(id: number): Promise<void> {
  for (const g of await playsOf(id)) if (g.id != null) await deleteGroup(g.id);
  await db.transaction('rw', [db.scenes], async () => {
    for (const s of await db.scenes.toArray()) if (s.nextId === id && s.id != null) await db.scenes.update(s.id, { nextId: null });
    await db.scenes.delete(id);
  });
}

/** The scenes that come before this one in a sequence (to avoid loops when linking). */
export async function chainBefore(id: number): Promise<number[]> {
  const all = await db.scenes.toArray();
  const out: number[] = [];
  let at = id;
  for (let i = 0; i < 50; i++) {
    const prev = all.find((s) => s.nextId === at);
    if (!prev?.id || out.includes(prev.id)) break;
    out.push(prev.id);
    at = prev.id;
  }
  return out;
}
