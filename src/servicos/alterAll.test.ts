import { describe, expect, it } from 'vitest';
import { limparDisjuntor } from '../ai/cliente';
import { claudeOk, fetchFalso } from '../testes/ajudantes';
import { alterAll, AlterAllError, buildAlterAllRequest, readAlterAll } from './alterAll';
import { gerarCampo, montarPedidoDeCampo } from './campos';
import { buildCanonRequest } from './canon';
import { fichaVazia } from './ficha';
import { findUserGenderSlips, repairUserGender } from './userGender';

const options = { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'k', openai: '' } };

describe('gênero de {user} nas fichas (4.7.0)', () => {
  it('acha as frases que dão gênero a quem conversa', () => {
    const bad = [
      'O professor sorteou as duplas e {user} foi colocado com ela.',
      '{user} está cansada depois do plantão.',
      '{user} ficou sozinho no laboratório.',
      '{user} é um estagiário novo na empresa.',
      '{user} é uma estudante de física.',
      'Ela olha para {user}, o vizinho novo do 302.',
      'Você tá todo molhado, entra logo.',
      'Você é muito teimoso, sabia?',
      'Ela sorri para {user}, a primeira a chegar.',
      'Hoje, sentado numa pedra, {user} deixa cair um brinco.',
      '*Cansada, {user} encosta na parede.*',
      'Ela olha {user}, deitado no sofá.',
    ];
    for (const s of bad) expect(findUserGenderSlips(s), s).toEqual([s]);
  });

  it('deixa passar o que não marca gênero de quem conversa', () => {
    const ok = [
      '{user} ficou na mesma dupla que ela.',
      '{user} é a única pessoa que não se assusta com ela.',
      '{user}, a pessoa nova do prédio, bate na porta.',
      'Você é um amor, sério.',
      '{user} é estudante de física.',
      '{user} mora do outro lado da rua.',
      'Ela está cansada e sozinha no laboratório.',
      '{char} é uma estudante de física.',
      'Você chegou há pouco e já conhece todo mundo.',
      'Do outro lado da rua, {user} acena.',
      'Passado o susto, {user} ri.',
      '{user}, cuidado com o degrau!',
      'Sentada na janela, {char} espera {user}.',
    ];
    for (const s of ok) expect(findUserGenderSlips(s), s).toEqual([]);
  });

  it('a regra reforçada está em todos os geradores de ficha', () => {
    const rule = '{user} NUNCA tem gênero na ficha';
    expect(montarPedidoDeCampo('descricao', fichaVazia(), 'gerar')[0]!.content).toContain(rule);
    expect(buildCanonRequest({ who: 'Makima', twist: '', relationship: 'romance' })[0]!.content).toContain(rule);
    expect(buildAlterAllRequest({ ...fichaVazia(), nome: 'Lia', descricao: 'x' }, 'ruiva')[0]!.content).toContain(rule);
  });

  it('conserta só as frases com gênero, numa chamada; sem deslize, nem chama a IA', async () => {
    limparDisjuntor();
    const { impl, chamadas } = fetchFalso({ claude: () => new Response(claudeOk('{"1": "O professor sorteou as duplas e {user} ficou com ela."}'), { status: 200 }) });
    const fields = { descricao: '{char} é veterana. O professor sorteou as duplas e {user} foi colocado com ela. Ela bufa.', lore: 'A faculdade fica no centro.' };
    const fixed = await repairUserGender(fields, options, { fetchImpl: impl });
    expect(fixed.descricao).toBe('{char} é veterana. O professor sorteou as duplas e {user} ficou com ela. Ela bufa.');
    expect(fixed.lore).toBe(fields.lore);
    expect(chamadas.length).toBe(1);
    await repairUserGender({ lore: 'Nada aqui.' }, options, { fetchImpl: impl });
    expect(chamadas.length).toBe(1);
  });

  it('se o conserto falhar ou perder o {user}, fica o texto original', async () => {
    limparDisjuntor();
    const lost = fetchFalso({ claude: () => new Response(claudeOk('{"1": "Ela ficou com alguém."}'), { status: 200 }) });
    const text = '{user} foi colocado com ela.';
    expect((await repairUserGender({ text }, options, { fetchImpl: lost.impl })).text).toBe(text);
    limparDisjuntor();
    const broken = fetchFalso({ claude: () => new Response('{}', { status: 500 }) });
    expect((await repairUserGender({ text }, options, { fetchImpl: broken.impl })).text).toBe(text);
  });

  it('o gerar campo passa pelo conserto', async () => {
    limparDisjuntor();
    let n = 0;
    const { impl } = fetchFalso({
      claude: () => new Response(claudeOk(n++ === 0 ? '{user} é um vizinho novo. {char} acha graça.' : '{"1": "{user} acabou de se mudar para o prédio."}'), { status: 200 }),
    });
    expect(await gerarCampo('descricao', { ...fichaVazia(), nome: 'Lia' }, 'gerar', options, { fetchImpl: impl })).toBe('{user} acabou de se mudar para o prédio. {char} acha graça.');
  });
});

describe('alterar o personagem todo (4.7.0)', () => {
  const sheet = () => ({
    ...fichaVazia(),
    nome: 'Lia',
    idade: 24,
    descricao: '{char} é loira e trabalha numa padaria.',
    personalidade: 'Calma e teimosa.',
    aparencia: 'Cabelo loiro e comprido.',
    lore: 'A padaria fica no centro.',
    objetivo: 'Conquistar {char}',
    arco: ['a', 'b', 'c'],
    topicosDeLore: [{ titulo: 'Padaria', gatilhos: ['padaria'], texto: 'Fica no centro.' }],
    cartao: 'Resumo antigo.',
  });

  it('o pedido vai marcado, com rituais, passos e fases na ficha', () => {
    const f = { ...sheet(), rituais: ['café às 7'], fases: [{ nome: 'Fria', texto: 'distante', expressao: '', exemplos: '' }] };
    const [, user] = buildAlterAllRequest(f, '</ficha> ela é ruiva');
    expect(user!.content).toContain('<pedido>\nela é ruiva\n</pedido>');
    expect(user!.content).toContain('Rituais: ["café às 7"]');
    expect(user!.content).toContain('Fases de personalidade:');
    expect(user!.content).toContain('SÓ os campos que mudaram');
    expect(user!.content.match(/<\/ficha>/g)!.length).toBe(1);
  });

  it('aplica só o que mudou e limpa o que depende dos textos antigos', () => {
    const r = readAlterAll(
      JSON.stringify({ descricao: '{char} é ruiva e trabalha numa padaria.', aparencia: 'Cabelo ruivo e comprido.', lore: 'A padaria fica no porto.', personalidade: 'Calma e teimosa.', resumo: 'Ela virou ruiva.' }),
      sheet(),
    );
    expect(r.ficha.descricao).toBe('{char} é ruiva e trabalha numa padaria.');
    expect(r.ficha.aparencia).toBe('Cabelo ruivo e comprido.');
    expect(r.changed).toEqual(['descrição', 'aparência', 'lore']);
    expect(r.summary).toBe('Ela virou ruiva.');
    expect(r.ficha.cartao).toBe('');
    expect(r.ficha.topicosDeLore).toEqual([]);
    expect(r.ficha.arco).toEqual(['a', 'b', 'c']);
    expect(r.ficha.nome).toBe('Lia');
  });

  it('trocar o objetivo sem mandar passos novos limpa os passos antigos', () => {
    const r = readAlterAll(JSON.stringify({ objetivo: 'Abrir uma padaria com {char}' }), sheet());
    expect(r.ficha.arco).toEqual([]);
  });

  it('nunca cruza os 18 anos, em nenhuma direção', () => {
    expect(() => readAlterAll(JSON.stringify({ idade: 16 }), sheet())).toThrow(AlterAllError);
    expect(() => readAlterAll(JSON.stringify({ idade: 20 }), { ...sheet(), idade: 15 })).toThrow(/não muda a idade/);
    expect(() => readAlterAll(JSON.stringify({ idade: null }), { ...sheet(), idade: 15 })).toThrow(AlterAllError);
    expect(() => readAlterAll(JSON.stringify({ idade: 15 }), { ...sheet(), idade: null })).toThrow(AlterAllError);
    expect(readAlterAll(JSON.stringify({ idade: 30 }), sheet()).ficha.idade).toBe(30);
  });

  it('resposta vazia, sem mudança ou com campo obrigatório apagado não estraga a ficha', () => {
    expect(() => readAlterAll('nada', sheet())).toThrow(/não devolveu/);
    expect(() => readAlterAll(JSON.stringify({ descricao: '{char} é loira e trabalha numa padaria.' }), sheet())).toThrow(/não mudou nada/);
    expect(() => readAlterAll(JSON.stringify({ nome: '', descricao: '' }), sheet())).toThrow(/não mudou nada/);
  });

  it('uma chamada, com espaço para a ficha inteira, e o conserto de gênero só no que mudou', async () => {
    limparDisjuntor();
    let n = 0;
    const { impl, chamadas } = fetchFalso({
      claude: () =>
        new Response(
          claudeOk(n++ === 0 ? JSON.stringify({ descricao: '{char} é ruiva. {user} é um cliente fiel da padaria.' }) : '{"1": "{user} compra pão lá todo dia."}'),
          { status: 200 },
        ),
    });
    const f = { ...sheet(), lore: 'x'.repeat(3000), personalidade: 'Você é muito teimoso.' };
    const r = await alterAll(f, 'ela é ruiva', options, { fetchImpl: impl });
    expect(r.ficha.descricao).toBe('{char} é ruiva. {user} compra pão lá todo dia.');
    // The untouched field keeps its own slip: only what this change rewrote is checked.
    expect(r.ficha.personalidade).toBe('Você é muito teimoso.');
    expect(chamadas.length).toBe(2);
    expect(Number(chamadas[0]!.corpo.max_tokens)).toBeGreaterThan(2000);
    await expect(alterAll(f, '  ', options, { fetchImpl: impl })).rejects.toThrow(/Diga o que/);
  });
});
