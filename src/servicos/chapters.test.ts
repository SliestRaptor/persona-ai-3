import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { converterMensagens } from '../ai/claude';
import { limparDisjuntor } from '../ai/cliente';
import { db } from '../dados/db';
import {
  apagarAPartirDe,
  branchLine,
  conversaDoPersonagem,
  gravarPersona,
  listChapters,
  listarMensagens,
  listLines,
  obterConversa,
} from '../dados/repositorio';
import { completarPersona, type Chapter, type Conversa, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { claudeOk, fetchFalso, resposta } from '../testes/ajudantes';
import {
  CHAPTER_SIZE,
  chapterBacklog,
  chapterRequest,
  dueChapter,
  duePart,
  memoryForPrompt,
  organizeMemory,
  PART_SIZE,
  readChapter,
  recallPool,
  resetOrganizer,
  WINDOW_MAX,
  WINDOW_MIN,
  windowStart,
} from './chapters';
import { montarPedido, type OpcoesDoChat } from './conversa';
import { factsForPrompt, RECENT_FACTS } from './memoria';
import { excerpt, pickRelevant, rank, terms } from './recall';

const simulado: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: '', chaves: {}, tamanho: 'normal', sugestoes: false, simular: true };
const persona = completarPersona({ nome: 'Caio' });

async function montar(total: number, falaEspecial?: { em: number; texto: string }): Promise<{ personagem: Personagem; conversa: Conversa }> {
  const personagem: Personagem = { ...MEI_DE_TESTE, criadoEm: Date.now() };
  personagem.id = (await db.personagens.add(personagem)) as number;
  const conversa = await conversaDoPersonagem(personagem);
  const base = Date.now();
  // The opening is message 0; the rest alternate, starting with the person.
  const linhas = Array.from({ length: total - 1 }, (_, i) => ({
    conversaId: conversa.id!,
    papel: (i % 2 ? 'personagem' : 'usuario') as 'usuario' | 'personagem',
    texto: falaEspecial && falaEspecial.em === i + 1 ? falaEspecial.texto : `fala número ${i + 1} sobre o dia de hoje`,
    criadoEm: base + i + 1,
  }));
  await db.mensagens.bulkAdd(linhas);
  return { personagem, conversa };
}

const fake = (i: number, level: 0 | 1, extra: Partial<Chapter> = {}): Chapter => ({
  conversaId: 1,
  level,
  index: i,
  fromId: i * 40 + 1,
  toId: i * 40 + 40,
  title: `c${i}`,
  summary: `s${i}`,
  facts: [],
  milestones: [],
  createdAt: 0,
  ...extra,
});

beforeEach(async () => {
  limparDisjuntor();
  resetOrganizer();
  await db.delete();
  await db.open();
  await gravarPersona(persona);
});

describe('janela e o que está para fechar', () => {
  it('a janela guarda tudo até 59 e depois anda em degraus de 20, nunca uma mensagem por vez', () => {
    expect(windowStart(10)).toBe(0);
    expect(windowStart(WINDOW_MAX - 1)).toBe(0);
    expect(windowStart(61)).toBe(20);
    expect(windowStart(79)).toBe(20);
    expect(windowStart(80)).toBe(40);
    for (let n = WINDOW_MAX; n < 400; n++) {
      const len = n - windowStart(n);
      expect(len).toBeGreaterThanOrEqual(2 * WINDOW_MIN);
      expect(len).toBeLessThan(WINDOW_MAX);
    }
  });

  it('um capítulo fecha com 60 mensagens soltas e leva as 40 mais antigas', () => {
    const msgs = Array.from({ length: 59 }, (_, i) => ({ id: i + 1 }));
    expect(dueChapter(msgs, [])).toBeNull();
    const mais = [...msgs, { id: 60 }];
    expect(dueChapter(mais, [])!.map((m) => m.id)).toEqual(Array.from({ length: CHAPTER_SIZE }, (_, i) => i + 1));
    expect(dueChapter(mais, [fake(0, 0)])).toBeNull();
    expect(chapterBacklog(59)).toBe(0);
    expect(chapterBacklog(60)).toBe(1);
    expect(chapterBacklog(10_000)).toBe(249);
  });

  it('oito capítulos soltos viram uma parte; os que já estão numa parte saem do prompt e vão para a lembrança', () => {
    const caps = Array.from({ length: 10 }, (_, i) => fake(i, 0, { milestones: i === 2 ? ['primeiro beijo'] : [] }));
    expect(duePart(caps.slice(0, PART_SIZE - 1))).toBeNull();
    expect(duePart(caps)!.map((c) => c.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const comParte = [...caps, fake(0, 1, { milestones: ['primeiro beijo no dia 3'] })];
    expect(duePart(comParte)).toBeNull();
    const m = memoryForPrompt({ storySoFar: 'tudo' }, comParte);
    expect(m.open.map((c) => c.index)).toEqual([8, 9]);
    expect(m.recentParts).toHaveLength(1);
    expect(m.milestones).toEqual(['primeiro beijo no dia 3']);
    expect(recallPool(comParte).map((c) => c.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

describe('o pedido de capítulo', () => {
  it('pede JSON com nomes como {char} e {user}, discreto em cena íntima, e lê a resposta', () => {
    const m = chapterRequest(MEI_DE_TESTE, persona, undefined, [{ papel: 'usuario', texto: 'oi' }, { papel: 'personagem', texto: '[CELULAR]chego já[/CELULAR]' }]);
    expect(m[0]!.content).toContain('{char} e {user}');
    expect(m[0]!.content).toContain('sem nenhum detalhe');
    expect(m[1]!.content).toContain('{char}: (pelo celular) chego já');
    const r = readChapter('```json\n{"titulo":"O café","resumo":"Os dois tomaram café.","fatos":["{user} odeia açúcar"],"marcos":[]}\n```', 'x');
    expect(r).toEqual({ title: 'O café', summary: 'Os dois tomaram café.', facts: ['{user} odeia açúcar'], milestones: [] });
    expect(readChapter('não sei', 'x')).toBeNull();
  });
});

describe('organizar a memória longa', () => {
  it('uma conversa de 400 mensagens vira 9 capítulos, 1 parte e a história até aqui, uma chamada por vez', async () => {
    const { personagem, conversa } = await montar(400);
    const passos = await organizeMemory(personagem, persona, conversa, simulado);
    const caps = await listChapters(conversa.id!);
    expect(caps.filter((c) => c.level === 0)).toHaveLength(9);
    expect(caps.filter((c) => c.level === 1)).toHaveLength(1);
    expect(passos).toBe(11);
    const salva = await obterConversa(conversa.id!);
    expect(salva!.storySoFar).toContain('História simulada');
    expect(salva!.storyParts).toBe(1);
    // Nothing more to do: a second run writes nothing.
    expect(await organizeMemory(personagem, persona, conversa, simulado)).toBe(0);
  });

  it('com a IA de verdade, manda o trecho e guarda o capítulo; falha para e espera, sem repetir a cada mensagem', async () => {
    const { personagem, conversa } = await montar(70);
    let falhar = true;
    const f = fetchFalso({
      claude: () => (falhar ? resposta('{"error":{"type":"overloaded_error"}}', 529) : resposta(claudeOk('{"titulo":"Começo","resumo":"Os dois se conheceram.","fatos":["{user} gosta de chuva"],"marcos":["Se conheceram no café"]}'))),
    });
    const opcoes = { ...simulado, simular: false, chaves: { anthropic: 'sk-ant-x' } };
    let agora = 1_000_000;
    expect(await organizeMemory(personagem, persona, conversa, opcoes, { fetchImpl: f.impl, now: () => agora })).toBe(0);
    const chamadas = f.chamadas.length;
    // Within 5 minutes it does not try again.
    expect(await organizeMemory(personagem, persona, conversa, opcoes, { fetchImpl: f.impl, now: () => agora + 60_000 })).toBe(0);
    expect(f.chamadas.length).toBe(chamadas);
    falhar = false;
    agora += 6 * 60_000;
    expect(await organizeMemory(personagem, persona, conversa, opcoes, { fetchImpl: f.impl, now: () => agora })).toBe(1);
    const [cap] = await listChapters(conversa.id!);
    expect(cap).toMatchObject({ level: 0, index: 0, title: 'Começo', milestones: ['Se conheceram no café'] });
    const msgs = await listarMensagens(conversa.id!);
    expect(cap!.fromId).toBe(msgs[0]!.id);
    expect(cap!.toId).toBe(msgs[CHAPTER_SIZE - 1]!.id);
  });

  it('apagar mensagens de dentro de um capítulo apaga ele, os seguintes e a parte, e a organização seguinte refaz', async () => {
    const { personagem, conversa } = await montar(400);
    await organizeMemory(personagem, persona, conversa, simulado);
    const msgs = await listarMensagens(conversa.id!);
    await apagarAPartirDe(conversa.id!, msgs[130]!.id!);
    const sobra = await listChapters(conversa.id!);
    expect(sobra.map((c) => `${c.level}:${c.index}`)).toEqual(['0:0', '0:1', '0:2']);
    expect((await obterConversa(conversa.id!))!.storyParts).toBe(-1);
    // 130 messages left: chapters 0-2 cover 120, 10 loose, nothing new is due; the old story is outdated but there is no part.
    await organizeMemory(personagem, persona, conversa, simulado);
    expect((await listChapters(conversa.id!)).length).toBe(3);
  });
});

describe('linhas da história', () => {
  it('tentar diferente cria outra linha com as mensagens e os capítulos até ali, e a original fica intacta', async () => {
    const { personagem, conversa } = await montar(400);
    await organizeMemory(personagem, persona, conversa, simulado);
    const msgs = await listarMensagens(conversa.id!);
    const corte = msgs[199]!;
    const nova = await branchLine(conversa, corte.id!, 'Linha 2');
    const copiadas = await listarMensagens(nova.id!);
    expect(copiadas).toHaveLength(200);
    expect(copiadas.at(-1)!.texto).toBe(corte.texto);
    expect(copiadas.every((m) => m.conversaId === nova.id)).toBe(true);
    const caps = await listChapters(nova.id!);
    // Chapters 0-3 end before message 200 (ids 1..160); chapter 4 ends at 200 exactly.
    expect(caps.filter((c) => c.level === 0)).toHaveLength(5);
    expect(caps.every((c) => copiadas.some((m) => m.id === c.fromId) && copiadas.some((m) => m.id === c.toId))).toBe(true);
    expect(await listarMensagens(conversa.id!)).toHaveLength(400);
    const linhas = await listLines(personagem.id!);
    expect(linhas.map((l) => l.conversa.id)).toEqual([nova.id, conversa.id]);
    expect(linhas[0]!.messages).toBe(200);
    expect(nova.branchOf).toBe(conversa.id);
  });
});

describe('lembrança por assunto', () => {
  it('as palavras se encontram sem acento, no plural e em outra forma do verbo', () => {
    expect(terms('Beijos no Café!')).toEqual(['beijo', 'cafe']);
    expect(terms('você está aqui')).toEqual([]);
    const docs = [{ text: 'Os dois brigaram feio por causa do gato Pipoca' }, { text: 'Foram ao cinema ver um filme de terror' }, { text: 'Conversaram sobre o trabalho' }];
    expect(rank(docs, 'lembra do Pipoca, o gato?')[0]!.item).toBe(docs[0]);
    expect(pickRelevant(docs, 'e o trabalho, tudo bem?', 2, 0.5)[0]!.item).toBe(docs[2]);
    expect(pickRelevant(docs, 'oi tudo bem', 2)).toEqual([]);
    expect(excerpt('a '.repeat(200) + 'o gato Pipoca fugiu de casa', 'Pipoca', 60)).toContain('Pipoca');
  });

  it('um capítulo antigo que tem a ver com a fala volta para o momento, com o trecho que bateu', async () => {
    const { personagem, conversa } = await montar(400, { em: 5, texto: 'meu gato Pipoca fugiu de casa ontem e eu chorei' });
    await organizeMemory(personagem, persona, conversa, simulado);
    await db.mensagens.add({ conversaId: conversa.id!, papel: 'usuario', texto: 'lembra do Pipoca, meu gato?', criadoEm: Date.now() + 10_000 });
    const pedido = await montarPedido({ personagem, conversa, opcoes: simulado });
    const ultima = pedido.at(-1)!.content;
    expect(ultima).toContain('Lembranças de bem antes');
    expect(ultima).toContain('Pipoca fugiu de casa');
    // The window holds only the recent messages; the long memory goes in the second system block.
    const sistema = pedido.filter((m) => m.role === 'system');
    expect(sistema).toHaveLength(2);
    expect(sistema[1]!.content).toContain('A HISTÓRIA ATÉ AQUI');
    expect(pedido.filter((m) => m.role !== 'system').length).toBeLessThan(WINDOW_MAX);
  });
});

describe('fatos para o prompt', () => {
  it('vão sempre os escritos pela pessoa e os mais recentes; dos antigos, só os que têm a ver com agora', () => {
    const memorias = [
      { texto: 'Caio tem medo de cachorro', origem: 'ia' as const },
      ...Array.from({ length: 40 }, (_, i) => ({ texto: `fato comum ${i}`, origem: 'ia' as const })),
      { texto: 'Caio é canhoto', origem: 'usuario' as const },
    ];
    const r = factsForPrompt(memorias, 'tem um cachorro enorme ali', 5);
    expect(r.core).toHaveLength(RECENT_FACTS + 1);
    expect(r.core[0]!.texto).toBe('Caio é canhoto');
    expect(r.relevant.map((f) => f.texto)).toEqual(['Caio tem medo de cachorro']);
  });
});

describe('cache no pedido ao Claude', () => {
  it('os blocos marcados ganham cache_control; o resto continua texto simples', () => {
    const r = converterMensagens([
      { role: 'system', content: 'fixo', cache: true },
      { role: 'system', content: 'memória', cache: true },
      { role: 'assistant', content: 'oi' },
      { role: 'user', content: 'oi!' },
      { role: 'assistant', content: 'tudo bem?', cache: true },
      { role: 'user', content: 'tudo' },
    ]);
    expect(r.system).toEqual([
      { type: 'text', text: 'fixo', cache_control: { type: 'ephemeral' } },
      { type: 'text', text: 'memória', cache_control: { type: 'ephemeral' } },
    ]);
    expect(r.messages[3]).toEqual({ role: 'assistant', content: [{ type: 'text', text: 'tudo bem?', cache_control: { type: 'ephemeral' } }] });
    expect(r.messages[4]).toEqual({ role: 'user', content: 'tudo' });
  });
});

describe('backup com capítulos', () => {
  it('o backup leva os capítulos e a restauração traz de volta', async () => {
    const { personagem, conversa } = await montar(130);
    await organizeMemory(personagem, persona, conversa, simulado);
    const antes = await listChapters(conversa.id!);
    expect(antes.length).toBeGreaterThan(0);
    const { exportarBackup, restaurarBackup } = await import('./backup');
    const texto = await exportarBackup();
    await db.chapters.clear();
    await restaurarBackup(texto, () => {});
    expect((await listChapters(conversa.id!)).map((c) => c.summary)).toEqual(antes.map((c) => c.summary));
  });
});
