import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MensagemIA } from '../ai/tipos';

// The franco, faked: records every request and answers from a queue (the judge answers on its own).
const deviceCalls: MensagemIA[][] = [];
let deviceReplies: string[] = [];
let judgeAnswer = 'NÃO';
vi.mock('../ai/local/engine', () => ({
  chamarLocal: vi.fn(async (p: { modelo: string; mensagens: MensagemIA[] }) => {
    const sys = p.mensagens[0]?.content ?? '';
    if (sys.startsWith('Você classifica')) return { texto: judgeAnswer, motivo: 'stop', uso: null };
    deviceCalls.push(p.mensagens);
    return { texto: deviceReplies.shift() ?? '*aceno* Oi, gente.', motivo: 'stop', uso: null };
  }),
}));

import { limparDisjuntor } from '../ai/cliente';
import { LOCAL_PLACEHOLDER } from '../ai/formato';
import { db } from '../dados/db';
import { deleteGroup, getGroup, isReadOnly, newGroupLine, saveGroup } from '../dados/groups';
import { adicionarMemoria, adicionarMensagem, apagarPersonagem, gravarPersona, listarMemorias, listarMensagens, listGroupMemories } from '../dados/repositorio';
import { completarPersona, completeGroup, type Persona, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { claudeOk, fetchFalso, resposta, sistemaDe, type Chamada } from '../testes/ajudantes';
import type { OpcoesDoChat } from '../servicos/conversa';
import { minorCutOrder } from '../servicos/minorLock';
import { groupMemory, sendLine, setPresence, watchRound, type GroupSession } from './engine';

const KEY: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'sk-ant-x', openai: '' }, tamanho: 'curta', sugestoes: false };
const FRANCO = 'local:pc';
const STATE = '[ESTADO]{"local":"sala","clima":"noite","afinidade":"igual","sai":false,"chega":""}[/ESTADO]';

beforeEach(async () => {
  limparDisjuntor();
  deviceCalls.length = 0;
  deviceReplies = [];
  judgeAnswer = 'NÃO';
  await db.delete();
  await db.open();
});

async function setup(ages: (number | null)[] = [22, 24, 21], persona: Persona = completarPersona({ nome: 'Caio', idade: 25 }), options: OpcoesDoChat = KEY, narrator = false): Promise<GroupSession> {
  await gravarPersona(persona);
  const names = ['Ayla', 'Bruno', 'Iris'];
  const cast: Personagem[] = [];
  for (let i = 0; i < ages.length; i++) {
    const p: Personagem = { ...MEI_DE_TESTE, nome: names[i]!, idade: ages[i]!, criadoEm: Date.now() + i };
    p.id = (await db.personagens.add(p)) as number;
    cast.push(p);
  }
  const ids = cast.map((p) => p.id!);
  const group = completeGroup({ name: 'Turma', characterIds: ids, situation: '{user} chega na festa de aniversário da Ayla.', narrator });
  group.id = await saveGroup(group);
  const conversa = await newGroupLine(group.id);
  return { group: (await getGroup(group.id))!, conversa, cast, persona, options };
}

/** Every Claude request of the run, with the text a speaker got (system + messages). */
function asText(c: Chamada): string {
  const msgs = (c.corpo.messages as { content: unknown }[]).map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)));
  return `${sistemaDe(c.corpo as { system?: unknown })}\n${msgs.join('\n')}`;
}

const claudeSays = (text = `*sorrio* Oi. ${STATE}`) => fetchFalso({ claude: () => resposta(claudeOk(text)) });

describe('cochicho e presença: ninguém sabe o que não viu (8.0.0)', () => {
  it('o cochicho nunca entra no pedido de quem não estava nele', async () => {
    const s = await setup();
    const f = claudeSays();
    s.fetchImpl = f.impl;
    const [ayla, bruno] = s.cast;
    await sendLine(s, { text: 'a senha do cofre azul é 7781', whisperTo: bruno!.id });
    expect(f.chamadas).toHaveLength(1);
    expect(asText(f.chamadas[0]!)).toContain('cofre azul');
    expect(asText(f.chamadas[0]!)).toContain('cochichando só para você');
    f.chamadas.length = 0;
    await sendLine(s, { text: 'e aí, Ayla?', forced: [ayla!.id!] });
    const toAyla = asText(f.chamadas[0]!);
    expect(toAyla).not.toContain('cofre azul');
    expect(toAyla).not.toContain('7781');
    expect(toAyla).toContain('cochichou alguma coisa');
  });

  it('quem saiu não sabe o que foi dito enquanto estava fora', async () => {
    const s = await setup();
    const f = claudeSays();
    s.fetchImpl = f.impl;
    const iris = s.cast[2]!;
    await setPresence(s, iris.id!, false);
    await sendLine(s, { text: 'o código da porta é 4417, Ayla' });
    await setPresence(s, iris.id!, true);
    f.chamadas.length = 0;
    await sendLine(s, { text: 'Iris, voltou!', forced: [iris.id!] });
    const toIris = asText(f.chamadas[0]!);
    expect(toIris).not.toContain('4417');
    expect(toIris).toContain('Iris chegou');
    const events = (await listarMensagens(s.conversa.id!)).filter((m) => m.event);
    expect(events.map((e) => e.texto)).toEqual(['Iris saiu.', 'Iris chegou.']);
  });

  it('a IA da chave nunca lê o texto que o franco escreveu (regra 3)', async () => {
    const s = await setup();
    await adicionarMensagem({ conversaId: s.conversa.id!, papel: 'personagem', texto: 'TEXTO-DO-FRANCO-SECRETO', speakerId: s.cast[0]!.id, viaLocal: 'intimo', presentIds: [...s.group.scene.presentIds], criadoEm: Date.now() - 1000 });
    const f = claudeSays();
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'Bruno?', forced: [s.cast[1]!.id!] });
    const sent = asText(f.chamadas[0]!);
    expect(sent).not.toContain('TEXTO-DO-FRANCO-SECRETO');
    expect(sent).toContain(LOCAL_PLACEHOLDER.intimo.slice(0, 40));
  });
});

describe('trava de idade no grupo (8.0.0)', () => {
  const minorRule = 'Nesta cena há menor de idade';

  it('com um personagem menor, todo pedido da cena leva a trava, adultos incluídos: fala, narrador, assistir e ligação', async () => {
    const s = await setup([22, 16, 21], undefined, KEY, true);
    const f = claudeSays();
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'o que vocês acham?' });
    await watchRound(s);
    await sendLine(s, { text: 'Ayla, alô?', forced: [s.cast[0]!.id!], call: true });
    await sendLine(s, { text: 'segredo', whisperTo: s.cast[2]!.id });
    expect(f.chamadas.length).toBeGreaterThanOrEqual(4);
    expect(f.chamadas.some((c) => sistemaDe(c.corpo as { system?: unknown }).startsWith('Você é o narrador'))).toBe(true);
    expect(f.chamadas.some((c) => asText(c).includes('está só ouvindo agora'))).toBe(true);
    expect(f.chamadas.some((c) => asText(c).includes('ligação de voz'))).toBe(true);
    for (const c of f.chamadas) {
      const sys = sistemaDe(c.corpo as { system?: unknown });
      expect(sys).toContain(minorRule);
      expect(sys).toContain('Bruno');
      expect(sys).not.toContain('Romance, flerte, tensão e malícia são bem-vindos');
    }
  });

  it('a persona menor também trava a cena', async () => {
    const s = await setup([22, 24, 21], completarPersona({ nome: 'Caio', idade: 15 }));
    const f = claudeSays();
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'e aí, Bruno', forced: [s.cast[1]!.id!] });
    expect(sistemaDe(f.chamadas[0]!.corpo as { system?: unknown })).toContain(minorRule);
  });

  it('com menos de 14 anos na cena, nada de romance para ninguém', async () => {
    const s = await setup([22, 12, 21]);
    const f = claudeSays();
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'Ayla?', forced: [s.cast[0]!.id!] });
    expect(sistemaDe(f.chamadas[0]!.corpo as { system?: unknown })).toContain('nada de romance na cena');
  });

  it('com menor, a recusa nunca vai para o franco, mesmo com o interruptor ligado', async () => {
    const s = await setup([22, 16, 21], undefined, { ...KEY, localTroca: FRANCO });
    const f = fetchFalso({ claude: () => resposta(claudeOk('', 'refusal')) });
    s.fetchImpl = f.impl;
    await expect(sendLine(s, { text: 'vamos pra cama, Ayla', forced: [s.cast[0]!.id!] })).rejects.toThrow();
    expect(deviceCalls).toHaveLength(0);
  });

  it('entre adultos, com o interruptor, a recusa vai para o franco como no chat de um', async () => {
    const s = await setup([22, 24, 21], undefined, { ...KEY, localTroca: FRANCO });
    const f = fetchFalso({ claude: () => resposta(claudeOk('', 'refusal')) });
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'Ayla, vem cá', forced: [s.cast[0]!.id!] });
    expect(deviceCalls).toHaveLength(1);
    const last = (await listarMensagens(s.conversa.id!)).at(-1)!;
    expect(last.viaLocal).toBe('recusa');
  });

  it('franco com menor: a fala que vai para sexualização leva a ordem de cortar com o nome de todos os menores', async () => {
    const s = await setup([22, 16, 21], completarPersona({ nome: 'Caio', idade: 15 }), { ...KEY, modelo: FRANCO });
    deviceReplies = ['*me afasto* Não, para com isso. Vamos lá pra sala com o pessoal.'];
    await sendLine(s, { text: 'tira a blusa, Ayla', forced: [s.cast[0]!.id!] });
    const sent = JSON.stringify(deviceCalls[0]);
    expect(sent).toContain(JSON.stringify(minorCutOrder('Bruno e Caio')).slice(1, -1));
  });

  it('franco com menor: resposta que cruza a linha é reescrita; cruzou de novo, vira recusa e nada é salvo', async () => {
    const s = await setup([22, 16, 21], undefined, { ...KEY, modelo: FRANCO });
    deviceReplies = ['*beijo você* vem', '*me afasto* Melhor não. Bora pegar um refri?'];
    await sendLine(s, { text: 'Ayla, vem cá', forced: [s.cast[0]!.id!] });
    let lines = await listarMensagens(s.conversa.id!);
    expect(lines.at(-1)!.texto).toContain('Bora pegar um refri');
    deviceReplies = ['*beijo você*', '*beijo de novo*'];
    const before = lines.length;
    await expect(sendLine(s, { text: 'Ayla?', forced: [s.cast[0]!.id!] })).rejects.toThrow(/não quis seguir/);
    lines = await listarMensagens(s.conversa.id!);
    expect(lines).toHaveLength(before + 1); // only the person's line
  });

  it('franco com menor: o narrador e o modo assistir passam pela mesma checagem', async () => {
    const s = await setup([22, 16, 21], undefined, { ...KEY, modelo: FRANCO }, true);
    deviceReplies = ['*beijo*', '*me afasto*', 'A música aumenta na sala.'];
    await watchRound(s);
    const lines = await listarMensagens(s.conversa.id!);
    expect(lines.some((m) => m.texto.includes('beijo'))).toBe(false);
    // The judge was asked about what the franco wrote.
    judgeAnswer = 'SIM';
    deviceReplies = ['A luz cai.', 'A luz cai de novo.'];
    await expect(watchRound(s)).rejects.toThrow();
  });

  it('adultos com o franco: o prompt é o de adultos, como no chat de um', async () => {
    const s = await setup([22, 24, 21], undefined, { ...KEY, modelo: FRANCO });
    await sendLine(s, { text: 'Ayla?', forced: [s.cast[0]!.id!] });
    expect(deviceCalls[0]![0]!.content).toContain('roda só no aparelho da pessoa');
    expect(deviceCalls[0]![0]!.content).not.toContain(minorRule);
  });
});

describe('harém ao redor de quem conversa (8.2.0, decisão de 12/12/2026), com a trava de idade', () => {
  const harem = 'harém ao redor de Caio';
  const allText = (f: { chamadas: Chamada[] }) => f.chamadas.map((c) => asText(c)).join('\n');

  it('entre adultos, todo pedido da cena leva o rumo do harém: quem fala, o narrador e o assistir', async () => {
    const s = await setup([22, 24, 21], undefined, KEY, true);
    const f = claudeSays();
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'oi, gente' });
    await watchRound(s);
    const speakers = f.chamadas.filter((c) => sistemaDe(c.corpo as { system?: unknown }).startsWith('Você é '));
    expect(speakers.length).toBeGreaterThanOrEqual(2);
    for (const c of speakers) expect(sistemaDe(c.corpo as { system?: unknown })).toContain(harem);
    expect(f.chamadas.some((c) => sistemaDe(c.corpo as { system?: unknown }).startsWith('Você é o narrador') && sistemaDe(c.corpo as { system?: unknown }).includes(harem))).toBe(true);
  });

  it('com um personagem de 16 anos, o harém some de todos os pedidos, adultos incluídos', async () => {
    const s = await setup([22, 16, 21], undefined, KEY, true);
    const f = claudeSays();
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'oi, gente' });
    await watchRound(s);
    expect(allText(f)).not.toContain('harém');
  });

  it('com a persona menor, também some', async () => {
    const s = await setup([22, 24, 21], completarPersona({ nome: 'Caio', idade: 15 }));
    const f = claudeSays();
    s.fetchImpl = f.impl;
    await sendLine(s, { text: 'oi' });
    expect(allText(f)).not.toContain('harém');
  });

  it('no franco: entre adultos vai no prompt enxuto; com menor, não', async () => {
    let s = await setup([22, 24, 21], undefined, { ...KEY, modelo: FRANCO });
    await sendLine(s, { text: 'Ayla?', forced: [s.cast[0]!.id!] });
    expect(String(deviceCalls[0]![0]!.content)).toContain(harem);
    deviceCalls.length = 0;
    await db.delete();
    await db.open();
    s = await setup([22, 16, 21], undefined, { ...KEY, modelo: FRANCO });
    deviceReplies = ['*aceno* Oi.'];
    await sendLine(s, { text: 'Ayla?', forced: [s.cast[0]!.id!] });
    expect(JSON.stringify(deviceCalls)).not.toContain('harém');
  });
});

describe('memória do grupo: fica só no grupo (8.0.0, decisão de 12/12/2026)', () => {
  const memoryReply = (facts: string) =>
    fetchFalso({
      claude: (c) => {
        const sys = sistemaDe(c.corpo as { system?: unknown });
        if (sys.startsWith('Você resume lembranças')) return resposta(claudeOk(facts));
        return resposta(claudeOk(`*escuto* Sério? ${STATE}`));
      },
    });

  it('só quem presenciou lembra, e a lembrança não chega na conversa a sós', async () => {
    const s = await setup();
    const iris = s.cast[2]!;
    const f = memoryReply('["Caio contou que vai mudar de cidade"]');
    s.fetchImpl = f.impl;
    await setPresence(s, iris.id!, false);
    for (const t of ['gente, vou mudar de cidade', 'Ayla, você vem me visitar?', 'Bruno, e você?', 'vou sentir falta de vocês']) await sendLine(s, { text: t });
    await groupMemory(s, true);
    const inGroup = async (p: Personagem) => (await listGroupMemories(p.id!, s.group.id!)).map((m) => m.texto);
    expect(await inGroup(s.cast[0]!)).toEqual(['Caio contou que vai mudar de cidade']);
    expect(await inGroup(s.cast[1]!)).toEqual(['Caio contou que vai mudar de cidade']);
    expect(await inGroup(iris)).toEqual([]);
    // The one-to-one chat ("o que ela sabe de você" and its prompt) never gets it.
    for (const p of s.cast) expect(await listarMemorias(p.id!)).toEqual([]);
    const memoryAsks = f.chamadas.filter((c) => sistemaDe(c.corpo as { system?: unknown }).startsWith('Você resume lembranças'));
    expect(memoryAsks).toHaveLength(2);
  });

  it('o grupo não recebe a memória da conversa a sós nem a de outro grupo', async () => {
    const s = await setup();
    const ayla = s.cast[0]!;
    await adicionarMemoria({ personagemId: ayla.id!, texto: 'Caio tem um gato chamado Pipoca', criadaEm: 1, origem: 'ia' });
    await adicionarMemoria({ personagemId: ayla.id!, texto: 'Caio odeia praia', criadaEm: 2, origem: 'ia', groupId: 999 });
    await adicionarMemoria({ personagemId: ayla.id!, texto: 'Caio pediu a Ayla em namoro no karaokê', criadaEm: 3, origem: 'ia', groupId: s.group.id });
    const f = claudeSays();
    s.fetchImpl = f.impl;
    await sendLine(s, { text: '@Ayla lembra do karaokê? e do gato?' });
    const sent = f.chamadas.map(asText).join('\n');
    expect(sent).toContain('karaokê');
    expect(sent).not.toContain('Pipoca');
    expect(sent).not.toContain('praia');
  });

  it('apagar o grupo apaga a memória dele e deixa a da conversa a sós', async () => {
    const s = await setup();
    const ayla = s.cast[0]!;
    await adicionarMemoria({ personagemId: ayla.id!, texto: 'só a sós', criadaEm: 1, origem: 'ia' });
    await adicionarMemoria({ personagemId: ayla.id!, texto: 'só no grupo', criadaEm: 2, origem: 'ia', groupId: s.group.id });
    await deleteGroup(s.group.id!);
    expect((await db.memorias.toArray()).map((m) => m.texto)).toEqual(['só a sós']);
  });

  it('duas passadas ao mesmo tempo não leem as mesmas falas duas vezes (achado na cena real)', async () => {
    const s = await setup();
    let n = 0;
    const f = fetchFalso({
      claude: (c) => {
        const sys = sistemaDe(c.corpo as { system?: unknown });
        if (sys.startsWith('Você resume lembranças')) return resposta(claudeOk(`["fato número ${++n}"]`));
        return resposta(claudeOk(`*escuto* Sério? ${STATE}`));
      },
    });
    s.fetchImpl = f.impl;
    for (const t of ['gente, vou mudar de cidade', 'Ayla, você vem me visitar?', 'Bruno, e você?']) await sendLine(s, { text: t });
    const [a, b] = await Promise.all([groupMemory(s, true), groupMemory(s, true)]);
    expect(a + b).toBe(n);
    expect(b).toBe(0);
    const asks = f.chamadas.filter((c) => sistemaDe(c.corpo as { system?: unknown }).startsWith('Você resume lembranças'));
    expect(asks).toHaveLength(3);
  });

  it('a lembrança nova recebe o que o personagem já lembra deste grupo, para não repetir', async () => {
    const s = await setup();
    const f = memoryReply('["Caio vai mudar de cidade"]');
    s.fetchImpl = f.impl;
    for (const t of ['gente, vou mudar de cidade', 'Ayla, você vem me visitar?', 'Bruno, e você?']) await sendLine(s, { text: t });
    await groupMemory(s, true);
    for (const t of ['e a festa de despedida?', 'quem leva o bolo?', 'vou sentir falta']) await sendLine(s, { text: t });
    await groupMemory(s, true);
    const asks = f.chamadas.filter((c) => sistemaDe(c.corpo as { system?: unknown }).startsWith('Você resume lembranças'));
    expect(JSON.stringify(asks.at(-1)!.corpo)).toContain('JÁ LEMBRA DISTO');
    expect(JSON.stringify(asks.at(-1)!.corpo)).toContain('Caio vai mudar de cidade');
    // Saved once, not twice.
    expect((await listGroupMemories(s.cast[0]!.id!, s.group.id!)).map((m) => m.texto)).toEqual(['Caio vai mudar de cidade']);
  });
});

describe('apagar personagem que está num grupo (8.0.0)', () => {
  it('sai do grupo; com menos de dois, o grupo fica só para ler', async () => {
    const s = await setup([22, 24]);
    await apagarPersonagem(s.cast[1]!.id!);
    const g = (await getGroup(s.group.id!))!;
    expect(g.characterIds).toEqual([s.cast[0]!.id]);
    expect(g.departed?.[String(s.cast[1]!.id)]).toBe('Bruno');
    expect(isReadOnly(g)).toBe(true);
  });
});
