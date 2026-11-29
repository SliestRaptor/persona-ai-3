import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MensagemIA } from '../ai/tipos';

// The AI on the device, faked: it records what it got and answers a fixed text.
const deviceCalls: { modelo: string; mensagens: MensagemIA[] }[] = [];
vi.mock('../ai/local/engine', () => ({
  chamarLocal: vi.fn(async (p: { modelo: string; mensagens: MensagemIA[] }) => {
    deviceCalls.push({ modelo: p.modelo, mensagens: p.mensagens });
    return { texto: '*puxo você pra perto* Cena escrita no aparelho.', motivo: 'stop', uso: null };
  }),
}));

import { limparDisjuntor } from '../ai/cliente';
import { LOCAL_PLACEHOLDER } from '../ai/formato';
import { LOCAL_SCENE_MARK, montarSistema } from '../ai/prompt';
import { db } from '../dados/db';
import { conversaDoPersonagem, gravarPersona, listarMensagens } from '../dados/repositorio';
import { completarEstado, completarPersona, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { claudeOk, fetchFalso, resposta } from '../testes/ajudantes';
import { guardarFalaDoUsuario, localTrocaFor, regerar, responder, type OpcoesDoChat } from './conversa';

const LOCAL = 'local:Llama-3.2-3B-Instruct-q4f16_1-MLC';
const base: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: 'nenhuma' as unknown as null, chaves: { anthropic: 'sk-ant-x', openai: '' }, tamanho: 'normal', sugestoes: false };
const comTroca: OpcoesDoChat = { ...base, reserva: null, localTroca: LOCAL };

beforeEach(async () => {
  limparDisjuntor();
  deviceCalls.length = 0;
  await db.delete();
  await db.open();
  await gravarPersona(completarPersona({ nome: 'Caio' }));
});

async function setup(extra: Partial<Personagem> = {}) {
  const personagem: Personagem = { ...MEI_DE_TESTE, ...extra, criadoEm: Date.now() };
  personagem.id = (await db.personagens.add(personagem)) as number;
  const conversa = await conversaDoPersonagem(personagem);
  return { personagem, conversa };
}

const allText = (ms: MensagemIA[]) => ms.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n');

describe('IA do aparelho na recusa e na cena de sexo (7.5.0)', () => {
  it('a cena de sexo: a IA da chave só devolve a marca, e o aparelho escreve a resposta', async () => {
    const { personagem, conversa } = await setup();
    await guardarFalaDoUsuario(conversa, 'vem cá...');
    const f = fetchFalso({ claude: () => resposta(claudeOk(LOCAL_SCENE_MARK)) });
    const r = await responder({ personagem, conversa, opcoes: comTroca }, { fetchImpl: f.impl });
    // The key's AI was told to hand over the scene with the mark.
    expect(JSON.stringify(f.chamadas[0]!.corpo)).toContain(LOCAL_SCENE_MARK);
    expect(deviceCalls).toHaveLength(1);
    expect(deviceCalls[0]!.modelo).toBe(LOCAL);
    expect(r.mensagem.texto).toBe('*puxo você pra perto* Cena escrita no aparelho.');
    expect(r.mensagem.viaLocal).toBe('intimo');
    expect(r.modelo).toBe(LOCAL);
    expect(r.trocou).toBe(true);
  });

  it('depois, a IA da chave nunca recebe o texto do aparelho: só o aviso de que a cena aconteceu', async () => {
    const { personagem, conversa } = await setup();
    await guardarFalaDoUsuario(conversa, 'vem cá...');
    await responder({ personagem, conversa, opcoes: comTroca }, { fetchImpl: fetchFalso({ claude: () => resposta(claudeOk(LOCAL_SCENE_MARK)) }).impl });
    await guardarFalaDoUsuario(conversa, 'e agora?');
    const f = fetchFalso({ claude: () => resposta(claudeOk('*me espreguiço* Agora café.')) });
    const r = await responder({ personagem, conversa, opcoes: comTroca }, { fetchImpl: f.impl });
    const sent = JSON.stringify(f.chamadas[0]!.corpo);
    expect(sent).not.toContain('Cena escrita no aparelho');
    expect(sent).toContain('momento íntimo, que já aconteceu');
    expect(r.mensagem.viaLocal).toBeUndefined();
  });

  it('o aparelho recebe o prompt enxuto e o texto de verdade do histórico', async () => {
    const { personagem, conversa } = await setup();
    await guardarFalaDoUsuario(conversa, 'vem cá...');
    await responder({ personagem, conversa, opcoes: comTroca }, { fetchImpl: fetchFalso({ claude: () => resposta(claudeOk(LOCAL_SCENE_MARK)) }).impl });
    await guardarFalaDoUsuario(conversa, 'de novo');
    await responder({ personagem, conversa, opcoes: comTroca }, { fetchImpl: fetchFalso({ claude: () => resposta(claudeOk(LOCAL_SCENE_MARK)) }).impl });
    const second = allText(deviceCalls[1]!.mensagens);
    expect(second).toContain('Cena escrita no aparelho');
    expect(second).not.toContain(LOCAL_PLACEHOLDER.intimo);
    expect(second).toContain('inclusive sexo entre adultos');
  });

  it('recusa da IA da chave: o aparelho escreve, sem a tentativa de desviar a cena', async () => {
    const { personagem, conversa } = await setup();
    await guardarFalaDoUsuario(conversa, 'algo que ela recusa');
    const f = fetchFalso({ claude: () => resposta(claudeOk('', 'refusal')) });
    const r = await responder({ personagem, conversa, opcoes: comTroca }, { fetchImpl: f.impl });
    expect(f.chamadas).toHaveLength(1);
    expect(r.mensagem.viaLocal).toBe('recusa');
    expect(r.motivoDaTroca).toContain('recusou');
  });

  it('sem o interruptor, nada muda: corta a cena e, na recusa, tenta desviar', async () => {
    const { personagem, conversa } = await setup();
    await guardarFalaDoUsuario(conversa, 'vem cá...');
    const f = fetchFalso({ claude: () => resposta(claudeOk('*mais tarde...* Ela ri.')) });
    const r = await responder({ personagem, conversa, opcoes: { ...base, reserva: null } }, { fetchImpl: f.impl });
    expect(JSON.stringify(f.chamadas[0]!.corpo)).not.toContain(LOCAL_SCENE_MARK);
    expect(deviceCalls).toHaveLength(0);
    expect(r.mensagem.viaLocal).toBeUndefined();
  });

  it('com personagem menor de idade, a troca nunca liga (trava de idade)', async () => {
    const { personagem, conversa } = await setup({ idade: 16 });
    expect(localTrocaFor({ personagem, opcoes: comTroca }, completarPersona({ nome: 'Caio' }))).toBeNull();
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({ claude: () => resposta(claudeOk('', 'refusal')) });
    await expect(responder({ personagem, conversa, opcoes: comTroca }, { fetchImpl: f.impl })).rejects.toThrow('não quis seguir');
    expect(deviceCalls).toHaveLength(0);
    // And the key's AI never gets the mark rule.
    expect(JSON.stringify(f.chamadas[0]!.corpo)).not.toContain(LOCAL_SCENE_MARK);
  });

  it('pessoa menor de idade também trava, e com a IA do aparelho como principal a troca não existe', async () => {
    const { personagem } = await setup();
    expect(localTrocaFor({ personagem, opcoes: comTroca }, completarPersona({ nome: 'Caio', idade: 17 }))).toBeNull();
    expect(localTrocaFor({ personagem, opcoes: { ...comTroca, modelo: LOCAL } }, completarPersona({ nome: 'Caio' }))).toBeNull();
    expect(localTrocaFor({ personagem, opcoes: comTroca }, completarPersona({ nome: 'Caio' }))).toBe(LOCAL);
  });

  it('IA do aparelho como reserva: falha técnica da principal vai para o aparelho', async () => {
    const { personagem, conversa } = await setup();
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({ claude: () => new Response('{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}', { status: 529 }) });
    const r = await responder({ personagem, conversa, opcoes: { ...base, reserva: LOCAL } }, { fetchImpl: f.impl });
    expect(r.modelo).toBe(LOCAL);
    expect(r.trocou).toBe(true);
    expect(r.mensagem.viaLocal).toBeUndefined();
    expect(allText(deviceCalls[0]!.mensagens)).toContain('Esta história roda só no aparelho');
  });

  it('regerar uma resposta do aparelho não manda o texto dela para a IA da chave', async () => {
    const { personagem, conversa } = await setup();
    await guardarFalaDoUsuario(conversa, 'vem cá...');
    await responder({ personagem, conversa, opcoes: comTroca }, { fetchImpl: fetchFalso({ claude: () => resposta(claudeOk(LOCAL_SCENE_MARK)) }).impl });
    const f = fetchFalso({ claude: () => resposta(claudeOk('*sorrio* Outra versão, sem cena.')) });
    const r = await regerar({ personagem, conversa, opcoes: comTroca }, { fetchImpl: f.impl });
    expect(JSON.stringify(f.chamadas[0]!.corpo)).not.toContain('Cena escrita no aparelho');
    expect(r.mensagem.viaLocal).toBeUndefined();
    const saved = await listarMensagens(conversa.id!);
    expect(saved.at(-1)!.viaLocal).toBeUndefined();
  });

  it('a regra da marca só entra no prompt completo quando a troca vale', () => {
    const p = { ...MEI_DE_TESTE, criadoEm: 0, idade: 22 } as Personagem;
    const ctx = { personagem: p, persona: completarPersona({ nome: 'Caio' }), memorias: [], tamanho: 'normal' as const, sugestoes: false, agora: new Date(), estado: completarEstado({}) };
    expect(montarSistema({ ...ctx, intimacyToLocal: true })).toContain(LOCAL_SCENE_MARK);
    expect(montarSistema(ctx)).not.toContain(LOCAL_SCENE_MARK);
  });
});
