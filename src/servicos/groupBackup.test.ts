import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { getGroup, newGroupLine, recentGroups, saveGroup } from '../dados/groups';
import { listarPersonagens } from '../dados/repositorio';
import { completeGroup } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { exportarBackup, lerBackup, restaurarBackup } from './backup';
import { exportGroup, importGroup, readGroupFile } from './groupFile';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function twoAndAGroup() {
  const a = (await db.personagens.add({ ...MEI_DE_TESTE, nome: 'Ayla', criadoEm: 1 })) as number;
  const b = (await db.personagens.add({ ...MEI_DE_TESTE, nome: 'Bruno', criadoEm: 2 })) as number;
  const gid = await saveGroup(completeGroup({ name: 'Turma', characterIds: [a, b], situation: '{user} chega na festa.', relations: [{ a, b, kind: 'irmãos que brigam' }] }));
  const line = await newGroupLine(gid);
  await db.mensagens.add({ conversaId: line.id!, papel: 'personagem', texto: 'Oi!', speakerId: a, presentIds: [a, b], criadoEm: 5 });
  return { a, b, gid, conversaId: line.id! };
}

describe('grupos no backup (8.0.0)', () => {
  it('vão e voltam com as conversas do grupo', async () => {
    await twoAndAGroup();
    const text = await exportarBackup();
    expect(lerBackup(text).groups).toHaveLength(1);
    await db.groups.clear();
    await db.conversas.clear();
    await db.mensagens.clear();
    const r = await restaurarBackup(text, () => {});
    expect(r.grupos).toBe(1);
    const [g] = await db.groups.toArray();
    expect(g!.name).toBe('Turma');
    expect(await db.mensagens.count()).toBe(1);
    expect((await recentGroups())[0]!.group.name).toBe('Turma');
  });

  it('personagem que não voltou sai do grupo, com as relações dele', async () => {
    const { a, b } = await twoAndAGroup();
    const file = lerBackup(await exportarBackup());
    file.personagens = file.personagens.filter((p) => p.id !== b);
    await restaurarBackup(JSON.stringify(file), () => {});
    const [g] = await db.groups.toArray();
    expect(g!.characterIds).toEqual([a]);
    expect(g!.relations).toEqual([]);
  });

  it('grupo com texto barrado pela lista de palavras não entra', async () => {
    await twoAndAGroup();
    const file = lerBackup(await exportarBackup());
    file.groups[0]!.situation = 'cena de estupro';
    const r = await restaurarBackup(JSON.stringify(file), () => {});
    expect(r.grupos).toBe(0);
    expect(r.ignorados).toContain('Turma');
  });

  it('backup antigo, sem grupos, continua entrando', async () => {
    await twoAndAGroup();
    const file = lerBackup(await exportarBackup()) as unknown as Record<string, unknown>;
    delete file.groups;
    file.versao = 2;
    const r = await restaurarBackup(JSON.stringify(file), () => {});
    expect(r.personagens).toBe(2);
    expect(r.grupos).toBe(0);
  });
});

describe('arquivo de grupo (8.0.0)', () => {
  it('exporta a ficha de todos e importa de novo, reaproveitando quem já existe', async () => {
    const { gid } = await twoAndAGroup();
    const g = (await getGroup(gid))!;
    const cast = await listarPersonagens();
    const text = exportGroup(g, cast);
    expect(text).not.toContain('Oi!'); // the conversation does not go
    const read = readGroupFile(JSON.parse(text));
    expect(read.blocked).toEqual([]);
    const id = await importGroup(read);
    const copy = (await getGroup(id))!;
    expect(copy.characterIds).toEqual(g.characterIds); // same names and descriptions: reused
    expect(copy.relations[0]!.kind).toBe('irmãos que brigam');
  });

  it('cria os personagens que não existem aqui', async () => {
    const { gid } = await twoAndAGroup();
    const text = exportGroup((await getGroup(gid))!, await listarPersonagens());
    await db.delete();
    await db.open();
    const id = await importGroup(readGroupFile(JSON.parse(text)));
    expect((await listarPersonagens()).map((p) => p.nome)).toEqual(['Ayla', 'Bruno']);
    expect((await getGroup(id))!.characterIds).toHaveLength(2);
  });

  it('texto barrado na situação ou numa ficha impede a importação', async () => {
    const { gid } = await twoAndAGroup();
    const data = JSON.parse(exportGroup((await getGroup(gid))!, await listarPersonagens()));
    data.grupo.situation = 'pornografia';
    const read = readGroupFile(data);
    expect(read.blocked.length).toBeGreaterThan(0);
    await expect(importGroup(read)).rejects.toThrow(/Não deu para importar/);
  });
});
