import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limparDisjuntor } from '../ai/cliente';
import { db } from '../dados/db';
import { conversaDoPersonagem, estadoDe, gravarPersona, listarMensagens } from '../dados/repositorio';
import { completarPersona, type Mensagem, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { claudeOk, fetchFalso, resposta } from '../testes/ajudantes';
import { guardarFalaDoUsuario, responder, tomarIniciativa, voltarUmaMensagem, type OpcoesDoChat } from './conversa';
import { deveCutucar, deveTomarIniciativa, ESPERA_DA_CUTUCADA, HORA, NUDGE_COOLDOWN } from './iniciativa';

const opcoes: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: '', chaves: { anthropic: 'sk-ant-x', openai: '' }, tamanho: 'normal', sugestoes: false };

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(async () => {
  limparDisjuntor();
  await db.delete();
  await db.open();
  await gravarPersona(completarPersona({ nome: 'Caio' }));
});

/** The same inputs the chat screen gives the two rules. */
function nudgeInput(mensagens: Mensagem[], conversa: { estado?: unknown }, agora: number) {
  const estado = estadoDe(conversa as never);
  return {
    agora,
    falas: mensagens.map((m) => ({ id: m.id, papel: m.papel, criadoEm: m.criadoEm, iniciativa: m.iniciativa })),
    abaVisivel: true,
    podeResponder: true,
    gerando: false,
    digitando: false,
    iniciativaEm: estado.iniciativaEm,
    declinedAfterId: estado.declinedAfterId,
  };
}

describe('iniciativa apagada pela pessoa (6.7.1)', () => {
  it('apagar a cutucada não faz ela voltar: nem na hora, nem depois de horas, até a conversa andar', async () => {
    const personagem: Personagem = { ...MEI_DE_TESTE, criadoEm: Date.now() };
    personagem.id = (await db.personagens.add(personagem)) as number;
    const conversa = await conversaDoPersonagem(personagem);
    // The user's lines are saved with the clock (Date.now) and the replies with the scripted time. With
    // a real clock, a millisecond ticking in between put the reply "before" its line and the test failed
    // now and then (7.2.1). So the clock is frozen on the script: each line has the time the story says.
    const t0 = Date.now();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(t0);
    const at = (ms: number) => ({ agora: () => new Date(t0 + ms) });

    await guardarFalaDoUsuario(conversa, 'Oi, tudo bem?');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: fetchFalso({ claude: () => resposta(claudeOk('Tudo certo.')) }).impl, ...at(0) });
    let msgs = await listarMensagens(conversa.id!);

    // Fifteen minutes of silence: she nudges, and the person deletes it.
    const nudgeAt = 15 * 60_000;
    expect(deveCutucar(nudgeInput(msgs, conversa, t0 + nudgeAt))).toBe(true);
    await tomarIniciativa({ personagem, conversa, opcoes }, 'cutucada', { fetchImpl: fetchFalso({ claude: () => resposta(claudeOk('Sumiu?')) }).impl, ...at(nudgeAt) });
    const apagada = await voltarUmaMensagem(conversa);
    expect(apagada?.iniciativa).toBe(true);
    msgs = await listarMensagens(conversa.id!);
    expect(msgs.at(-1)!.texto).toBe('Tudo certo.');

    // The bug: ten seconds later the same nudge came back. Now it does not, not even much later.
    for (const later of [10_000, NUDGE_COOLDOWN + ESPERA_DA_CUTUCADA, 2 * HORA]) {
      expect(deveCutucar(nudgeInput(msgs, conversa, t0 + nudgeAt + later))).toBe(false);
    }
    expect(
      deveTomarIniciativa({
        agora: t0 + 8 * HORA,
        atualizadaEm: t0 + nudgeAt,
        iniciativaEm: estadoDe(conversa).iniciativaEm,
        declinedAfterId: estadoDe(conversa).declinedAfterId,
        falas: msgs.map((m) => ({ id: m.id, papel: m.papel, criadoEm: m.criadoEm, iniciativa: m.iniciativa })),
      }),
    ).toBe(false);

    // Once the person talks again and she answers, a later silence can be nudged as usual.
    const replyAt = 3 * HORA;
    vi.setSystemTime(t0 + replyAt - 60_000);
    await guardarFalaDoUsuario(conversa, 'Voltei.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: fetchFalso({ claude: () => resposta(claudeOk('Que bom.')) }).impl, ...at(replyAt) });
    msgs = await listarMensagens(conversa.id!);
    expect(deveCutucar(nudgeInput(msgs, conversa, t0 + replyAt + ESPERA_DA_CUTUCADA + 1))).toBe(true);
  });

  it('apagar uma fala comum continua desfazendo o estado como antes', async () => {
    const personagem: Personagem = { ...MEI_DE_TESTE, criadoEm: Date.now() };
    personagem.id = (await db.personagens.add(personagem)) as number;
    const conversa = await conversaDoPersonagem(personagem);
    await guardarFalaDoUsuario(conversa, 'Oi.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: fetchFalso({ claude: () => resposta(claudeOk('Oi!')) }).impl });
    await voltarUmaMensagem(conversa);
    expect(estadoDe(conversa).declinedAfterId).toBe(0);
    expect(estadoDe(conversa).iniciativaEm).toBe(0);
  });
});

describe('deveCutucar com o relógio guardado', () => {
  it('o intervalo de meia hora vale mesmo sem a mensagem da iniciativa na conversa', () => {
    const agora = 1_000_000_000_000;
    const falas = [
      { id: 1, papel: 'personagem' as const, criadoEm: 0 },
      { id: 2, papel: 'usuario' as const, criadoEm: 1 },
      { id: 3, papel: 'personagem' as const, criadoEm: agora - ESPERA_DA_CUTUCADA - 1 },
    ];
    const base = { agora, falas, abaVisivel: true, podeResponder: true, gerando: false, digitando: false };
    expect(deveCutucar(base)).toBe(true);
    expect(deveCutucar({ ...base, iniciativaEm: agora - 60_000 })).toBe(false);
    expect(deveCutucar({ ...base, declinedAfterId: 3 })).toBe(false);
    expect(deveCutucar({ ...base, declinedAfterId: 2 })).toBe(true);
  });
});
