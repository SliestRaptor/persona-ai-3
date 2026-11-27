import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { claudeOk, fetchFalso, sistemaDe } from '../testes/ajudantes';
import { montarPedidoDoPacote, packageProgress, SPEECH_COUNT } from './criacao';
import { fichaVazia } from './ficha';
import { salvarFicha } from './salvar';
import { montarMensagens } from '../ai/prompt';
import { completarPersona, completarPersonagem, ESTADO_VAZIO } from '../dados/tipos';
import { montarPedido } from '../ai/claude';

const ia = { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'k', openai: '' } };
const sheet = () => ({ ...fichaVazia(), nome: 'Lia', descricao: 'Barista da estação.', tipoDeHistoria: 'ficcao' as const });

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('exemplos de fala com a IA (5.0.0)', () => {
  it('o pedido pede uns 10, diferentes, depois do resumo e a partir dele', () => {
    const [, user] = montarPedidoDoPacote(sheet(), { cartao: true, lore: false, rituais: false, arco: false, falas: true });
    const c = String(user!.content);
    expect(c).toContain(`lista de ${SPEECH_COUNT} exemplos de fala`);
    expect(c).toContain('baseados no "cartao" que você acabou de escrever');
    expect(c.indexOf('"cartao"')).toBeLessThan(c.indexOf('"falas"'));
    expect(c).toContain('Sem travessão');
  });

  it('sem resumo novo, os exemplos leem o resumo que já existe', () => {
    const [, user] = montarPedidoDoPacote({ ...sheet(), cartao: 'Lia guarda pão de queijo.' }, { cartao: false, lore: false, rituais: false, arco: false, falas: true });
    expect(String(user!.content)).toContain('Resumo do personagem: Lia guarda pão de queijo.\n</ficha>');
    expect(String(user!.content)).toContain('no resumo que está na ficha');
  });

  it('a caixa marcada troca os exemplos antigos pelos da IA, sem travessão e um por parágrafo', async () => {
    const pacote = JSON.stringify({ cartao: 'Lia é barista.', falas: ['*rio* Oi — tudo bem?', 'Hm... (será?) Tá.'] });
    const { impl } = fetchFalso({ claude: () => new Response(claudeOk(pacote), { status: 200 }) });
    const r = await salvarFicha({ ficha: { ...sheet(), exemplosDeFala: 'velho' }, id: null, original: null, ia, fetchImpl: impl, resumo: true, falas: true });
    expect(r.personagem.exemplosDeFala).toBe('*rio* Oi... tudo bem?\n\nHm... (será?) Tá.');
    expect(r.faltou).toEqual([]);
  });

  it('desmarcada: fica o que a pessoa escreveu, e a IA nem é chamada para as falas', async () => {
    const { impl, chamadas } = fetchFalso({ claude: () => new Response(claudeOk('{}'), { status: 200 }) });
    const r = await salvarFicha({ ficha: { ...sheet(), cartao: 'pronto', exemplosDeFala: 'Minhas falas.' }, id: null, original: null, ia, fetchImpl: impl, resumo: false, falas: false });
    expect(r.personagem.exemplosDeFala).toBe('Minhas falas.');
    expect(chamadas).toHaveLength(0);
  });

  it('a IA não mandou as falas: o aviso diz o que faltou', async () => {
    const { impl } = fetchFalso({ claude: () => new Response(claudeOk(JSON.stringify({ cartao: 'Lia é barista.' })), { status: 200 }) });
    const r = await salvarFicha({ ficha: sheet(), id: null, original: null, ia, fetchImpl: impl, resumo: true, falas: true });
    expect(r.faltou).toEqual(['exemplos de fala']);
  });

  it('o progresso passa do resumo para as falas', () => {
    const asked = { cartao: true, lore: false, rituais: false, arco: false, falas: true };
    const p = packageProgress(`{"cartao": "${'x '.repeat(3000)}", "falas": ["*rio* oi`, asked, 400);
    expect(p.stage).toBe('falas');
    expect(p.fraction).toBeGreaterThan(0.5);
  });

  it('os exemplos vão em toda mensagem, mesmo com resumo', () => {
    const personagem = completarPersonagem({ id: 1, nome: 'Lia', origem: 'catalogo', criadoEm: 1, cartao: 'Lia é barista.', exemplosDeFala: '*rio* Bora?' });
    const ctx = { personagem, persona: completarPersona({ nome: 'Ana' } as never), memorias: [], tamanho: 'normal' as const, sugestoes: false, agora: new Date('2026-11-27T20:00:00'), estado: ESTADO_VAZIO };
    for (const hist of [[{ papel: 'usuario' as const, texto: 'oi' }], [{ papel: 'usuario' as const, texto: 'oi' }, { papel: 'personagem' as const, texto: 'oi' }, { papel: 'usuario' as const, texto: 'e aí' }]]) {
      const body = montarPedido('claude-haiku-5-5', montarMensagens(ctx, hist), 700) as { system?: unknown };
      expect(sistemaDe(body)).toContain('COMO VOCÊ FALA');
      expect(sistemaDe(body)).toContain('*rio* Bora?');
    }
  });
});
