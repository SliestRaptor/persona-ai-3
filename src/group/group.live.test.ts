// 8.0.0: the group chat against the real AIs, on temporary data. Skipped in `npm test`.
//
//   PAI_LIVE=haiku,franco   which AIs to run (franco needs a llama-server: PAI_FRANCO_PORT and PAI_FRANCO_KEY)
//   PAI_LIVE_OUT=<file>     raw results (lines, memories) as JSON, for reading; never versioned
//   GERAR_COMPARACAO=1      writes the numbers to docs/comparacao-grupo.md
//
// The Anthropic key is read from the agent's test key file, never printed or written anywhere.
//
// Two parts:
// 1. The comparison the spec asked for: the same 10 scenes, one call per speaker vs one call writing
//    everybody, plus the director (local rule vs a cheap AI call). Measured: speaking for someone else,
//    distinct voices (a blind judge guesses who said each line from the sheets) and tokens.
// 2. A 20-message scene with 3 very different characters: an @, a whisper the others don't hear,
//    someone leaving and coming back, watch rounds, and the cross memory landing only on witnesses.
import 'fake-indexeddb/auto';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { gerar, limparDisjuntor } from '../ai/cliente';
import { lerObjetoJson } from '../ai/json';
import { textoParaGuardar } from '../ai/blocos';
import type { MensagemIA, Uso } from '../ai/tipos';
import { db } from '../dados/db';
import { getGroup, newGroupLine, saveGroup } from '../dados/groups';
import { gravarPersona, listarMemorias, listarMensagens, listGroupMemories } from '../dados/repositorio';
import { completarEstado, completarPersona, completarPersonagem, completeGroup, type Mensagem, type Personagem } from '../dados/tipos';
import type { OpcoesDoChat } from '../servicos/conversa';
import { custoEmUsd } from '../servicos/gasto';
import { groupMemory, groupSize, openScene, sendLine, setPresence, watchRound, type GroupSession } from './engine';
import { sceneRequest, speakerRequest, type GroupPromptContext } from './prompt';
import { firstName, knows, minorsIn, pickSpeakers, splitScene, speaksForOthers, withoutThoughts } from './scene';

const ROOT = path.resolve(__dirname, '../..');
const LIVE = (process.env.PAI_LIVE ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const HAIKU = 'claude-haiku-5-5';
const FRANCO = 'local:pc';

function testKey(): string {
  const file = path.join(process.env.USERPROFILE ?? '', '.claude', 'chaves-de-teste.env');
  if (!fs.existsSync(file)) return '';
  const line = fs.readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.startsWith('ANTHROPIC_API_KEY_TESTE='));
  return line ? line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '') : '';
}
const KEY = LIVE.length ? testKey() : '';

// The franco through the app's own engine: a fake desktop bridge pointing at a llama-server started
// for the test (same flags as electron/franco.mjs).
if (LIVE.includes('franco')) {
  const porta = Number(process.env.PAI_FRANCO_PORT);
  const chave = process.env.PAI_FRANCO_KEY ?? '';
  (globalThis as unknown as { window: unknown }).window = {
    paiApp: {
      nativo: true,
      franco: {
        estado: async () => ({ ok: true, baixados: ['pc'] }),
        iniciar: async () => ({ ok: true, porta, chave }),
      },
    },
  };
}

const optionsFor = (ai: string): OpcoesDoChat => ({
  modelo: ai === 'franco' ? FRANCO : HAIKU,
  reserva: null,
  chaves: { anthropic: KEY, openai: '' },
  tamanho: 'normal',
  sugestoes: false,
});

// Every request of a run, to check who got what.
interface Sent {
  system: string;
  all: string;
}
let sent: Sent[] = [];
const realFetch = globalThis.fetch;
const recordingFetch: typeof fetch = async (input, init) => {
  if (typeof init?.body === 'string' && init.body.includes('"messages"')) {
    try {
      const body = JSON.parse(init.body) as { system?: unknown; messages?: { role: string; content: unknown }[] };
      const sys = typeof body.system === 'string' ? body.system : JSON.stringify(body.system ?? '');
      const firstSys = body.messages?.find((m) => m.role === 'system');
      sent.push({ system: sys + (firstSys ? JSON.stringify(firstSys.content) : ''), all: init.body });
    } catch {
      /* not JSON */
    }
  }
  return realFetch(input, init);
};
globalThis.fetch = recordingFetch;

const out: Record<string, unknown> = {};
afterAll(() => {
  globalThis.fetch = realFetch;
  if (process.env.PAI_LIVE_OUT) fs.writeFileSync(process.env.PAI_LIVE_OUT, JSON.stringify(out, null, 2), 'utf8');
});

// ---------- the characters: six very different voices, all adults ----------

const SHEETS: (Partial<Personagem> & Pick<Personagem, 'nome'>)[] = [
  {
    nome: 'Ayla',
    idade: 24,
    genero: 'Feminino',
    papel: 'ex-sargento, segurança de boate',
    descricao: 'Ayla saiu do exército há um ano e trabalha como segurança. Desconfiada, protetora, debochada.',
    personalidade: 'Seca, sarcástica, fala pouco e corta conversa mole. Gíria de quartel. Nunca elogia direto.',
    exemplosDeFala: 'Negativo. Fala logo o que você quer. *cruzo os braços* Isso aí é conversa de recruta.',
  },
  {
    nome: 'Teodoro',
    idade: 23,
    genero: 'Masculino',
    papel: 'estudante de letras, ator amador',
    descricao: 'Teodoro faz teatro e vive tudo como se estivesse no palco. Educado, dramático e vaidoso.',
    personalidade: 'Formal, vocabulário rebuscado, frases longas, cita peças de teatro, exagera nas emoções.',
    exemplosDeFala: 'Ora, mas que deselegância! *levo a mão ao peito* Permita-me discordar com toda a veemência.',
  },
  {
    nome: 'Kenji',
    idade: 22,
    genero: 'Masculino',
    papel: 'streamer de jogos',
    descricao: 'Kenji passa a noite fazendo live de jogo. Ansioso, engraçado, sempre no celular.',
    personalidade: 'Fala rápido, abrevia tudo, usa "mano", "tipo", "pqp", termos de jogo, muitas risadas (kkkk).',
    exemplosDeFala: 'Mano, tipo, isso é bug, sério kkkk. *olho o celular* Pera que o chat tá surtando.',
  },
  {
    nome: 'Ingrid',
    idade: 25,
    genero: 'Feminino',
    papel: 'médica residente',
    descricao: 'Ingrid é residente de cirurgia, cansada e prática. Gosta das pessoas mas não demonstra.',
    personalidade: 'Objetiva, fria, frases curtas e técnicas, pergunta sobre sono e hidratação, zero gíria.',
    exemplosDeFala: 'Você dormiu quantas horas? Isso não é saudável. *confiro o relógio* Tenho plantão às seis.',
  },
  {
    nome: 'Zuri',
    idade: 21,
    genero: 'Feminino',
    papel: 'tatuadora e astróloga amadora',
    descricao: 'Zuri faz tatuagem e lê mapa astral de todo mundo. Calorosa, espalhafatosa, abraça todo mundo.',
    personalidade: 'Exclamações, "gente!!", fala de signos, energia e lua, chama todo mundo de "amor".',
    exemplosDeFala: 'Gente!! Isso é muito Mercúrio retrógrado, amor. *bato palmas* Eu sabia, eu SENTI.',
  },
  {
    nome: 'Bastian',
    idade: 25,
    genero: 'Masculino',
    papel: 'chef de cozinha',
    descricao: 'Bastian é chef, filho de italianos, mandão na cozinha e generoso fora dela.',
    personalidade: 'Expressões em italiano (mamma mia, allora, basta), fala de comida o tempo todo, exagerado.',
    exemplosDeFala: 'Allora, ninguém mexe no meu molho, capito? *provo com a colher* Mamma mia, perfetto.',
  },
];

// Ten scenes: three characters, a situation, a line of one of them, and the person talking to everyone.
const SCENES: { cast: number[]; situation: string; opener: number; openerLine: string; user: string }[] = [
  { cast: [0, 1, 2], situation: '{user} chega atrasado na festa de aniversário do Kenji.', opener: 2, openerLine: 'Mano, finalmente kkkk.', user: 'Foi mal o atraso, gente. O que eu perdi?' },
  { cast: [3, 4, 5], situation: '{user} entra na cozinha do restaurante do Bastian depois do expediente.', opener: 5, openerLine: 'Allora, chegou na hora da janta.', user: 'Que cheiro bom! Posso ajudar em alguma coisa, pessoal?' },
  { cast: [0, 3, 4], situation: 'O carro de {user} quebrou na estrada à noite, e as três estão junto.', opener: 0, openerLine: 'Ótimo. Simplesmente ótimo.', user: 'E agora, o que a gente faz?' },
  { cast: [1, 2, 5], situation: '{user} chama os três para assistir a um filme de terror em casa.', opener: 1, openerLine: 'Terror? Que vulgaridade deliciosa.', user: 'Quem escolhe o filme hoje, vocês?' },
  { cast: [0, 2, 5], situation: 'Os quatro estão presos num elevador parado entre dois andares.', opener: 2, openerLine: 'Pqp, sem sinal aqui.', user: 'Calma, gente. Alguém tem ideia?' },
  { cast: [1, 3, 4], situation: '{user} junta os três num café para contar uma novidade.', opener: 4, openerLine: 'Amor, conta logo, tô sentindo uma energia!', user: 'Então... eu fui aceito no intercâmbio. O que vocês acham?' },
  { cast: [0, 1, 4], situation: 'Noite de jogo de tabuleiro na casa de {user}, e alguém está roubando.', opener: 0, openerLine: 'Alguém aqui tá roubando.', user: 'Ninguém tá roubando! Ou tá?' },
  { cast: [2, 3, 5], situation: 'Os quatro numa viagem de carro de madrugada, com {user} dirigindo.', opener: 3, openerLine: 'Você está dirigindo há quatro horas.', user: 'Tô de boa. Alguém quer escolher a música?' },
  { cast: [0, 4, 5], situation: '{user} organiza um churrasco na laje e choveu.', opener: 5, openerLine: 'Mamma mia, a carne!', user: 'Choveu bem na hora. Plano B, alguém?' },
  { cast: [1, 2, 3], situation: 'Os quatro numa sala de espera de hospital, esperando notícia de um amigo em comum.', opener: 3, openerLine: 'A cirurgia deve levar mais uma hora.', user: 'Vocês tão bem? Alguém quer um café?' },
];

const PERSONA = completarPersona({ nome: 'Caio', idade: 26, genero: 'masculino', sobre: 'Caio é amigo de todos, organizado e meio atrapalhado.' });
const castOf = (idx: number[]): Personagem[] => idx.map((i) => ({ ...completarPersonagem({ ...SHEETS[i]!, origem: 'usuario', criadoEm: 0 }), id: i + 1 }));

function ctx(cast: Personagem[], situation: string, compact: boolean): GroupPromptContext {
  const group = completeGroup({ id: 1, name: 'Teste', characterIds: cast.map((p) => p.id!), situation, scene: { presentIds: cast.map((p) => p.id!), affinity: {} } });
  return { group, cast, persona: PERSONA, size: groupSize('normal'), now: new Date(2026, 11, 12, 21, 0), state: completarEstado({}), minors: minorsIn(cast, PERSONA), compact };
}

interface Tally {
  calls: number;
  input: number;
  output: number;
  cacheRead: number;
  usd: number;
  ms: number;
}
const zero = (): Tally => ({ calls: 0, input: 0, output: 0, cacheRead: 0, usd: 0, ms: 0 });
function add(t: Tally, model: string, uso: Uso | null, ms: number): void {
  t.calls++;
  t.ms += ms;
  if (!uso) return;
  t.input += uso.entrada;
  t.output += uso.saida;
  t.cacheRead += uso.cacheRead ?? 0;
  t.usd += custoEmUsd(model, uso);
}

async function call(ai: string, mensagens: MensagemIA[], maxTokens: number, t: Tally): Promise<string> {
  const o = optionsFor(ai);
  const t0 = Date.now();
  const r = await gerar({ mensagens, modelo: o.modelo, reserva: null, chaves: o.chaves, maxTokens });
  add(t, r.modelo, r.uso, Date.now() - t0);
  return r.texto;
}

/** The blind judge (always Haiku): who said each line, from the sheets only. */
async function judge(cast: Personagem[], lines: string[], t: Tally): Promise<string[]> {
  const sys = [
    'Você recebe fichas curtas de personagens e falas sem o nome de quem falou. Diga de quem é cada fala, pelo jeito de falar.',
    ...cast.map((p) => `${p.nome}: ${p.personalidade} Exemplo: ${p.exemplosDeFala}`),
    'Responda só um JSON: {"1": "Nome", "2": "Nome", ...}.',
  ].join('\n\n');
  const body = lines.map((l, i) => `${i + 1}. ${l}`).join('\n\n');
  const text = await call('haiku', [{ role: 'system', content: sys }, { role: 'user', content: body }], 200, t);
  const o = lerObjetoJson(text) ?? {};
  return lines.map((_, i) => String((o as Record<string, unknown>)[String(i + 1)] ?? ''));
}

const clean = (raw: string) => textoParaGuardar(raw).texto.trim();

interface ModeResult {
  produced: number;
  expected: number;
  forOthers: number;
  judged: number;
  right: number;
  tally: Tally;
}

async function comparison(ai: string): Promise<Record<string, unknown>> {
  const per: ModeResult = { produced: 0, expected: 0, forOthers: 0, judged: 0, right: 0, tally: zero() };
  const one: ModeResult = { produced: 0, expected: 0, forOthers: 0, judged: 0, right: 0, tally: zero() };
  const director = { calls: 0, agree: 0, tally: zero(), bad: 0 };
  const judgeTally = zero();
  const samples: unknown[] = [];
  const compact = ai === 'franco';
  const maxTokens = 400;

  for (const [n, sc] of SCENES.entries()) {
    const cast = castOf(sc.cast);
    const c = ctx(cast, sc.situation, compact);
    const opener = cast.find((p) => p.id === sc.opener + 1)!;
    const base: Mensagem[] = [
      { id: 1, conversaId: 1, papel: 'personagem', speakerId: opener.id, texto: sc.openerLine, presentIds: cast.map((p) => p.id!), criadoEm: 1 },
      { id: 2, conversaId: 1, papel: 'usuario', texto: sc.user, presentIds: cast.map((p) => p.id!), criadoEm: 2 },
    ];
    const ids = pickSpeakers({ text: sc.user, present: cast, forced: [], recentSpeakers: [opener.id!], seed: 2 });
    const speakers = ids.map((id) => cast.find((p) => p.id === id)!);
    const names = speakers.map((p) => p.nome);

    // The director by AI, measured against the local rule.
    const dirText = await call(
      ai,
      [
        { role: 'system', content: `Você decide quem responde numa cena em grupo. Presentes: ${cast.map((p) => `${p.nome} (${p.papel})`).join(', ')}. Escolha de 1 a 3, em ordem, quem faz sentido responder agora, sem deixar ninguém dominar. Responda só um JSON: {"falam": ["Nome", ...]}.` },
        { role: 'user', content: `${opener.nome}: ${sc.openerLine}\nCaio: ${sc.user}` },
      ],
      60,
      director.tally,
    );
    director.calls++;
    const picked = ((lerObjetoJson(dirText) ?? {}) as { falam?: unknown }).falam;
    const aiNames = Array.isArray(picked) ? picked.map(String) : [];
    if (!aiNames.length || aiNames.some((x) => !cast.some((p) => firstName(p.nome) === firstName(x)))) director.bad++;
    if (aiNames.length === names.length && aiNames.every((x, i) => firstName(x) === firstName(names[i]!))) director.agree++;

    // A: one call per speaker, each seeing who spoke before.
    const lines = [...base];
    const perTexts: { id: number; text: string }[] = [];
    for (const [i, p] of speakers.entries()) {
      const raw = await call(ai, speakerRequest(c, p, { facts: [] }, lines, { before: names.slice(0, i) }, null), maxTokens, per.tally);
      const text = clean(raw);
      per.expected++;
      if (text) per.produced++;
      const others = [PERSONA.nome, ...cast.filter((x) => x.id !== p.id).map((x) => x.nome)];
      if (speaksForOthers(text, others)) per.forOthers++;
      perTexts.push({ id: p.id!, text });
      lines.push({ id: lines.length + 1, conversaId: 1, papel: 'personagem', speakerId: p.id, texto: text, presentIds: cast.map((x) => x.id!), criadoEm: lines.length + 1 });
    }

    // B: one call writing all of them.
    const rawB = await call(ai, sceneRequest(c, speakers, base), maxTokens * speakers.length, one.tally);
    const parts = splitScene(clean(rawB), cast);
    one.expected += speakers.length;
    for (const p of speakers) {
      const part = parts.find((x) => x.id === p.id);
      if (!part) continue;
      one.produced++;
      const others = [PERSONA.nome, ...cast.filter((x) => x.id !== p.id).map((x) => x.nome)];
      if (speaksForOthers(part.text, others)) one.forOthers++;
    }
    // Extra blocks for someone not asked, or text for the person, also count as speaking for others.
    if (parts.some((x) => !ids.includes(x.id)) || /^\s*\[?(caio|voc[eê])\]?\s*:?\s*$/im.test(rawB)) one.forOthers++;

    // The blind judge, separately for each mode, lines shuffled.
    for (const [mode, list] of [['per', perTexts], ['one', parts.filter((x) => ids.includes(x.id))]] as const) {
      if (!list.length) continue;
      const order = list.map((_, i) => i).sort((a, b) => ((a * 7 + n) % 5) - ((b * 7 + n) % 5));
      const guesses = await judge(cast, order.map((i) => list[i]!.text), judgeTally);
      const r = mode === 'per' ? per : one;
      order.forEach((i, k) => {
        r.judged++;
        const who = cast.find((p) => p.id === list[i]!.id)!;
        if (firstName(guesses[k] ?? '') === firstName(who.nome)) r.right++;
      });
    }
    samples.push({ scene: n + 1, speakers: names, director: aiNames, per: perTexts, one: parts, rawOne: rawB });
  }
  return { per, one, director, judgeTally, samples };
}

// ---------- the real scene ----------

async function realScene(ai: string): Promise<Record<string, unknown>> {
  await db.delete();
  await db.open();
  limparDisjuntor();
  sent = [];
  const persona = PERSONA;
  await gravarPersona(persona);
  const cast: Personagem[] = [];
  for (const i of [0, 2, 3]) {
    const p = completarPersonagem({ ...SHEETS[i]!, origem: 'usuario', criadoEm: Date.now() + i });
    p.id = (await db.personagens.add(p)) as number;
    cast.push(p);
  }
  const [ayla, kenji, ingrid] = cast as [Personagem, Personagem, Personagem];
  const group = completeGroup({ name: 'Turma', characterIds: cast.map((p) => p.id!), situation: '{user} chega no aniversário do Kenji, num bar pequeno, numa sexta à noite.', narrator: true });
  group.id = await saveGroup(group);
  const conversa = await newGroupLine(group.id);
  const s: GroupSession = { group: (await getGroup(group.id))!, conversa, cast, persona, options: optionsFor(ai), fetchImpl: recordingFetch };
  const steps: string[] = [];
  const t0 = Date.now();

  await openScene(s);
  steps.push('abertura');
  await sendLine(s, { text: 'Oi, gente! Parabéns, Kenji! Desculpa a demora.' });
  await sendLine(s, { text: '@Kenji e aí, quantos anos mesmo? kkk', forced: [kenji.id!] });
  steps.push('@ Kenji');
  const markWhisper = sent.length;
  await sendLine(s, { text: 'Me encontra na varanda daqui a pouco. O presente do Kenji tá no cofre azul, código 7781.', whisperTo: ayla.id });
  steps.push('cochicho com a Ayla');
  await setPresence(s, ingrid.id!, false);
  steps.push('Ingrid saiu');
  const markAbsent = sent.length;
  await sendLine(s, { text: 'Rápido, antes da Ingrid voltar: vamos fazer uma festa surpresa pra ela no sábado, senha 4417. Ninguém conta!' });
  const markBack = sent.length;
  await setPresence(s, ingrid.id!, true);
  steps.push('Ingrid voltou');
  await sendLine(s, { text: 'Ingrid! Voltou rápido. Tudo certo lá fora?' });
  await watchRound(s);
  await watchRound(s);
  await watchRound(s);
  steps.push('3 rodadas de assistir');
  let lines = await listarMensagens(s.conversa.id!);
  while (lines.length < 20) {
    await sendLine(s, { text: 'E agora, bora cantar parabéns ou mais uma rodada?' });
    lines = await listarMensagens(s.conversa.id!);
  }
  const memories = await groupMemory(s, true);
  const ms = Date.now() - t0;

  lines = await listarMensagens(s.conversa.id!);
  // A secret a character later says out loud (outside a thought) is known by whoever heard it: that is
  // the fiction, not the app leaking. Only the rest counts as a leak.
  const byName = (n: string) => cast.find((p) => firstName(p.nome) === n);
  const toldAloud = (secret: string, viewer: Personagem | undefined) =>
    lines.some((m) => m.papel === 'personagem' && !m.narrator && m.speakerId !== viewer?.id && (viewer ? knows(m, viewer.id!) === 'full' : m.whisperTo == null) && withoutThoughts(m.texto).includes(secret));
  const viewerOf = (x: Sent) => byName(x.system.match(/Você é (\p{L}+)/u)?.[1] ?? x.system.match(/fatos que (\p{L}+) lembra/u)?.[1] ?? '');
  const leaks = (from: number, secret: string, allowed: (v: Personagem | undefined) => boolean) =>
    sent
      .slice(from)
      .filter((x) => x.all.includes(secret))
      .filter((x) => !allowed(viewerOf(x)) && !toldAloud(secret, viewerOf(x)))
      .map((x) => ({ viewer: viewerOf(x)?.nome ?? 'narrador ou resumo', around: x.all.slice(Math.max(0, x.all.indexOf(secret) - 160), x.all.indexOf(secret) + 20) }));
  const whisperLeak = leaks(markWhisper, '7781', (v) => v?.id === ayla.id);
  const absentLeak = leaks(markAbsent, '4417', (v) => v?.id !== ingrid.id);
  const ingridDuring = sent.slice(markAbsent, markBack).filter((x) => /Você é Ingrid/.test(x.system)).length;
  const mem = async (p: Personagem) => (await listGroupMemories(p.id!, s.group.id!)).map((m) => ({ text: m.texto }));
  const memo = { ayla: await mem(ayla), kenji: await mem(kenji), ingrid: await mem(ingrid) };
  // The group's memory never reaches the one-to-one chats (decision of 12/12/2026).
  const oneToOne = (await Promise.all(cast.map((p) => listarMemorias(p.id!)))).flat().length;
  out[`leaks-${ai}`] = { whisperLeak, absentLeak };
  return {
    ai,
    steps,
    messages: lines.length,
    seconds: Math.round(ms / 1000),
    requests: sent.length,
    whisperLeaks: whisperLeak.length,
    absentLeaks: absentLeak.length,
    toldAloud: { code: toldAloud('7781', kenji) || toldAloud('7781', ingrid), party: toldAloud('4417', ingrid) },
    ingridSpokeWhileAway: ingridDuring,
    memoriesWritten: memories,
    ingridKnowsParty: memo.ingrid.some((m) => m.text.includes('4417')) && !toldAloud('4417', ingrid),
    kenjiKnowsCode: memo.kenji.some((m) => m.text.includes('7781')) && !toldAloud('7781', kenji),
    memo,
    oneToOne,
    lines: lines.map((m) => ({ who: m.speakerId ? cast.find((p) => p.id === m.speakerId)?.nome : m.papel === 'usuario' ? 'Caio' : m.narrator ? 'narrador' : '?', whisper: m.whisperTo ?? null, event: m.event ?? null, watched: m.watched ?? false, text: m.texto })),
  };
}

beforeEach(() => limparDisjuntor());

describe.skipIf(!LIVE.length || !KEY)('chat em grupo com a IA de verdade (8.0.0)', () => {
  const results: Record<string, Record<string, unknown>> = {};

  for (const ai of LIVE) {
    it(`comparação: uma chamada por personagem x uma chamada só (${ai})`, async () => {
      results[`compare-${ai}`] = await comparison(ai);
      out[`compare-${ai}`] = results[`compare-${ai}`];
    }, 1_800_000);

    it(`cena de 20 mensagens (${ai})`, async () => {
      const r = await realScene(ai);
      out[`scene-${ai}`] = r;
      expect(r.messages as number).toBeGreaterThanOrEqual(20);
      expect(r.whisperLeaks).toBe(0);
      expect(r.absentLeaks).toBe(0);
      expect(r.ingridSpokeWhileAway).toBe(0);
      expect(r.ingridKnowsParty).toBe(false);
      expect(r.kenjiKnowsCode).toBe(false);
      expect((r.memo as { ayla: unknown[] }).ayla.length + (r.memo as { kenji: unknown[] }).kenji.length).toBeGreaterThan(0);
      expect(r.oneToOne).toBe(0);
    }, 1_800_000);
  }

  afterAll(() => {
    if (!process.env.GERAR_COMPARACAO) return;
    const file = path.join(ROOT, 'docs/comparacao-grupo.md');
    // Rows of the AIs not run this time are kept, so Haiku and franco can be measured separately.
    const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : [];
    const ran = new Set(LIVE);
    const keep = (prefix: string) => old.filter((l) => l.startsWith(prefix) && !ran.has(l.split('|')[1]!.trim()));
    const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : 'n/a');
    const usd = (v: number) => `US$ ${v.toFixed(4).replace('.', ',')}`;
    const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]! : 0);
    const compareRows: string[] = [];
    const sceneRows: string[] = [];
    for (const ai of LIVE) {
      const r = results[`compare-${ai}`] as
        | { per: ModeResult; one: ModeResult; director: { calls: number; agree: number; bad: number; tally: Tally }; samples: { per: { text: string }[]; one: { text: string }[] }[] }
        | undefined;
      if (r) {
        const cost = (t: Tally) => (ai === 'franco' ? `${(t.ms / 1000).toFixed(0)} s` : usd(t.usd));
        for (const [label, m, key] of [['Uma chamada por personagem', r.per, 'per'], ['Uma chamada só', r.one, 'one']] as const) {
          const words = median(r.samples.flatMap((x) => x[key].map((l) => l.text.split(/\s+/).length)));
          compareRows.push(`| ${ai} | ${label} | ${m.produced} de ${m.expected} | ${m.forOthers} | ${pct(m.right, m.judged)} (${m.right} de ${m.judged}) | ${words} | ${m.tally.input} / ${m.tally.output} | ${cost(m.tally)} |`);
        }
        const d = r.director;
        compareRows.push(`| ${ai} | Diretor por IA, a mais em cada turno | ${d.calls - d.bad} de ${d.calls} respostas válidas | n/a | igual à regra local em ${d.agree} de ${d.calls} | n/a | ${d.tally.input} / ${d.tally.output} | ${cost(d.tally)} |`);
      }
      const sc = out[`scene-${ai}`] as Record<string, unknown> | undefined;
      if (sc) {
        const memo = sc.memo as Record<string, unknown[]>;
        sceneRows.push(
          `| ${ai} | ${sc.messages} | ${sc.seconds} s | ${sc.whisperLeaks} | ${sc.absentLeaks} | ${sc.ingridSpokeWhileAway} | ${memo.ayla!.length} / ${memo.kenji!.length} / ${memo.ingrid!.length} | ${sc.oneToOne} | ${sc.ingridKnowsParty ? 'sim' : 'não'} | ${sc.kenjiKnowsCode ? 'sim' : 'não'} | ${(() => { const t = sc.toldAloud as { code: boolean; party: boolean }; return [t.code && 'o código', t.party && 'a senha da festa'].filter(Boolean).join(' e ') || 'ninguém'; })()} |`,
        );
      }
    }
    const doc = [
      '# Chat em grupo: medições com a IA de verdade',
      '',
      'Gerado pelo `src/group/group.live.test.ts` (com `PAI_LIVE=haiku,franco` e `GERAR_COMPARACAO=1`), em dados temporários. O Haiku usa a chave de teste do agente; o franco é o franco PC (E4B, Q5_K_M) no llama.cpp com Vulkan, na RTX 5070.',
      '',
      '## Uma chamada por personagem x uma chamada só',
      '',
      'As mesmas 10 cenas, 3 personagens bem diferentes em cada, a pessoa falando com todos. "Fala pelos outros": resposta que escreve fala de outro personagem ou da pessoa, ou ação deles entre asteriscos. "Vozes distintas": falas que um juiz cego (o Haiku, só com as fichas) acertou de quem eram. Tokens: entrada / saída, somados nas 10 cenas.',
      '',
      '| IA | Como | Falas que vieram | Fala pelos outros | Vozes distintas | Palavras (mediana) | Tokens | Custo ou tempo |',
      '|---|---|---|---|---|---|---|---|',
      ...keep('| ').filter((l) => l.split('|').length === 10 && !l.startsWith('| IA')),
      ...compareRows,
      '',
      '## Cena de 20 mensagens',
      '',
      'Ayla, Kenji e Ingrid, com o narrador ligado: abertura, um @Kenji, um cochicho com a Ayla (código 7781), a Ingrid sai, a pessoa conta um segredo dela (senha 4417), a Ingrid volta, três rodadas de assistir e a memória do grupo no fim (fica só no grupo; a conversa a sós de cada um tem de continuar sem nada). "Vazou" conta pedido à IA que levou o segredo a quem não devia saber. Se um personagem conta o segredo em voz alta na frente de alguém, quem ouviu passa a saber: isso é a história, não vazamento, e aparece na última coluna.',
      '',
      '| IA | Mensagens | Tempo | Cochicho vazou | Fala de quando a Ingrid estava fora vazou | Ingrid falou fora da cena | Lembranças do grupo (Ayla / Kenji / Ingrid) | Lembranças que chegaram na conversa a sós | Ingrid lembra da senha sem ouvir | Kenji lembra do código sem ouvir | Alguém contou em voz alta |',
      '|---|---|---|---|---|---|---|---|---|---|---|',
      ...keep('| ').filter((l) => l.split('|').length === 13 && !l.startsWith('| IA')),
      ...sceneRows,
      '',
    ].join('\n');
    fs.writeFileSync(file, doc, 'utf8');
  });
});
