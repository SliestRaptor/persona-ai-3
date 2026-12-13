// Group chats (8.0.0): the groups themselves and their lines of the story.
// A group's line is a normal conversation (personagemId 0, groupId set), so messages, chapters,
// branching and the spending meter work the same as in a chat with one character.

import { adultActive } from '../adult/flag';
import { groupEligible, isAdultAge } from '../adult/eligibility';
import { db } from './db';
import { lastMessageOf, hasUserLine, lerPerfis } from './repositorio';
import { completarPersona, completarPersonagem, completeGroup, MIN_GROUP, MIN_SCENE_CAST, type Conversa, type Group, type Mensagem, type Persona } from './tipos';

/** A plain copy: IndexedDB refuses Svelte's reactive proxies (DataCloneError). */
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/**
 * The groups the person made. 8.1.0: plays of a scene are groups too, and only come with `withScenes`.
 * 9.0.0: only the groups of the mode on now; a +18 group shows only while every member is a written adult.
 * `mode` 'all' skips that (deleting a character, for one).
 */
export async function listGroups(withScenes = false, mode: boolean | 'all' = adultActive()): Promise<Group[]> {
  const list = (await db.groups.orderBy('updatedAt').reverse().toArray()).map(completeGroup).filter((g) => withScenes || !g.play);
  if (mode === 'all') return list;
  const same = list.filter((g) => !!g.adult === mode);
  if (!mode) return same;
  const cast = (await db.personagens.toArray()).map(completarPersonagem);
  return same.filter((g) => groupEligible(g, cast) && (!g.play || (g.play.extras ?? []).every((e) => isAdultAge(e.age))));
}

export async function getGroup(id: number): Promise<Group | undefined> {
  const g = await db.groups.get(id);
  return g ? completeGroup(g) : undefined;
}

export async function saveGroup(g: Group): Promise<number> {
  const now = Date.now();
  // 9.0.0: a group made while the +18 mode is on is a +18 group.
  const adult = g.adult ?? (g.id == null && adultActive());
  const clean = completeGroup(plain({ ...g, ...(adult ? { adult: true } : {}), createdAt: g.createdAt || now, updatedAt: now }));
  return (await db.groups.put(clean)) as number;
}

/** A group with fewer than two characters left (someone was deleted) can be read, not continued. A scene needs one. */
export function isReadOnly(g: Group): boolean {
  return g.characterIds.length < (g.play ? MIN_SCENE_CAST : MIN_GROUP);
}

/** Deletes the group with every line, message, chapter, memory and spending record of it. The characters stay. */
export async function deleteGroup(id: number): Promise<void> {
  await db.transaction('rw', [db.groups, db.conversas, db.mensagens, db.chapters, db.ajustes, db.memorias], async () => {
    await db.memorias.filter((m) => m.groupId === id).delete();
    for (const c of await db.conversas.where('groupId').equals(id).toArray()) {
      if (c.id == null) continue;
      await db.mensagens.where('conversaId').equals(c.id).delete();
      await db.chapters.where('conversaId').equals(c.id).delete();
      await db.ajustes.delete(`gasto:${c.id}`);
    }
    await db.conversas.where('groupId').equals(id).delete();
    await db.groups.delete(id);
  });
}

/** The groups a character is in (to warn before deleting the character). */
export async function groupsWith(characterId: number): Promise<Group[]> {
  return (await listGroups(true, 'all')).filter((g) => g.characterIds.includes(characterId));
}

/** The line in use: the most recently touched one, or a new empty one. */
export async function groupConversation(groupId: number): Promise<Conversa> {
  const last = await db.conversas.where('groupId').equals(groupId).reverse().sortBy('atualizadaEm');
  if (last[0]) return last[0];
  return newGroupLine(groupId);
}

export async function newGroupLine(groupId: number, title?: string): Promise<Conversa> {
  const now = Date.now();
  const c: Conversa = { personagemId: 0, groupId, criadaEm: now, atualizadaEm: now, ...(title ? { title } : {}) };
  c.id = (await db.conversas.add(c)) as number;
  return c;
}

export async function groupLines(groupId: number): Promise<Conversa[]> {
  return db.conversas.where('groupId').equals(groupId).reverse().sortBy('atualizadaEm');
}

/** The persona the group uses: its own profile, or the active one. Gender included. */
export async function personaForGroup(g: Group): Promise<Persona> {
  const a = await lerPerfis();
  const p = a.lista.find((x) => x.id === (g.profileId || a.ativo)) ?? a.lista.find((x) => x.id === a.ativo) ?? a.lista[0]!;
  return completarPersona({ nome: p.nome, sobre: p.sobre, idade: p.idade, genero: p.genero, tracos: p.tracos, apelidos: p.apelidos, ...(p.gostos ? { gostos: p.gostos } : {}) });
}

export interface RecentGroup {
  group: Group;
  last?: Mensagem;
  when: number;
}

/** Groups with their newest line, for the home list (a group shows even before the person writes). */
export async function recentGroups(): Promise<RecentGroup[]> {
  const out: RecentGroup[] = [];
  for (const g of await listGroups()) {
    if (g.id == null) continue;
    const lines = await groupLines(g.id);
    const c = lines[0];
    const last = c?.id != null ? await lastMessageOf(c.id) : undefined;
    const wrote = c?.id != null ? await hasUserLine(c.id) : false;
    out.push({ group: g, last, when: wrote && last ? last.criadoEm : g.updatedAt });
  }
  return out.sort((a, b) => b.when - a.when);
}
