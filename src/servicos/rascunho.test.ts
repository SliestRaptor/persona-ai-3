import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { fichaVazia } from './ficha';
import { apagarRascunho, apagarRascunhosVencidos, chaveDoRascunho, gravarRascunho, lerRascunho, VALIDADE_DO_RASCUNHO_MS } from './rascunho';

const DIA = 24 * 60 * 60 * 1000;

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('rascunho do editor', () => {
  it('guarda e devolve a ficha e a etapa', async () => {
    const f = fichaVazia();
    f.nome = 'Lia';
    await gravarRascunho(null, f, 2, 1000);
    const r = await lerRascunho(null, 2000);
    expect(r?.ficha.nome).toBe('Lia');
    expect(r?.etapa).toBe(2);
  });

  it('novo e edição de cada personagem não se misturam', async () => {
    const a = fichaVazia();
    a.nome = 'A';
    await gravarRascunho(null, a, 0, 1);
    await gravarRascunho(7, { ...a, nome: 'Sete' }, 1, 1);
    expect((await lerRascunho(null, 2))?.ficha.nome).toBe('A');
    expect((await lerRascunho(7, 2))?.ficha.nome).toBe('Sete');
    expect(await lerRascunho(8, 2)).toBeNull();
    expect(chaveDoRascunho(7)).not.toBe(chaveDoRascunho(null));
  });

  it('com 39 dias ainda vale; com 41 expira e é apagado', async () => {
    await gravarRascunho(null, fichaVazia(), 0, 0);
    expect(await lerRascunho(null, 39 * DIA)).not.toBeNull();
    expect(await lerRascunho(null, 41 * DIA)).toBeNull();
    expect(await db.ajustes.get(chaveDoRascunho(null))).toBeUndefined();
    expect(VALIDADE_DO_RASCUNHO_MS).toBe(40 * DIA);
  });

  it('apagar tira o rascunho', async () => {
    await gravarRascunho(3, fichaVazia(), 0, 1);
    await apagarRascunho(3);
    expect(await lerRascunho(3, 2)).toBeNull();
  });

  it('a limpeza geral tira só os vencidos e deixa os outros ajustes', async () => {
    await gravarRascunho(null, fichaVazia(), 0, 0);
    await gravarRascunho(1, fichaVazia(), 0, 50 * DIA);
    await db.ajustes.add({ chave: 'persona', valor: { nome: 'Caio' } });
    expect(await apagarRascunhosVencidos(60 * DIA)).toBe(1);
    expect(await lerRascunho(1, 60 * DIA)).not.toBeNull();
    expect(await db.ajustes.get('persona')).toBeTruthy();
  });

  it('rascunho corrompido é ignorado', async () => {
    await db.ajustes.add({ chave: chaveDoRascunho(null), valor: 'lixo' });
    expect(await lerRascunho(null)).toBeNull();
  });
});