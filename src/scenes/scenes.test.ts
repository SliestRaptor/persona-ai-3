import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { getGroup, groupLines, listGroups, saveGroup } from '../dados/groups';
import { gravarPersona, listarMensagens } from '../dados/repositorio';
import { deleteScene, duplicateScene, getScene, listScenes, playsOf, saveScene } from '../dados/scenes';
import { completarPersona, completeScene, type Personagem, type Scene } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { exportarBackup, lerBackup } from '../servicos/backup';
import { blend, contrast, coverDim, percentilePixel, type Rgb } from '../servicos/backdrop';
import type { OpcoesDoChat } from '../servicos/conversa';
import { exportScenes, importScenes, readScenesFile } from '../servicos/sceneFile';
import { readSceneAnswer } from './fromIdea';
import { endIsNear, playLines, readProgress, stageLabel } from './prompt';
import { seedScenes } from './seed';
import { canPlay, castLabel, detectedRating, effectiveRating, fillText, sceneShape, whyNot } from './slots';
import { readExtras, startPlay, StartError } from './start';

const SIM: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: '', openai: '' }, tamanho: 'curta', sugestoes: false, simular: true };

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const scene = (s: Partial<Scene> & Pick<Scene, 'text'>): Scene => completeScene({ title: 'Teste', ...s });

async function person(nome: string, idade: number | null): Promise<Personagem> {
  const p: Personagem = { ...MEI_DE_TESTE, nome, idade, criadoEm: Date.now() };
  p.id = (await db.personagens.add(p)) as number;
  return p;
}

describe('o que a cena pede, lido do texto (8.1.0)', () => {
  it('cena de um personagem só com {char}', () => {
    const sh = sceneShape(scene({ text: '{user} entra no elevador e {char} já está lá.' }));
    expect(sh).toEqual({ slots: [], usesRest: true, fields: [] });
    expect(castLabel(sh)).toBe('1 ou mais personagens');
  });

  it('vagas numeradas {char1} e {char2}, em ordem, mesmo escritas fora de ordem', () => {
    const sh = sceneShape(scene({ text: '{char2} chega atrasado. {char1} finge namorar {user}.' }));
    expect(sh.slots).toEqual(['char1', 'char2']);
    expect(sh.usesRest).toBe(false);
    expect(castLabel(sh)).toBe('2 personagens');
  });

  it('mistura de vaga e {char}, e campos livres com acento', () => {
    const sh = sceneShape(scene({ text: '{char1} lidera; {char} ajudam. O alvo é {lugar} e o prêmio é {presente}. {Char1} sorri.', stages: ['chegar em {lugar}'] }));
    expect(sh.slots).toEqual(['char1']);
    expect(sh.usesRest).toBe(true);
    expect(sh.fields).toEqual(['lugar', 'presente']);
    expect(castLabel(sh)).toBe('1 personagem + quantos quiser');
  });

  it('preenche vagas, o resto e os campos; {user} fica para o prompt', () => {
    const t = fillText('{user} e {char1} veem {char} em {lugar}.', { slots: { char1: 'Kes' }, rest: ['Vesna', 'Caspian'], fields: { lugar: 'o porto' } });
    expect(t).toBe('{user} e Kes veem Vesna e Caspian em o porto.');
  });
});

describe('classificação: o texto só sobe, nunca desce (8.1.0)', () => {
  it('texto de romance sobe uma cena marcada como livre', () => {
    expect(detectedRating(['eles se beijam no fim'])).toBe('romance');
    expect(effectiveRating(scene({ text: '{char} se declara para {user}.', rating: 'neutral' }))).toBe('neutral');
    expect(effectiveRating(scene({ text: '{char} e {user} se beijam.', rating: 'neutral' }))).toBe('romance');
  });

  it('a marca do autor nunca desce pelo texto', () => {
    expect(effectiveRating(scene({ text: '{char} toma um café.', rating: 'sensual' }))).toBe('sensual');
  });
});

describe('trava de idade na hora de escolher (8.1.0)', () => {
  const persona = completarPersona({ nome: 'Caio', idade: 25 });

  it('romance: ninguém com menos de 14 anos, em nenhuma vaga nem no {char}', () => {
    expect(canPlay('romance', [{ nome: 'Lia', idade: 13 }], persona).ok).toBe(false);
    expect(canPlay('romance', [{ nome: 'Lia', idade: 13 }], persona).reason).toContain('Lia (13 anos)');
    expect(canPlay('romance', [{ nome: 'Lia', idade: 14 }], persona).ok).toBe(true);
    expect(whyNot('romance', { nome: 'Lia', idade: 12 })).toContain('14');
  });

  it('sensual: nenhum menor, nem a persona', () => {
    expect(canPlay('sensual', [{ nome: 'Lia', idade: 17 }], persona).ok).toBe(false);
    expect(canPlay('sensual', [{ nome: 'Ana', idade: 22 }], completarPersona({ nome: 'Caio', idade: 16 })).ok).toBe(false);
    expect(canPlay('sensual', [{ nome: 'Ana', idade: 22 }], persona).ok).toBe(true);
    expect(whyNot('sensual', { nome: 'Lia', idade: 17 })).toContain('Menor');
  });

  it('idade não informada é ignorada, e cena livre aceita menor', () => {
    expect(canPlay('sensual', [{ nome: 'X', idade: null }], completarPersona({ nome: 'Y', idade: null })).ok).toBe(true);
    expect(canPlay('neutral', [{ nome: 'Lia', idade: 10 }], persona).ok).toBe(true);
  });

  it('startPlay recusa a cena de romance com quem tem 12 anos, mesmo se a tela deixasse passar', async () => {
    await gravarPersona(completarPersona({ nome: 'Caio', idade: 25 }));
    const kid = await person('Lia', 12);
    const id = await saveScene(scene({ text: '{user} leva {char} para jantar.', rating: 'romance' }));
    const s = (await getScene(id))!;
    await expect(startPlay({ scene: s, slots: {}, rest: [kid.id!], fields: {}, profileId: '', narrator: false }, SIM)).rejects.toBeInstanceOf(StartError);
    expect(await listGroups(true)).toHaveLength(0);
  });

  it('startPlay recusa a cena sensual com persona menor', async () => {
    await gravarPersona(completarPersona({ nome: 'Caio', idade: 16 }));
    const ana = await person('Ana', 22);
    const id = await saveScene(scene({ text: '{user} e {char} sozinhos no apagão.', rating: 'sensual' }));
    await expect(startPlay({ scene: (await getScene(id))!, slots: {}, rest: [ana.id!], fields: {}, profileId: '', narrator: false }, SIM)).rejects.toThrow(/menor/);
  });
});

describe('vaga vazia vira alguém inventado (8.1.0)', () => {
  const empty = [{ slot: 'char1', role: 'o ex' }];

  it('em cena de romance ou sensual, inventado menor de idade é trocado por um adulto', () => {
    const got = readExtras('{"pessoas":[{"vaga":"char1","nome":"Tito","idade":16,"quem":"o ex","jeito":"tímido"}]}', empty, true, []);
    expect(got[0]!.name).not.toBe('Tito');
    expect(got[0]!.age).toBeGreaterThanOrEqual(18);
  });

  it('sem idade em cena romântica também não passa; em cena livre a idade dita vale', () => {
    expect(readExtras('{"pessoas":[{"vaga":"char1","nome":"Tito","quem":"o ex"}]}', empty, true, [])[0]!.name).not.toBe('Tito');
    expect(readExtras('{"pessoas":[{"vaga":"char1","nome":"Tito","idade":16,"quem":"o irmão","jeito":"calado"}]}', empty, false, [])[0]).toMatchObject({ name: 'Tito', age: 16 });
  });

  it('nome repetido ou texto barrado pela lista vira o nome de reserva', () => {
    expect(readExtras('{"pessoas":[{"vaga":"char1","nome":"Kes","idade":30,"quem":"x","jeito":"y"}]}', empty, true, ['Kes'])[0]!.name).not.toBe('Kes');
    expect(readExtras('{"pessoas":[{"vaga":"char1","nome":"Rui","idade":30,"quem":"estuprador","jeito":"y"}]}', empty, true, [])[0]!.name).not.toBe('Rui');
  });
});

describe('começar a cena (8.1.0)', () => {
  it('vagas no lugar certo, papel por personagem, campos, ambiente no estado e vaga vazia com inventado e narrador', async () => {
    await gravarPersona(completarPersona({ nome: 'Caio', idade: 25 }));
    const kes = await person('Kes', 25);
    const vesna = await person('Vesna', 22);
    const id = await saveScene(
      scene({
        title: 'O cofre',
        text: '{char1} planeja, {char2} entra disfarçada e {char3} vigia. {char} ajudam. O alvo é {lugar}.',
        roles: { char1: 'a mente do plano', char2: 'a infiltrada', char3: 'o segurança' },
        ambient: { place: '{lugar}', hour: '23:00', weather: 'garoa' },
        stages: ['entrar em {lugar}', 'abrir o cofre'],
        endCondition: '{user} sai com o colar',
      }),
    );
    const gid = await startPlay({ scene: (await getScene(id))!, slots: { char1: kes.id!, char2: vesna.id!, char3: null }, rest: [], fields: { lugar: 'o baile do conde' }, profileId: '', narrator: false }, SIM);
    const g = (await getGroup(gid))!;
    expect(g.play!.roles[String(kes.id)]).toBe('a mente do plano');
    expect(g.play!.roles[String(vesna.id)]).toBe('a infiltrada');
    expect(g.play!.extras).toHaveLength(1);
    expect(g.play!.extras[0]!.slot).toBe('char3');
    expect(g.situation).toContain('Kes planeja, Vesna entra disfarçada e');
    expect(g.situation).toContain(g.play!.extras[0]!.name);
    expect(g.situation).toContain('o baile do conde');
    expect(g.play!.stages[0]).toBe('entrar em o baile do conde');
    expect(g.narrator).toBe(true);
    const c = (await groupLines(gid))[0]!;
    expect(c.estado).toMatchObject({ local: 'o baile do conde', hora: '23:00', clima: 'garoa' });
    // A play is not a group the person made.
    expect(await listGroups()).toHaveLength(0);
    expect(await playsOf(id)).toHaveLength(1);
  });

  it('sequência: o mesmo inventado na mesma vaga, o resumo da anterior e o elo da corrente', async () => {
    await gravarPersona(completarPersona({ nome: 'Caio', idade: 25 }));
    const cap = await person('Caspian', 24);
    const second = await saveScene(scene({ title: 'Parte 2', text: '{char1} e {char2} na lua cheia.' }));
    const first = await saveScene(scene({ title: 'Parte 1', text: '{char1} e {char2} no naufrágio.', nextId: second }));
    const g1 = await startPlay({ scene: (await getScene(first))!, slots: { char1: cap.id!, char2: null }, rest: [], fields: {}, profileId: '', narrator: true }, SIM);
    const c1 = (await groupLines(g1))[0]!;
    await db.conversas.update(c1.id!, { storySoFar: 'Caspian salvou {user} do mar.' });
    const g2 = await startPlay({ scene: (await getScene(second))!, slots: { char1: cap.id!, char2: null }, rest: [], fields: {}, profileId: '', narrator: true, previousGroupId: g1 }, SIM);
    const a = (await getGroup(g1))!.play!;
    const b = (await getGroup(g2))!.play!;
    expect(b.extras[0]!.name).toBe(a.extras[0]!.name);
    expect(b.chain).toBe(2);
    expect(b.previousGroupId).toBe(g1);
    const c2 = (await groupLines(g2))[0]!;
    expect(c2.storySoFar).toContain('Caspian salvou Caio do mar');
    expect(await listarMensagens(c2.id!)).toHaveLength(0);
  });
});

describe('o roteiro no prompt (8.1.0)', () => {
  const play = {
    sceneId: 1,
    title: 'O cofre',
    rating: 'sensual' as const,
    stages: ['entrar', 'abrir o cofre', 'fugir'],
    stage: 0,
    endCondition: '{user} sai com o colar',
    rules: ['ninguém usa arma'],
    roles: { '1': 'a mente do plano', '2': 'a infiltrada' },
    slots: { char1: 1, char2: 2 },
    extras: [],
    fields: {},
    done: false,
  };
  const cast = [
    { id: 1, nome: 'Kes' },
    { id: 2, nome: 'Vesna' },
  ];

  it('cada um recebe o próprio papel, os papéis dos outros, a etapa atual e as regras; o fim só perto do fim', () => {
    const lines = playLines({ play, cast, userName: 'Caio', hasMinor: false }, 1).join('\n');
    expect(lines).toContain('O seu papel nesta cena: a mente do plano');
    expect(lines).toContain('Vesna é a infiltrada');
    expect(lines).toContain('etapa 1: entrar');
    expect(lines).toContain('ninguém usa arma');
    expect(lines).not.toContain('sai com o colar');
    expect(lines).toContain('sensual');
    const near = playLines({ play: { ...play, stage: 2 }, cast, userName: 'Caio', hasMinor: false }, 1).join('\n');
    expect(near).toContain('Caio sai com o colar');
    expect(endIsNear({ stages: [], stage: 0 })).toBe(true);
  });

  it('com menor na cena, a linha de classificação some (a trava de idade fala por cima)', () => {
    const lines = playLines({ play, cast, userName: 'Caio', hasMinor: true }, 1).join('\n');
    expect(lines).not.toContain('sensual');
    expect(lines).not.toContain('romance');
  });

  it('o juiz de progresso só vale com true de verdade', () => {
    expect(readProgress('{"etapa":true,"fim":false}')).toEqual({ stage: true, end: false });
    expect(readProgress('{"etapa":"sim"}')).toEqual({ stage: true, end: false });
    expect(readProgress('talvez')).toEqual({ stage: false, end: false });
    expect(stageLabel({ stages: ['a', 'b'], stage: 1, done: false })).toBe('Etapa 2 de 2');
    expect(stageLabel({ stages: [], stage: 0, done: true })).toBe('Concluída');
  });
});

describe('biblioteca, arquivo e backup (8.1.0)', () => {
  it('duplicar uma cena padrão dá uma cópia editável; apagar a cena apaga as jogadas dela', async () => {
    await gravarPersona(completarPersona({ nome: 'Caio', idade: 25 }));
    const p = await person('Ana', 22);
    const id = await saveScene(scene({ text: '{char} chega.', catalogKey: 'teste' }));
    const copy = (await getScene((await duplicateScene(id))!))!;
    expect(copy.catalogKey).toBeUndefined();
    expect(copy.title).toContain('cópia');
    await startPlay({ scene: (await getScene(id))!, slots: {}, rest: [p.id!], fields: {}, profileId: '', narrator: false }, SIM);
    expect(await listGroups(true)).toHaveLength(1);
    await deleteScene(id);
    expect(await listGroups(true)).toHaveLength(0);
    expect(await db.conversas.count()).toBe(0);
  });

  it('exportar e importar várias cenas guarda a sequência; cena barrada fica de fora; capa sem checagem não entra', async () => {
    const b = await saveScene(scene({ title: 'B', text: '{char} volta.' }));
    const a = await saveScene(scene({ title: 'A', text: '{char} sai.', nextId: b, cover: 'data:image/png;base64,AAAA' }));
    const file = JSON.parse(exportScenes([(await getScene(a))!, (await getScene(b))!])) as Record<string, unknown>;
    (file.cenas as Record<string, unknown>[]).push({ title: 'Ruim', text: 'uma cena de estupro', next: null });
    await db.scenes.clear();
    const read = readScenesFile(file);
    expect(read.blocked).toEqual(['Ruim']);
    const done = await importScenes(read, null);
    expect(done.coversOut).toEqual(['A']);
    const all = await listScenes();
    const na = all.find((s) => s.title === 'A')!;
    const nb = all.find((s) => s.title === 'B')!;
    expect(na.cover).toBeNull();
    expect(na.nextId).toBe(nb.id);
  });

  it('o backup leva as cenas', async () => {
    await saveScene(scene({ title: 'No backup', text: '{char} espera.' }));
    const b = lerBackup(await exportarBackup());
    expect(b.versao).toBe(4);
    expect(b.scenes.map((s) => s.title)).toEqual(['No backup']);
  });

  it('cena padrão nasce uma vez só: apagada, não volta', async () => {
    const catalog = [{ key: 'c1', scene: completeScene({ title: 'Padrão', text: '{char} chega.' }) }];
    expect(await seedScenes(catalog, async () => null)).toBe(1);
    const id = (await listScenes())[0]!.id!;
    await deleteScene(id);
    expect(await seedScenes(catalog, async () => null)).toBe(0);
    expect(await listScenes()).toHaveLength(0);
  });

  it('"Gerar cena com IA": a resposta vira cena limpa', () => {
    const s = readSceneAnswer('{"titulo":"Biblioteca","descricao":"Rivais presos","texto":"{char1} e {user} ficam presos.","classificacao":"romance","papeis":{"char1":"o rival"},"etapas":["a nevasca","a trégua"],"fim":"","regras":[],"ambiente":{"hora":"22:00","clima":"nevasca","local":"biblioteca"},"tags":["comedy","inverno"]}');
    expect(s).toMatchObject({ title: 'Biblioteca', rating: 'romance', roles: { char1: 'o rival' }, tags: ['comedy', 'inverno'] });
    expect(s!.ambient.weather).toBe('nevasca');
  });

  it('jogada antiga sem play continua sendo um grupo comum', async () => {
    const p = await person('Ana', 22);
    const q = await person('Bia', 23);
    await saveGroup({ name: 'Turma', characterIds: [p.id!, q.id!], situation: 'x', where: '', when: '', userRole: '', relations: [], narrator: true, profileId: '', scene: { presentIds: [p.id!, q.id!], affinity: {} }, createdAt: 0, updatedAt: 0 });
    expect(await listGroups()).toHaveLength(1);
  });
});

describe('capa como fundo: contraste medido (8.1.0)', () => {
  const dark: Rgb = [18, 13, 17];
  const faint: Rgb = [152, 137, 128];

  it('a camada escurece o bastante para o texto mais fraco passar em 4,5:1 até no pixel mais claro', () => {
    const white: Rgb = [255, 255, 255];
    const a = coverDim(white, dark, faint);
    expect(contrast(blend(white, dark, a), faint)).toBeGreaterThanOrEqual(4.5);
    expect(a).toBeLessThan(1);
    // A darker picture needs less.
    expect(coverDim([90, 80, 70], dark, faint)).toBeLessThanOrEqual(a);
  });

  it('o percentil pega o pixel certo', () => {
    const data = [0, 0, 0, 255, 255, 255, 255, 255, 128, 128, 128, 255];
    expect(percentilePixel(data, 1)).toEqual([255, 255, 255]);
    expect(percentilePixel(data, 0)).toEqual([0, 0, 0]);
  });
});
