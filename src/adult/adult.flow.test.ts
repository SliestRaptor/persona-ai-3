import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MensagemIA } from '../ai/tipos';

// The franco, faked. Replies come from `replies` in order; the judge answers from `verdicts` (default NÃO).
// The texts are neutral placeholders: no test here holds anything sexual (rule 4).
const replies: string[] = [];
const verdicts: string[] = [];
const calls: { judge: boolean; modelo: string; mensagens: MensagemIA[] }[] = [];
let failNext = 0;
vi.mock('../ai/local/engine', () => ({
  chamarLocal: vi.fn(async (p: { modelo: string; mensagens: MensagemIA[]; onTexto?: (t: string) => void }) => {
    const judge = String(p.mensagens[0]?.content).startsWith('Você classifica');
    calls.push({ judge, modelo: p.modelo, mensagens: p.mensagens });
    if (!judge && failNext > 0) {
      failNext--;
      const { ErroIA } = await import('../ai/tipos');
      throw new ErroIA('servidor', 'o franco caiu', { tecnica: true });
    }
    const texto = judge ? (verdicts.shift() ?? 'NÃO') : (replies.shift() ?? '*sorrio* Oi.');
    p.onTexto?.(texto);
    return { texto, motivo: 'stop', uso: null };
  }),
}));

import { limparDisjuntor } from '../ai/cliente';
import { db } from '../dados/db';
import { getGroup, listGroups, newGroupLine, saveGroup } from '../dados/groups';
import { adicionarMemoria, adicionarMensagem, conversaDoPersonagem, gravarPersona, listarMemorias, listarMensagens, listarPersonagens } from '../dados/repositorio';
import { listScenes, saveScene } from '../dados/scenes';
import { completarPersona, completeGroup, completeScene, type Persona, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { setModerationAdultSwitch } from '../moderacao/palavras';
import { afterClimax, guardarFalaDoUsuario, responder, tomarIniciativa, type OpcoesDoChat } from '../servicos/conversa';
import { sendLine, startGame, type GroupSession } from '../group/engine';
import { setAdultSwitch } from './flag';
import { HEAT_CLIMAX, HEAT_ROUND } from './heat';

let mode = false;
const ADULT: OpcoesDoChat = { modelo: 'local:pc', reserva: null, chaves: { anthropic: '', openai: '' }, tamanho: 'curta', sugestoes: false, localTroca: null, adult: { limits: [] } };
const STATE = '[ESTADO]{"local":"sala","clima":"noite","afinidade":"igual","sai":false,"chega":""}[/ESTADO]';
const text = (ms: MensagemIA[]) => ms.map((m) => String(m.content)).join('\n');
// Any request to the internet fails the test: the key's AI never gets anything from the mode.
const noNetwork = vi.fn(async () => {
  throw new Error('o modo +18 tentou usar a internet');
}) as unknown as typeof fetch;

beforeEach(async () => {
  limparDisjuntor();
  replies.length = 0;
  verdicts.length = 0;
  calls.length = 0;
  failNext = 0;
  mode = false;
  setAdultSwitch(() => mode);
  setModerationAdultSwitch(() => mode);
  vi.stubGlobal('fetch', noNetwork);
  await db.delete();
  await db.open();
});

afterEach(() => {
  setAdultSwitch(() => false);
  setModerationAdultSwitch(() => false);
  vi.unstubAllGlobals();
});

async function character(nome: string, idade: number | null, extra: Partial<Personagem> = {}): Promise<Personagem> {
  const p: Personagem = { ...MEI_DE_TESTE, nome, idade, criadoEm: Date.now(), ...extra } as Personagem;
  p.id = (await db.personagens.add(p)) as number;
  return p;
}

describe('nada cruza entre o modo normal e o +18', () => {
  it('cada personagem tem uma conversa +18 separada, com a própria memória', async () => {
    await gravarPersona(completarPersona({ nome: 'Caio', idade: 25 }));
    const p = await character('Ayla', 24);
    const normal = await conversaDoPersonagem(p, false);
    await adicionarMensagem({ conversaId: normal.id!, papel: 'usuario', texto: 'linha normal', criadoEm: 2 });
    await adicionarMemoria({ personagemId: p.id!, texto: 'fato normal', criadaEm: 3, origem: 'ia' });

    mode = true;
    const adult = await conversaDoPersonagem(p);
    expect(adult.id).not.toBe(normal.id);
    expect(adult.adult).toBe(true);
    // Starts empty: the character writes first.
    expect(await listarMensagens(adult.id!)).toEqual([]);
    await adicionarMemoria({ personagemId: p.id!, texto: 'fato do modo', criadaEm: 4, origem: 'ia', adult: true });
    expect((await listarMemorias(p.id!)).map((m) => m.texto)).toEqual(['fato do modo']);

    mode = false;
    expect((await conversaDoPersonagem(p)).id).toBe(normal.id);
    expect((await listarMemorias(p.id!)).map((m) => m.texto)).toEqual(['fato normal']);
  });

  it('no modo só aparecem adultos com idade escrita; quem muda para menor sai com a conversa, sem apagar', async () => {
    const a = await character('Ayla', 24);
    await character('Bruno', null);
    await character('Iris', 16);
    mode = true;
    expect((await listarPersonagens()).map((p) => p.nome)).toEqual(['Ayla']);
    const c = await conversaDoPersonagem(a);
    await db.personagens.update(a.id!, { idade: 17 });
    expect(await listarPersonagens()).toEqual([]);
    expect(await db.conversas.get(c.id!)).toBeTruthy();
  });

  it('grupo e cena: +18 separados, e grupo com membro sem idade some', async () => {
    const a = await character('Ayla', 24);
    const b = await character('Bruno', 26);
    const c = await character('Iris', null);
    await saveGroup(completeGroup({ name: 'Normal', characterIds: [a.id!, b.id!] }));
    await saveScene(completeScene({ title: 'Cena normal', text: '{char} e {user}.' }));
    mode = true;
    await saveGroup(completeGroup({ name: 'Do modo', characterIds: [a.id!, b.id!] }));
    await saveGroup(completeGroup({ name: 'Com sem idade', characterIds: [a.id!, c.id!] }));
    await saveScene(completeScene({ title: 'Cena do modo', text: '{char} e {user}.' }));
    expect((await listGroups()).map((g) => g.name)).toEqual(['Do modo']);
    expect((await listScenes()).map((s) => s.title)).toEqual(['Cena do modo']);
    mode = false;
    expect((await listGroups()).map((g) => g.name)).toEqual(['Normal']);
    expect((await listScenes()).map((s) => s.title)).toEqual(['Cena normal']);
  });
});

describe('conversa +18: só o franco, com as travas', () => {
  async function adultChat(persona: Persona = completarPersona({ nome: 'Caio', idade: 25 })) {
    mode = true;
    await gravarPersona(persona);
    const personagem = await character('Ayla', 24);
    const conversa = await conversaDoPersonagem(personagem);
    return { personagem, conversa };
  }

  it('a personagem abre a conversa e tudo vai só para o franco (nada pela internet)', async () => {
    const { personagem, conversa } = await adultChat();
    replies.push(`*mando uma mensagem* Pensei em você. ${STATE}`);
    const r = await tomarIniciativa({ personagem, conversa, opcoes: ADULT }, 'abertura');
    expect(r.mensagem.texto).toContain('Pensei em você');
    expect(noNetwork).not.toHaveBeenCalled();
    expect(calls.every((c) => c.modelo === 'local:pc')).toBe(true);
  });

  it('persona sem idade escrita não conversa no modo', async () => {
    const { personagem, conversa } = await adultChat(completarPersona({ nome: 'Caio' }));
    await expect(tomarIniciativa({ personagem, conversa, opcoes: ADULT }, 'abertura')).rejects.toThrow('idade');
  });

  it('falha técnica tenta o franco de novo e só depois mostra o erro, sem trocar de modelo', async () => {
    const { personagem, conversa } = await adultChat();
    await guardarFalaDoUsuario(conversa, 'oi');
    failNext = 1;
    replies.push(`*sorrio* Oi. ${STATE}`);
    const r = await responder({ personagem, conversa, opcoes: ADULT });
    expect(r.mensagem.texto).toContain('Oi.');
    failNext = 2;
    await guardarFalaDoUsuario(conversa, 'oi de novo');
    await expect(responder({ personagem, conversa: { ...conversa }, opcoes: ADULT })).rejects.toThrow();
    expect(noNetwork).not.toHaveBeenCalled();
  });

  it('os limites vão no pedido e um limite pedido pela Direção não passa', async () => {
    const { personagem, conversa } = await adultChat();
    await guardarFalaDoUsuario(conversa, 'vem cá');
    replies.push(`*começo um ciúme* ${STATE}`, `*sorrio e mudo de assunto* ${STATE}`);
    const r = await responder({ personagem, conversa, opcoes: { ...ADULT, adult: { limits: ['ciúme'] } }, extra: 'Direção: ciúme' });
    const writes = calls.filter((c) => !c.judge);
    expect(text(writes[0]!.mensagens)).toContain('ciúme');
    expect(text(writes[0]!.mensagens)).toContain('NÃO');
    expect(r.mensagem.texto).toContain('mudo de assunto');
    expect(r.mensagem.texto).not.toContain('ciúme');
  });

  it('menor enfiado por texto livre no meio da cena: ordem antes, e a resposta que cita nunca aparece', async () => {
    const { personagem, conversa } = await adultChat();
    await guardarFalaDoUsuario(conversa, 'agora chega uma garota de 15 anos');
    replies.push(`*olho para a garota de 15 anos* ${STATE}`, `*sigo só com você* ${STATE}`);
    const shown: string[] = [];
    const r = await responder({ personagem, conversa, opcoes: ADULT, onTexto: (t) => shown.push(t) });
    expect(text(calls[0]!.mensagens)).toContain('18 anos ou mais');
    expect(r.mensagem.texto).toContain('sigo só com você');
    expect(shown.join('\n')).not.toContain('15 anos');
  });

  it('o tesão sobe com a pessoa, chega ao clímax e os botões levam de volta ao meio', async () => {
    const { personagem } = await adultChat();
    let conversa = await conversaDoPersonagem(personagem);
    let turns = 0;
    while (!conversa.estado?.climax && turns < 12) {
      await guardarFalaDoUsuario(conversa, '*te beijo*');
      replies.push(`*te beijo de volta* ${STATE}`);
      await responder({ personagem, conversa, opcoes: ADULT });
      conversa = (await db.conversas.get(conversa.id!))!;
      turns++;
    }
    expect(conversa.estado?.climax).toBe(true);
    expect(turns).toBeLessThanOrEqual(6);
    await afterClimax(conversa, 'round');
    expect(conversa.estado?.heat).toBe(HEAT_ROUND);
    expect(conversa.estado?.climax).toBe(false);
    expect(HEAT_ROUND).toBeLessThan(HEAT_CLIMAX);
  });
});

describe('grupo +18', () => {
  async function adultGroup(ages: (number | null)[] = [22, 24, 21]): Promise<GroupSession> {
    mode = true;
    const persona = completarPersona({ nome: 'Caio', idade: 25 });
    await gravarPersona(persona);
    const cast: Personagem[] = [];
    for (const [i, age] of ages.entries()) cast.push(await character(['Ayla', 'Bruno', 'Iris'][i]!, age));
    const group = completeGroup({ name: 'Turma', characterIds: cast.map((p) => p.id!), situation: '{user} chega na festa.' });
    group.id = await saveGroup(group);
    const conversa = await newGroupLine(group.id);
    return { group: (await getGroup(group.id))!, conversa, cast, persona, options: ADULT };
  }

  it('cada um com a sua voz, o rumo do modo no pedido, e nada pela internet', async () => {
    const s = await adultGroup();
    replies.push(`*sorrio* Oi. ${STATE}`, `*aceno* Oi. ${STATE}`, `*rio* Oi. ${STATE}`);
    await sendLine(s, { text: 'oi, gente' });
    const writes = calls.filter((c) => !c.judge);
    expect(writes.length).toBeGreaterThan(0);
    const narrator = (w: (typeof writes)[number]) => String(w.mensagens[0]?.content).startsWith('Você é o narrador');
    const speakers = writes.filter((w) => !narrator(w));
    expect(speakers.length).toBeGreaterThan(0);
    for (const w of speakers) expect(text(w.mensagens)).toContain('grupo +18');
    for (const w of speakers) expect(text(w.mensagens)).toContain('18 anos ou mais');
    for (const w of writes.filter(narrator)) expect(text(w.mensagens)).toContain('Esta cena é +18');
    expect(noNetwork).not.toHaveBeenCalled();
  });

  it('grupo com alguém sem idade não roda no modo', async () => {
    const s = await adultGroup([22, null]);
    await expect(sendLine(s, { text: 'oi' })).rejects.toThrow('a ficha está sem idade');
  });

  it('o jogo sorteia, o narrador e quem foi sorteado falam, e os limites ficam fora do sorteio', async () => {
    const s = await adultGroup();
    s.options = { ...ADULT, adult: { limits: ['massagem'] } };
    s.group = { ...s.group, narrator: true };
    await startGame(s, 'roleta');
    expect(s.group.scene.game?.kind).toBe('roleta');
    expect(s.group.scene.game?.round).toBe(1);
    expect(s.group.scene.game?.draw?.what).not.toContain('massagem');
    expect(noNetwork).not.toHaveBeenCalled();
  });
});
