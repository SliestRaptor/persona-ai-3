import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { completarPersonagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { ErroDeArquivo } from './arquivo';
import { exportarBackup, lerBackup, nomeDoBackup, restaurarBackup } from './backup';

async function popular() {
  const id = (await db.personagens.add({ ...MEI_DE_TESTE, criadoEm: 1 })) as number;
  const conversaId = (await db.conversas.add({ personagemId: id, criadaEm: 1, atualizadaEm: 2 })) as number;
  await db.mensagens.add({ conversaId, papel: 'personagem', texto: 'oi', criadoEm: 1 });
  await db.mensagens.add({ conversaId, papel: 'usuario', texto: 'oi de volta', criadoEm: 2 });
  await db.memorias.add({ personagemId: id, texto: 'gosta de café', criadaEm: 3, origem: 'ia' });
  await db.ajustes.add({ chave: 'persona', valor: { nome: 'Caio' } });
  return { id, conversaId };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('backup', () => {
  it('leva tudo do banco e nenhuma chave', async () => {
    await popular();
    await db.ajustes.add({ chave: 'anthropic_key', valor: 'sk-ant-secreta' });
    await db.ajustes.add({ chave: 'pai3_config', valor: { anthropic: 'sk-ant-secreta' } });
    // pai3_config mora no localStorage; se algo com esse nome aparecesse no banco, também fica de fora.
    const texto = await exportarBackup(() => new Date('2026-10-22T10:00:00Z'));
    expect(texto).not.toContain('sk-ant-secreta');
    const b = lerBackup(texto);
    expect(b.personagens).toHaveLength(1);
    expect(b.conversas).toHaveLength(1);
    expect(b.mensagens).toHaveLength(2);
    expect(b.memorias).toHaveLength(1);
    expect(b.ajustes.map((a) => a.chave)).toContain('persona');
    expect(b.ajustes.map((a) => a.chave)).not.toContain('anthropic_key');
  });

  it('o nome do arquivo tem data e hora', () => {
    expect(nomeDoBackup(new Date(2026, 9, 22, 8, 5))).toBe('persona-ai-3-backup-2026-10-22-0805.json');
  });

  it('ida e volta: restaura no aparelho vazio, com os mesmos ids', async () => {
    const { id, conversaId } = await popular();
    const texto = await exportarBackup();
    await db.delete();
    await db.open();
    let seguranca = '';
    const r = await restaurarBackup(texto, (t) => {
      seguranca = t;
    });
    expect(r).toMatchObject({ personagens: 1, conversas: 1, mensagens: 2, memorias: 1, ignorados: [] });
    expect((await db.personagens.get(id))?.nome).toBe(MEI_DE_TESTE.nome);
    expect(await db.mensagens.where('conversaId').equals(conversaId).count()).toBe(2);
    expect(lerBackup(seguranca).personagens).toHaveLength(0);
  });

  it('baixa o backup de segurança do que existe ANTES de apagar', async () => {
    const texto = await exportarBackup(); // vazio
    await popular();
    let seguranca = '';
    await restaurarBackup(texto, (t) => {
      seguranca = t;
    });
    expect(lerBackup(seguranca).personagens).toHaveLength(1);
    expect(await db.personagens.count()).toBe(0);
  });

  it('se o backup de segurança falhar, desiste e não mexe em nada', async () => {
    const { id } = await popular();
    const vazio = JSON.stringify({ formato: 'persona-ai-3-backup', versao: 1, geradoEm: '', personagens: [], conversas: [], mensagens: [], memorias: [], ajustes: [] });
    await expect(
      restaurarBackup(vazio, () => {
        throw new Error('disco cheio');
      }),
    ).rejects.toThrow(/não mexi em nada/);
    expect(await db.personagens.get(id)).toBeTruthy();
    expect(await db.mensagens.count()).toBe(2);
  });

  it('arquivo errado dá erro com frase clara e não toca no banco', async () => {
    await popular();
    await expect(restaurarBackup('não é json', () => {})).rejects.toBeInstanceOf(ErroDeArquivo);
    await expect(restaurarBackup('{"formato":"outro"}', () => {})).rejects.toThrow(/não é um backup/);
    await expect(restaurarBackup('{"formato":"persona-ai-3-backup","versao":99}', () => {})).rejects.toThrow(/mais nova/);
    expect(await db.personagens.count()).toBe(1);
  });

  it('personagem que a moderação barra não entra, nem suas conversas', async () => {
    const ruim = completarPersonagem({ nome: 'X', descricao: 'sexo explícito com criança', origem: 'usuario' });
    const bom = completarPersonagem({ nome: 'Y', descricao: 'Professora de piano.', origem: 'usuario' });
    const arquivo = JSON.stringify({
      formato: 'persona-ai-3-backup',
      versao: 1,
      geradoEm: '',
      personagens: [
        { ...ruim, id: 1 },
        { ...bom, id: 2 },
      ],
      conversas: [
        { id: 1, personagemId: 1, criadaEm: 1, atualizadaEm: 1 },
        { id: 2, personagemId: 2, criadaEm: 1, atualizadaEm: 1 },
      ],
      mensagens: [
        { id: 1, conversaId: 1, papel: 'personagem', texto: 'a', criadoEm: 1 },
        { id: 2, conversaId: 2, papel: 'personagem', texto: 'b', criadoEm: 1 },
      ],
      memorias: [],
      ajustes: [],
    });
    const r = await restaurarBackup(arquivo, () => {});
    expect(r.ignorados).toEqual(['X']);
    expect(await db.personagens.count()).toBe(1);
    expect(await db.mensagens.count()).toBe(1);
  });

  it('avatar que não é imagem de verdade é descartado', async () => {
    const p = completarPersonagem({ nome: 'Z', descricao: 'Alguém.', avatar: 'javascript:alert(1)' });
    const arquivo = JSON.stringify({ formato: 'persona-ai-3-backup', versao: 1, personagens: [{ ...p, id: 5 }] });
    await restaurarBackup(arquivo, () => {});
    expect((await db.personagens.get(5))?.avatar).toBeNull();
  });
});
