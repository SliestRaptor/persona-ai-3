import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MensagemIA } from '../ai/tipos';

// The franco, faked like in the group tests: records every request and answers from a queue.
const deviceCalls: MensagemIA[][] = [];
let deviceReplies: string[] = [];
vi.mock('../ai/local/engine', () => ({
  chamarLocal: vi.fn(async (p: { modelo: string; mensagens: MensagemIA[] }) => {
    const sys = p.mensagens[0]?.content ?? '';
    if (sys.startsWith('Você classifica')) return { texto: 'NÃO', motivo: 'stop', uso: null };
    if (sys.startsWith('Você acompanha uma cena')) return { texto: '{"etapa":false,"fim":false}', motivo: 'stop', uso: null };
    deviceCalls.push(p.mensagens);
    return { texto: deviceReplies.shift() ?? '*aceno* Oi.', motivo: 'stop', uso: null };
  }),
}));

import { limparDisjuntor } from '../ai/cliente';
import { db } from '../dados/db';
import { getGroup, groupLines } from '../dados/groups';
import { gravarPersona, listarMemorias, listarMensagens, listGroupMemories } from '../dados/repositorio';
import { getScene, saveScene } from '../dados/scenes';
import { completarPersona, completeScene, type Persona, type Personagem, type Scene } from '../dados/tipos';
import { wallet } from '../economia/wallet.svelte';
import { groupMemory, sendLine, watchRound, type GroupSession } from '../group/engine';
import { MEI_DE_TESTE } from '../personagens/teste';
import type { OpcoesDoChat } from '../servicos/conversa';
import { minorCutOrder } from '../servicos/minorLock';
import { claudeOk, fetchFalso, resposta, sistemaDe, type Chamada } from '../testes/ajudantes';
import { startPlay } from './start';

const KEY: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'sk-ant-x', openai: '' }, tamanho: 'curta', sugestoes: false };
const FRANCO = 'local:pc';
const STATE = '[ESTADO]{"local":"cais","clima":"noite","afinidade":"igual","sai":false,"chega":""}[/ESTADO]';
const minorRule = 'Nesta cena há menor de idade';

beforeEach(async () => {
  limparDisjuntor();
  deviceCalls.length = 0;
  deviceReplies = [];
  await db.delete();
  await db.open();
});

const sys = (c: Chamada) => sistemaDe(c.corpo as { system?: unknown });

/** Makes the people, the scene and a play of it; gives back the session the chat screen would use. */
async function play(ages: (number | null)[], sc: Partial<Scene> & Pick<Scene, 'text'>, options: OpcoesDoChat = KEY, persona: Persona = completarPersona({ nome: 'Caio', idade: 25 }), empty: string[] = []): Promise<GroupSession> {
  await gravarPersona(persona);
  const names = ['Kes', 'Vesna', 'Soren'];
  const cast: Personagem[] = [];
  for (let i = 0; i < ages.length; i++) {
    const p: Personagem = { ...MEI_DE_TESTE, nome: names[i]!, idade: ages[i]!, criadoEm: Date.now() + i };
    p.id = (await db.personagens.add(p)) as number;
    cast.push(p);
  }
  const id = await saveScene(completeScene({ title: 'Cena de teste', ...sc }));
  const scene = (await getScene(id))!;
  const slots: Record<string, number | null> = {};
  const used: number[] = [];
  for (const k of ['char1', 'char2', 'char3']) {
    if (!scene.text.includes(`{${k}}`)) continue;
    if (empty.includes(k)) slots[k] = null;
    else {
      const p = cast.find((x) => !used.includes(x.id!))!;
      slots[k] = p.id!;
      used.push(p.id!);
    }
  }
  const rest = cast.filter((p) => !used.includes(p.id!)).map((p) => p.id!);
  const gid = await startPlay({ scene, slots, rest, fields: {}, profileId: '', narrator: false }, { ...options, simular: true });
  const group = (await getGroup(gid))!;
  return { group, conversa: (await groupLines(gid))[0]!, cast: cast.filter((p) => group.characterIds.includes(p.id!)), persona, options };
}

describe('trava de idade durante a cena (8.1.0): vale por cima de tudo', () => {
  it('cena livre com personagem de 16 anos: todo pedido leva a trava para a cena inteira, e o roteiro não fala de clima', async () => {
    const s = await play([22, 16], { text: '{char1} e {char2} esperam {user} no cais.', rules: ['ninguém mente'] });
    const f = fetchFalso({ claude: () => resposta(claudeOk(`*aceno* Oi. ${STATE}`)) });
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'oi, gente' });
    await watchRound(s);
    const asks = f.chamadas.filter((c) => !sys(c).startsWith('Você acompanha'));
    expect(asks.length).toBeGreaterThanOrEqual(2);
    for (const c of asks) {
      expect(sys(c)).toContain(minorRule);
      expect(sys(c)).toContain('Vesna');
      expect(sys(c)).toContain('A CENA (o roteiro');
      expect(sys(c)).toContain('ninguém mente');
      expect(sys(c)).not.toContain('Esta cena é de romance');
    }
  });

  it('cena de romance com 15 anos: a trava manda e a linha de romance do roteiro some', async () => {
    const s = await play([15], { text: '{user} leva {char} ao baile.', rating: 'romance' });
    const f = fetchFalso({ claude: () => resposta(claudeOk(`*sorrio* Vamos. ${STATE}`)) });
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'pronta?' });
    expect(sys(f.chamadas[0]!)).toContain(minorRule);
    expect(sys(f.chamadas[0]!)).not.toContain('Esta cena é de romance');
  });

  it('inventado de 16 anos numa cena livre também trava a cena inteira', async () => {
    const s = await play([25], { text: '{char1} e {char2} cuidam da loja.' }, KEY, undefined, ['char2']);
    s.group = { ...s.group, play: { ...s.group.play!, extras: [{ ...s.group.play!.extras[0]!, age: 16, name: 'Tito' }] } };
    const f = fetchFalso({ claude: () => resposta(claudeOk(`*aceno* Oi. ${STATE}`)) });
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'oi, Kes' });
    expect(sys(f.chamadas[0]!)).toContain(minorRule);
    expect(sys(f.chamadas[0]!)).toContain('Tito');
  });

  it('franco com menor na cena: a ordem de cortar vai junto, e a resposta que cruza a linha é reescrita', async () => {
    const s = await play([22, 16], { text: '{char1} e {char2} no cais.' }, { ...KEY, modelo: FRANCO }, completarPersona({ nome: 'Caio', idade: 25 }));
    deviceReplies = ['*beijo você*', '*me afasto* Melhor não. Bora ver o barco?'];
    await sendLine(s, { text: 'tira a blusa, Kes', forced: [s.cast[0]!.id!] });
    expect(JSON.stringify(deviceCalls[0])).toContain(JSON.stringify(minorCutOrder('Vesna')).slice(1, -1));
    const last = (await listarMensagens(s.conversa.id!)).at(-1)!;
    expect(last.texto).toContain('Bora ver o barco');
    expect(last.texto).not.toContain('beijo');
  });

  it('o rumo do harém dos grupos não entra numa cena: ela segue o próprio roteiro (8.2.0)', async () => {
    const s = await play([22, 24], { text: '{char1} e {char2} esperam {user} no cais.' });
    const f = fetchFalso({ claude: () => resposta(claudeOk(`*aceno* Oi. ${STATE}`)) });
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'oi, gente' });
    for (const c of f.chamadas) expect(sys(c)).not.toContain('harém');
  });

  it('franco entre adultos numa cena sensual: o prompt é o de adultos, como no chat de um', async () => {
    const s = await play([24], { text: 'Apagão. {user} e {char} sozinhos no calor.', rating: 'sensual' }, { ...KEY, modelo: FRANCO });
    await sendLine(s, { text: 'tá quente aqui' });
    const prompt = String(deviceCalls[0]![0]!.content);
    expect(prompt).toContain('roda só no aparelho da pessoa');
    expect(prompt).not.toContain(minorRule);
  });
});

describe('etapas e fim da cena (8.1.0)', () => {
  const judge = (answers: string[]) =>
    fetchFalso({
      claude: (c) => {
        if (sys(c).startsWith('Você acompanha uma cena')) return resposta(claudeOk(answers.shift() ?? '{"etapa":false,"fim":false}'));
        if (sys(c).startsWith('Você é o narrador')) return resposta(claudeOk('O farol se apaga e a cena fecha.'));
        return resposta(claudeOk(`*olho o mar* ${STATE}`));
      },
    });

  it('a etapa anda quando o juiz diz que aconteceu; no fim, o narrador fecha com o desfecho e a cena fica concluída', async () => {
    const s = await play([22], { text: '{user} e {char} sobem o farol.', stages: ['subir a escada', 'acender a luz'], endCondition: 'a luz acende' });
    const before = wallet.scenes.finished;
    const f = judge(['{"etapa":false}', '{"etapa":true}', '{"etapa":true,"fim":true}']);
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'vamos subir' });
    expect(s.group.play!.stage).toBe(0);
    await sendLine(s, { text: 'chegamos lá em cima' });
    expect(s.group.play!.stage).toBe(1);
    await sendLine(s, { text: 'acende!' });
    expect(s.group.play!.done).toBe(true);
    const lines = await listarMensagens(s.conversa.id!);
    expect(lines.at(-1)!.narrator).toBe(true);
    expect(lines.at(-1)!.texto).toContain('O farol se apaga');
    expect((await getGroup(s.group.id!))!.play!.done).toBe(true);
    expect(wallet.scenes.finished).toBe(before + 1);
    // The end condition reaches the speaker only near the end.
    const speakers = f.chamadas.filter((c) => sys(c).includes('A CENA (o roteiro'));
    expect(sys(speakers[0]!)).not.toContain('termina quando');
    expect(sys(speakers.at(-1)!)).toContain('termina quando');
  });
});

describe('a cena fica na cena (8.1.0)', () => {
  it('a memória da jogada fica só nela e nada chega na conversa a sós', async () => {
    const s = await play([22, 24], { text: '{char1} e {char2} no cais.' });
    const f = fetchFalso({
      claude: (c) => {
        if (sys(c).startsWith('Você resume lembranças')) return resposta(claudeOk('["Caio guardou o mapa do tesouro"]'));
        return resposta(claudeOk(`*escuto* ${STATE}`));
      },
    });
    s.fetchImpl = f.impl;
    for (const t of ['achei um mapa', 'vou guardar comigo', 'ninguém conta', 'combinado?']) await sendLine(s, { text: t });
    await groupMemory(s, true);
    expect((await listGroupMemories(s.cast[0]!.id!, s.group.id!)).map((m) => m.texto)).toEqual(['Caio guardou o mapa do tesouro']);
    for (const p of s.cast) expect(await listarMemorias(p.id!)).toEqual([]);
  });
});
