import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { limparDisjuntor } from '../ai/cliente';
import { db } from '../dados/db';
import { conversaDoPersonagem, gravarPersona, listarMensagens } from '../dados/repositorio';
import { completarPersona, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { claudeOk, fetchFalso, resposta } from '../testes/ajudantes';
import { escolherVersao, guardarFalaDoUsuario, MAX_REDO_REQUEST, redoInstruction, regerar, responder, type OpcoesDoChat } from './conversa';

const opcoes: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: '', chaves: { anthropic: 'sk-ant-x', openai: '' }, tamanho: 'normal', sugestoes: false };

async function montar() {
  const personagem: Personagem = { ...MEI_DE_TESTE, criadoEm: Date.now() };
  personagem.id = (await db.personagens.add(personagem)) as number;
  const conversa = await conversaDoPersonagem(personagem);
  await guardarFalaDoUsuario(conversa, 'Oi, tudo bem?');
  const f = fetchFalso({ claude: () => resposta(claudeOk('Tudo, e você?')) });
  await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
  return { personagem, conversa };
}

/** The last user message of the request, where the extra order of the redo goes. */
function lastUserText(corpo: Record<string, unknown>): string {
  const msgs = corpo.messages as { role: string; content: string | { text?: string }[] }[];
  const c = msgs.at(-1)!.content;
  return typeof c === 'string' ? c : c.map((x) => x.text ?? '').join(' ');
}

beforeEach(async () => {
  limparDisjuntor();
  await db.delete();
  await db.open();
  await gravarPersona(completarPersona({ nome: 'Caio' }));
});

describe('regerar com opções (6.7.0)', () => {
  it('cada opção vira um pedido próprio; "outra" é o regerar de sempre', () => {
    expect(redoInstruction(undefined)).toBe('');
    expect(redoInstruction({ kind: 'outra' })).toBe('');
    expect(redoInstruction({ kind: 'curta' })).toContain('mais curta');
    expect(redoInstruction({ kind: 'longa' })).toContain('mais longa');
    expect(redoInstruction({ kind: 'emocao' })).toContain('mais emoção');
    expect(redoInstruction({ kind: 'personalizada', request: 'mais ciumenta' })).toContain('"mais ciumenta"');
    expect(redoInstruction({ kind: 'personalizada', request: '   ' })).toBe('');
  });

  it('o pedido do jeito da pessoa tem limite e não fecha as aspas da instrução', () => {
    const r = redoInstruction({ kind: 'personalizada', request: 'x'.repeat(MAX_REDO_REQUEST + 50) });
    expect(r).toContain('x'.repeat(MAX_REDO_REQUEST));
    expect(r).not.toContain('x'.repeat(MAX_REDO_REQUEST + 1));
    expect(redoInstruction({ kind: 'personalizada', request: 'diz "oi" e sai' })).toContain("\"diz 'oi' e sai\"");
  });

  it('mais curta e mais longa mudam o tamanho pedido só desta versão', async () => {
    const { personagem, conversa } = await montar();
    const tokens: number[] = [];
    for (const kind of ['curta', 'longa', 'outra'] as const) {
      const f = fetchFalso({ claude: () => resposta(claudeOk(`Versão ${kind}.`)) });
      await regerar({ personagem, conversa, opcoes }, { fetchImpl: f.impl }, { kind });
      tokens.push(Number(f.chamadas[0]!.corpo.max_tokens));
      if (kind !== 'outra') expect(lastUserText(f.chamadas[0]!.corpo)).toContain(kind === 'curta' ? 'mais curta' : 'mais longa');
    }
    expect(tokens[0]).toBeLessThan(tokens[2]);
    expect(tokens[1]).toBeGreaterThan(tokens[2]);
  });

  it('o pedido do jeito da pessoa chega à IA, e dá para voltar à versão original', async () => {
    const { personagem, conversa } = await montar();
    const f = fetchFalso({ claude: () => resposta(claudeOk('Tudo ótimo... e você, sumido?')) });
    const r = await regerar({ personagem, conversa, opcoes }, { fetchImpl: f.impl }, { kind: 'personalizada', request: 'mais ciumenta' });
    expect(lastUserText(f.chamadas[0]!.corpo)).toContain('mais ciumenta');
    expect(r.mensagem.variantes).toEqual(['Tudo, e você?', 'Tudo ótimo... e você, sumido?']);
    await escolherVersao(r.mensagem, 0);
    const salvas = await listarMensagens(conversa.id!);
    expect(salvas.at(-1)!.texto).toBe('Tudo, e você?');
  });
});
