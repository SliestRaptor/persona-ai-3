import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { listRecentChats } from './recent';
import { adicionarMemoria, adicionarMensagem, conversaDoPersonagem, gravarAjuste, listarMemorias, listarMensagens, obterPersonagem, restartStory } from './repositorio';
import { completarPersonagem, type Personagem } from './tipos';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function character(nome: string, primeiraMensagem = '*abre a porta* Oi, {user}.'): Promise<Personagem> {
  const id = (await db.personagens.add(completarPersonagem({ nome, primeiraMensagem, origem: 'usuario', criadoEm: 1 }))) as number;
  return (await obterPersonagem(id))!;
}

describe('restartStory', () => {
  it('wipes the conversations and what she knew, keeps the sheet, and opens again', async () => {
    const p = await character('Ines');
    const old = await conversaDoPersonagem(p);
    await adicionarMensagem({ conversaId: old.id!, papel: 'usuario', texto: 'Oi.', criadoEm: 2 });
    await adicionarMemoria({ personagemId: p.id!, texto: 'Gosta de chuva.', criadaEm: 3, origem: 'ia' });
    await gravarAjuste(`memoria_marco_${p.id}`, 8);

    const fresh = await restartStory(p);

    expect(fresh.id).not.toBe(old.id);
    expect(await db.conversas.where('personagemId').equals(p.id!).count()).toBe(1);
    expect(await db.mensagens.where('conversaId').equals(old.id!).count()).toBe(0);
    expect((await listarMensagens(fresh.id!)).map((m) => m.texto)).toEqual(['*abre a porta* Oi, {user}.']);
    expect(await listarMemorias(p.id!)).toEqual([]);
    expect(await db.ajustes.get(`memoria_marco_${p.id}`)).toBeUndefined();
    expect((await obterPersonagem(p.id!))!.nome).toBe('Ines');
  });

  it('leaves every other character alone', async () => {
    const a = await character('Ines');
    const b = await character('Oriel');
    const conversaB = await conversaDoPersonagem(b);
    await adicionarMensagem({ conversaId: conversaB.id!, papel: 'usuario', texto: 'Oi, Oriel.', criadoEm: 2 });
    await adicionarMemoria({ personagemId: b.id!, texto: 'Trabalha cedo.', criadaEm: 3, origem: 'ia' });
    await restartStory(a);
    expect(await listarMensagens(conversaB.id!)).toHaveLength(2);
    expect(await listarMemorias(b.id!)).toHaveLength(1);
  });
});

describe('listRecentChats', () => {
  it('counts only conversations the person wrote in, newest first, with names filled in', async () => {
    const a = await character('Ines');
    const b = await character('Oriel');
    await character('Sem conversa');
    const ca = await conversaDoPersonagem(a);
    const cb = await conversaDoPersonagem(b);
    await adicionarMensagem({ conversaId: ca.id!, papel: 'usuario', texto: 'Oi, {char}.', criadoEm: Date.now() + 1000 });
    await adicionarMensagem({ conversaId: cb.id!, papel: 'usuario', texto: 'Bom dia.', criadoEm: Date.now() + 2000 });
    const list = await listRecentChats('Caio');
    expect(list.map((r) => r.personagem.nome)).toEqual(['Oriel', 'Ines']);
    expect(list[1]!.preview).toBe('Oi, Ines.');
  });
});
