// The conversations the person actually took part in, newest first. Shared by the home feed
// and the desktop side navigation.

import { adultActive } from '../adult/flag';
import { stripAudioTags } from '../ai/formato';
import { dividirEmPartes } from '../ai/blocos';
import { db } from './db';
import { hasUserLine, lastMessageOf, listarPersonagens, ultimaConversaDe } from './repositorio';
import type { Personagem } from './tipos';

export interface RecentChat {
  personagem: Personagem;
  /** The last line of the conversation, flattened and cut to fit one or two lines. */
  preview: string;
  when: number;
}

export function previewOf(text: string, max = 90): string {
  const flat = dividirEmPartes(stripAudioTags(text))
    .map((p) => p.texto)
    .join(' ')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 3)}...` : flat;
}

/** How many lines the person wrote to each character, across every conversation (for the Top 10). */
export async function countUserLines(characters: Personagem[]): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  for (const p of characters) {
    if (p.id == null) continue;
    let total = 0;
    // 9.0.0: only the conversations of the mode that is on count.
    for (const c of (await db.conversas.where('personagemId').equals(p.id).toArray()).filter((x) => !!x.adult === adultActive())) {
      // Counted by the index: a long story has thousands of messages, and reading them all froze the home screen.
      if (c.id != null) total += await db.mensagens.where('[conversaId+papel]').equals([c.id, 'usuario']).count();
    }
    if (total) out.set(p.id, total);
  }
  return out;
}

/** A conversation counts once the person wrote in it: the character's opening alone does not. */
export async function listRecentChats(userName: string, characters?: Personagem[]): Promise<RecentChat[]> {
  const all = characters ?? (await listarPersonagens());
  const found: RecentChat[] = [];
  for (const p of all) {
    if (p.id == null) continue;
    const conversa = await ultimaConversaDe(p.id);
    if (conversa?.id == null) continue;
    // A long story has thousands of messages: read only the last one and whether the person wrote.
    const last = await lastMessageOf(conversa.id);
    if (!last || !(await hasUserLine(conversa.id))) continue;
    const text = last.texto.replace(/\{char\}/gi, p.nome).replace(/\{user\}/gi, userName || 'você');
    found.push({ personagem: p, preview: previewOf(text), when: last.criadoEm });
  }
  return found.sort((a, b) => b.when - a.when);
}
