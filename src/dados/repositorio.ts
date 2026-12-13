// Operações sobre os dados. Toda leitura e gravação do app passa por aqui.

import { adultActive } from '../adult/flag';
import { characterVisible } from '../adult/eligibility';
import { db } from './db';
import {
  completarEstado,
  completarPerfil,
  completarPersona,
  type PerfilDePersona,
  completarPersonagem,
  type Chapter,
  type Conversa,
  type EstadoDaConversa,
  type Memoria,
  type Mensagem,
  type Persona,
  type Personagem,
  type Secundario,
} from './tipos';

// ---------- personagens ----------

/**
 * The characters, in the order they were made. 9.0.0: only the ones of the mode on now (in the +18 mode
 * only written adults; outside it never a sheet that exists only for the mode). `all` skips that.
 */
export async function listarPersonagens(all = false): Promise<Personagem[]> {
  const list = (await db.personagens.orderBy('criadoEm').toArray()).map(completarPersonagem);
  if (all) return list;
  const adult = adultActive();
  return list.filter((p) => characterVisible(p, adult));
}

export async function obterPersonagem(id: number): Promise<Personagem | undefined> {
  const p = await db.personagens.get(id);
  return p ? completarPersonagem(p) : undefined;
}

export async function salvarPersonagem(p: Personagem): Promise<number> {
  return (await db.personagens.put(p)) as number;
}

/**
 * Apaga o personagem e tudo o que é dele: conversas, mensagens e memória. 8.0.0: sai também dos grupos
 * (elenco, presentes, relações e afinidade); as falas antigas dele lá ficam, com o nome guardado.
 */
export async function apagarPersonagem(id: number): Promise<void> {
  await db.transaction('rw', [db.personagens, db.conversas, db.mensagens, db.memorias, db.ajustes, db.chapters, db.groups], async () => {
    const name = (await db.personagens.get(id))?.nome ?? '';
    for (const g of await db.groups.toArray()) {
      if (!g.characterIds.includes(id) || g.id == null) continue;
      const key = String(id);
      const { [key]: _gone, ...affinity } = g.scene?.affinity ?? {};
      await db.groups.update(g.id, {
        characterIds: g.characterIds.filter((x) => x !== id),
        relations: (g.relations ?? []).filter((r) => r.a !== id && r.b !== id),
        scene: { presentIds: (g.scene?.presentIds ?? []).filter((x) => x !== id), affinity },
        departed: { ...(g.departed ?? {}), [key]: name },
        updatedAt: Date.now(),
      });
    }
    const conversas = await db.conversas.where('personagemId').equals(id).toArray();
    for (const c of conversas) {
      if (c.id == null) continue;
      await db.mensagens.where('conversaId').equals(c.id).delete();
      await db.chapters.where('conversaId').equals(c.id).delete();
    }
    await db.conversas.where('personagemId').equals(id).delete();
    await db.memorias.where('personagemId').equals(id).delete();
    await db.ajustes.delete(`memoria_marco_${id}`);
    await db.personagens.delete(id);
  });
}

// ---------- conversas e mensagens ----------

/**
 * A conversa mais recente com o personagem, ou uma nova com a primeira fala dele.
 * Os nomes {char} e {user} ficam como estão: quem mostra resolve na hora, para
 * trocar o nome da persona não deixar o histórico velho.
 */
export async function conversaDoPersonagem(personagem: Personagem, adult = adultActive()): Promise<Conversa> {
  const id = personagem.id;
  if (id == null) throw new Error('Personagem sem id: salve antes de conversar.');
  const existente = await conversasDe(id, adult);
  if (existente.length) return existente[0]!;
  return novaConversa(personagem, adult);
}

/** 9.0.0: a character's conversations of one mode (the +18 ones or the normal ones), newest first. */
async function conversasDe(personagemId: number, adult: boolean): Promise<Conversa[]> {
  return (await db.conversas.where('personagemId').equals(personagemId).reverse().sortBy('atualizadaEm')).filter((c) => !!c.adult === adult);
}

export async function ultimaConversaDe(personagemId: number, adult = adultActive()): Promise<Conversa | undefined> {
  return (await conversasDe(personagemId, adult))[0];
}

/** A new conversation. 9.0.0: a +18 one starts empty (the character writes the first message, already interested). */
export async function novaConversa(personagem: Personagem, adult = adultActive()): Promise<Conversa> {
  const id = personagem.id;
  if (id == null) throw new Error('Personagem sem id: salve antes de conversar.');
  const agora = Date.now();
  const conversa: Conversa = { personagemId: id, criadaEm: agora, atualizadaEm: agora, estado: completarEstado(undefined), ...(adult ? { adult: true } : {}) };
  conversa.id = (await db.conversas.add(conversa)) as number;
  if (!adult && personagem.primeiraMensagem.trim()) {
    await db.mensagens.add({ conversaId: conversa.id, papel: 'personagem', texto: personagem.primeiraMensagem.trim(), criadoEm: agora });
  }
  return conversa;
}

/**
 * Starts the story over: every conversation with the character goes away, and so does what she
 * learned about the person (it belonged to the old story). The sheet stays. Returns the new
 * conversation, already holding the opening.
 */
export async function restartStory(personagem: Personagem, adult = adultActive()): Promise<Conversa> {
  const id = personagem.id;
  if (id == null) throw new Error('Personagem sem id: salve antes de conversar.');
  // 9.0.0: only the story of the mode on now starts over; the other one stays as it is.
  await db.transaction('rw', [db.conversas, db.mensagens, db.memorias, db.ajustes, db.chapters], async () => {
    const mine = (await db.conversas.where('personagemId').equals(id).toArray()).filter((c) => !!c.adult === adult);
    for (const c of mine) {
      if (c.id == null) continue;
      await db.mensagens.where('conversaId').equals(c.id).delete();
      await db.chapters.where('conversaId').equals(c.id).delete();
      await db.conversas.delete(c.id);
    }
    await db.memorias.where('personagemId').equals(id).filter((m) => m.groupId == null && !!m.adult === adult).delete();
    await db.ajustes.delete(adult ? `memoria_marco_adulto_${id}` : `memoria_marco_${id}`);
  });
  return novaConversa(personagem, adult);
}

export async function obterConversa(id: number): Promise<Conversa | undefined> {
  return db.conversas.get(id);
}

/** O estado escondido da conversa, com o que faltar preenchido. */
export function estadoDe(conversa: Conversa): EstadoDaConversa {
  return completarEstado(conversa.estado);
}

export async function gravarEstado(conversaId: number, estado: EstadoDaConversa): Promise<void> {
  await db.conversas.update(conversaId, { estado });
}

export async function gravarSecundarios(conversaId: number, secundarios: Secundario[]): Promise<void> {
  await db.conversas.update(conversaId, { secundarios });
}

export async function listarMensagens(conversaId: number): Promise<Mensagem[]> {
  const todas = await db.mensagens.where('conversaId').equals(conversaId).toArray();
  // Mesmo instante (primeira fala e resposta rápida): o id decide.
  return todas.sort((a, b) => a.criadoEm - b.criadoEm || (a.id ?? 0) - (b.id ?? 0));
}

export async function adicionarMensagem(m: Omit<Mensagem, 'id'>): Promise<Mensagem> {
  const id = (await db.mensagens.add({ ...m })) as number;
  await db.conversas.update(m.conversaId, { atualizadaEm: m.criadoEm });
  return { ...m, id };
}

export async function atualizarMensagem(id: number, mudanca: Partial<Mensagem>): Promise<void> {
  await db.mensagens.update(id, mudanca);
}

export async function apagarMensagem(id: number): Promise<void> {
  const m = await db.mensagens.get(id);
  await db.mensagens.delete(id);
  if (m) await invalidateMemoryFrom(m.conversaId, id);
}

/** Apaga a mensagem e tudo o que veio depois dela na conversa. */
export async function apagarAPartirDe(conversaId: number, mensagemId: number): Promise<void> {
  const todas = await listarMensagens(conversaId);
  const i = todas.findIndex((m) => m.id === mensagemId);
  if (i < 0) return;
  const ids = todas.slice(i).map((m) => m.id!).filter((x) => x != null);
  await db.mensagens.bulkDelete(ids);
  await invalidateMemoryFrom(conversaId, mensagemId);
}

/** The messages of a conversation from `fromId` to `toId` (both included), in order. */
export async function messagesBetween(conversaId: number, fromId: number, toId: number): Promise<Mensagem[]> {
  const found = await db.mensagens.where(':id').between(fromId, toId, true, true).filter((m) => m.conversaId === conversaId).toArray();
  return found.sort((a, b) => a.criadoEm - b.criadoEm || (a.id ?? 0) - (b.id ?? 0));
}

/** The messages of a conversation after `afterId` (0 = all), in order, read through the index. */
export async function messagesAfter(conversaId: number, afterId: number): Promise<Mensagem[]> {
  const found = await db.mensagens.where('[conversaId+id]').between([conversaId, afterId + 1], [conversaId, Infinity], true, true).toArray();
  return found.sort((a, b) => a.criadoEm - b.criadoEm || (a.id ?? 0) - (b.id ?? 0));
}

/** The last message of a conversation, without reading the whole thing (long stories have thousands). */
export async function lastMessageOf(conversaId: number): Promise<Mensagem | undefined> {
  return db.mensagens.where('conversaId').equals(conversaId).last();
}

/** Whether the person wrote anything in the conversation (the opening alone does not count). */
export async function hasUserLine(conversaId: number): Promise<boolean> {
  return (await db.mensagens.where('[conversaId+papel]').equals([conversaId, 'usuario']).count()) > 0;
}

export async function countMessages(conversaId: number): Promise<number> {
  return db.mensagens.where('conversaId').equals(conversaId).count();
}

// ---------- long memory: chapters and parts (3.0.0) ----------

export async function listChapters(conversaId: number): Promise<Chapter[]> {
  const all = await db.chapters.where('conversaId').equals(conversaId).toArray();
  return all.sort((a, b) => a.level - b.level || a.index - b.index);
}

export async function addChapter(c: Omit<Chapter, 'id'>): Promise<Chapter> {
  const id = (await db.chapters.add({ ...c })) as number;
  return { ...c, id };
}

export async function updateChapter(id: number, change: Partial<Chapter>): Promise<void> {
  await db.chapters.update(id, change);
}

export async function saveStorySoFar(conversaId: number, storySoFar: string, storyParts: number, storyEdited = false): Promise<void> {
  await db.conversas.update(conversaId, { storySoFar, storyParts, storyEdited });
}

/**
 * Messages from `messageId` on were deleted or rewritten: every chapter and part that covers
 * them is out of date and goes away (the organizer writes them again). If a part went, the
 * story so far no longer matches and is marked for a rewrite.
 */
export async function invalidateMemoryFrom(conversaId: number, messageId: number): Promise<number> {
  const stale = (await db.chapters.where('conversaId').equals(conversaId).toArray()).filter((c) => c.toId >= messageId);
  if (!stale.length) return 0;
  await db.chapters.bulkDelete(stale.map((c) => c.id!).filter((x) => x != null));
  if (stale.some((c) => c.level === 1)) await db.conversas.update(conversaId, { storyParts: -1 });
  return stale.length;
}

// ---------- lines of the story (3.0.0) ----------

export interface StoryLine {
  conversa: Conversa;
  messages: number;
  last?: Mensagem;
}

/** Every line of the story with the character, the one in use first. */
export async function listLines(personagemId: number, adult = adultActive()): Promise<StoryLine[]> {
  const conversas = await conversasDe(personagemId, adult);
  const out: StoryLine[] = [];
  for (const c of conversas) {
    if (c.id == null) continue;
    out.push({ conversa: c, messages: await countMessages(c.id), last: await lastMessageOf(c.id) });
  }
  return out;
}

/** The chat always opens the most recently touched line: picking one touches it. */
export async function useLine(conversaId: number): Promise<void> {
  await db.conversas.update(conversaId, { atualizadaEm: Date.now() });
}

export async function renameLine(conversaId: number, title: string): Promise<void> {
  await db.conversas.update(conversaId, { title: title.trim() || undefined });
}

/** Deletes one line with its messages and chapters. The character and what she knows stay. */
export async function deleteLine(conversaId: number): Promise<void> {
  await db.transaction('rw', [db.conversas, db.mensagens, db.chapters, db.ajustes], async () => {
    await db.mensagens.where('conversaId').equals(conversaId).delete();
    await db.chapters.where('conversaId').equals(conversaId).delete();
    await db.ajustes.delete(`gasto:${conversaId}`);
    await db.conversas.delete(conversaId);
  });
}

/**
 * A new line of the story that shares everything up to `lastMessageId` (included) with
 * `source`, which stays untouched. Chapters that end inside the shared part come along with
 * the new message ids; the hidden state is the one right after the last shared message.
 */
export async function branchLine(source: Conversa, lastMessageId: number, title?: string): Promise<Conversa> {
  if (source.id == null) throw new Error('Conversa sem id.');
  const sourceId = source.id;
  return db.transaction('rw', [db.conversas, db.mensagens, db.chapters], async () => {
    const all = (await db.mensagens.where('conversaId').equals(sourceId).toArray()).sort((a, b) => a.criadoEm - b.criadoEm || (a.id ?? 0) - (b.id ?? 0));
    const cut = all.findIndex((m) => m.id === lastMessageId);
    if (cut < 0) throw new Error('Mensagem não encontrada nesta linha.');
    const shared = all.slice(0, cut + 1);
    const next = all.slice(cut + 1).find((m) => m.papel === 'personagem' && m.estadoAntes);
    const now = Date.now();
    const conversa: Conversa = {
      personagemId: source.personagemId,
      ...(source.groupId != null ? { groupId: source.groupId } : {}),
      ...(source.adult ? { adult: true } : {}),
      criadaEm: now,
      atualizadaEm: now,
      estado: completarEstado(next?.estadoAntes ?? source.estado),
      ...(source.secundarios !== undefined ? { secundarios: source.secundarios } : {}),
      title: title?.trim() || undefined,
      branchOf: sourceId,
      branchFrom: lastMessageId,
    };
    conversa.id = (await db.conversas.add(conversa)) as number;

    // One bulk write: a long story has thousands of messages to copy.
    const keys = (await db.mensagens.bulkAdd(
      shared.map(({ id: _id, ...rest }) => ({ ...rest, conversaId: conversa.id! })),
      { allKeys: true },
    )) as number[];
    const newIds = new Map<number, number>();
    shared.forEach((m, i) => {
      if (m.id != null && keys[i] != null) newIds.set(m.id, keys[i]!);
    });

    const chapters = (await db.chapters.where('conversaId').equals(sourceId).toArray()).filter((c) => c.toId <= lastMessageId);
    for (const c of chapters) {
      const from = newIds.get(c.fromId);
      const to = newIds.get(c.toId);
      if (from == null || to == null) continue;
      const { id: _old, ...rest } = c;
      await db.chapters.add({ ...rest, conversaId: conversa.id, fromId: from, toId: to });
    }
    const parts = chapters.filter((c) => c.level === 1).length;
    if (source.storySoFar && parts === source.storyParts) {
      conversa.storySoFar = source.storySoFar;
      conversa.storyParts = source.storyParts;
      conversa.storyEdited = source.storyEdited;
    } else if (parts > 0) conversa.storyParts = -1;
    await db.conversas.update(conversa.id, { storySoFar: conversa.storySoFar, storyParts: conversa.storyParts, storyEdited: conversa.storyEdited });
    return conversa;
  });
}

// ---------- memória ----------

/**
 * The memories of the one-to-one chat. A group's memories stay in that group (8.0.0) and never come here.
 * 9.0.0: the +18 conversation has its own (`adult`), and the two never mix.
 */
export async function listarMemorias(personagemId: number, adult = adultActive()): Promise<Memoria[]> {
  const todas = await db.memorias.where('personagemId').equals(personagemId).toArray();
  return todas.filter((m) => m.groupId == null && !!m.adult === adult).sort((a, b) => a.criadaEm - b.criadaEm);
}

/** 8.0.0: what one character remembers from one group chat, and only from it. */
export async function listGroupMemories(personagemId: number, groupId: number): Promise<Memoria[]> {
  const todas = await db.memorias.where('personagemId').equals(personagemId).toArray();
  return todas.filter((m) => m.groupId === groupId).sort((a, b) => a.criadaEm - b.criadaEm);
}

export async function adicionarMemoria(m: Omit<Memoria, 'id'>): Promise<number> {
  return (await db.memorias.add({ ...m })) as number;
}

export async function apagarMemoria(id: number): Promise<void> {
  await db.memorias.delete(id);
}

// ---------- ajustes (persona e contadores) ----------

export async function lerAjuste<T>(chave: string, padrao: T): Promise<T> {
  const a = await db.ajustes.get(chave);
  return a ? (a.valor as T) : padrao;
}

export async function gravarAjuste(chave: string, valor: unknown): Promise<void> {
  await db.ajustes.put({ chave, valor });
}

export async function apagarAjuste(chave: string): Promise<void> {
  await db.ajustes.delete(chave);
}

// ---------- perfis de persona ----------
//
// O usuário pode ter vários perfis ("eu de verdade", "eu nessa história"...), um ativo
// por vez. O que o chat lê é sempre o perfil ativo, por `lerPersona`.

export interface ArmazemDePerfis {
  ativo: string;
  lista: PerfilDePersona[];
}

const CHAVE_DOS_PERFIS = 'perfis';

function novoIdDePerfil(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/**
 * Lê os perfis. Na primeira vez (ou ao restaurar um backup de antes dos perfis) o primeiro
 * nasce da persona única das versões anteriores. Tudo numa transação, para duas leituras
 * seguidas não criarem dois perfis.
 */
export async function lerPerfis(): Promise<ArmazemDePerfis> {
  return db.transaction('rw', db.ajustes, async () => {
    const guardado = await lerAjuste<Partial<ArmazemDePerfis> | null>(CHAVE_DOS_PERFIS, null);
    const lista = (guardado?.lista ?? []).filter((p) => p && typeof p.id === 'string').map((p) => completarPerfil(p));
    if (lista.length) {
      const ativo = lista.some((p) => p.id === guardado?.ativo) ? (guardado!.ativo as string) : lista[0]!.id;
      return { ativo, lista };
    }
    const antiga = completarPersona(await lerAjuste<Partial<Persona>>('persona', {}));
    const perfil = completarPerfil({ ...antiga, id: novoIdDePerfil() });
    const armazem = { ativo: perfil.id, lista: [perfil] };
    await gravarAjuste(CHAVE_DOS_PERFIS, armazem);
    return armazem;
  });
}

export async function gravarPerfis(a: ArmazemDePerfis): Promise<void> {
  await gravarAjuste(CHAVE_DOS_PERFIS, a);
}

/** A persona do perfil ativo, que é a que o chat usa. */
export async function lerPersona(): Promise<Persona> {
  const a = await lerPerfis();
  const p = a.lista.find((x) => x.id === a.ativo) ?? a.lista[0]!;
  return completarPersona({ nome: p.nome, sobre: p.sobre, idade: p.idade, tracos: p.tracos, apelidos: p.apelidos, ...(p.gostos ? { gostos: p.gostos } : {}) });
}

/**
 * Uma cópia só de dados, sem nada reativo: o IndexedDB não aceita o objeto "proxy" do
 * estado do Svelte (DataCloneError), e as telas passam esse objeto direto.
 */
const copiaPlana = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Grava a persona no perfil ativo (o nome do perfil na lista não muda). */
export async function gravarPersona(p: Persona): Promise<void> {
  const limpa = completarPersona(copiaPlana(p));
  await db.transaction('rw', db.ajustes, async () => {
    const a = await lerPerfis();
    const lista = a.lista.map((x) => (x.id === a.ativo ? completarPerfil({ ...x, ...limpa, id: x.id, rotulo: x.rotulo }) : x));
    await gravarPerfis({ ativo: a.ativo, lista });
  });
}

export async function criarPerfil(rotulo: string, base?: Persona): Promise<string> {
  const id = novoIdDePerfil();
  const partida = base ? completarPersona(copiaPlana(base)) : completarPersona(undefined);
  await db.transaction('rw', db.ajustes, async () => {
    const a = await lerPerfis();
    const novo = completarPerfil({ ...partida, id, rotulo: rotulo.trim() || 'Novo perfil' });
    await gravarPerfis({ ativo: id, lista: [...a.lista, novo] });
  });
  return id;
}

export async function escolherPerfil(id: string): Promise<void> {
  await db.transaction('rw', db.ajustes, async () => {
    const a = await lerPerfis();
    if (a.lista.some((p) => p.id === id)) await gravarPerfis({ ...a, ativo: id });
  });
}

export async function renomearPerfil(id: string, rotulo: string): Promise<void> {
  await db.transaction('rw', db.ajustes, async () => {
    const a = await lerPerfis();
    const nome = rotulo.trim();
    if (!nome) return;
    await gravarPerfis({ ...a, lista: a.lista.map((p) => (p.id === id ? { ...p, rotulo: nome } : p)) });
  });
}

/** Apaga um perfil. O último não sai. Se era o ativo, o primeiro que sobrar assume. */
export async function apagarPerfil(id: string): Promise<boolean> {
  return db.transaction('rw', db.ajustes, async () => {
    const a = await lerPerfis();
    if (a.lista.length <= 1) return false;
    const lista = a.lista.filter((p) => p.id !== id);
    await gravarPerfis({ ativo: a.ativo === id ? lista[0]!.id : a.ativo, lista });
    return true;
  });
}
