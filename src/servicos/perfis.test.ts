import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { limparDisjuntor } from '../ai/cliente';
import { db } from '../dados/db';
import { apagarPerfil, criarPerfil, escolherPerfil, gravarAjuste, gravarPersona, lerPerfis, lerPersona, renomearPerfil } from '../dados/repositorio';
import { completarPersona, MAX_TRACOS } from '../dados/tipos';
import { claudeOk, fetchFalso, json, resposta } from '../testes/ajudantes';
import { gerarApelidos, lerApelidos, montarPedidoDeApelidos } from './apelidos';
import { CONJUNTOS_DE_ESTAGIOS } from './relacionamento';

beforeEach(async () => {
  limparDisjuntor();
  await db.delete();
  await db.open();
});

describe('perfis de persona', () => {
  it('o primeiro perfil nasce da persona única das versões anteriores e não se duplica', async () => {
    await gravarAjuste('persona', { nome: 'Caio', sobre: 'Trabalha até tarde.', idade: 30 });
    const leituras = await Promise.all([lerPerfis(), lerPerfis(), lerPerfis(), lerPerfis()]);
    const ids = new Set(leituras.map((a) => a.ativo));
    expect(ids.size).toBe(1);
    expect(leituras[0]!.lista).toHaveLength(1);
    expect(leituras[0]!.lista[0]).toMatchObject({ nome: 'Caio', rotulo: 'Caio', idade: 30 });
  });

  it('sem nada guardado, o perfil nasce vazio com o rótulo "Meu perfil"', async () => {
    const a = await lerPerfis();
    expect(a.lista).toHaveLength(1);
    expect(a.lista[0]!.rotulo).toBe('Meu perfil');
  });

  it('lerPersona devolve só os campos da persona, do perfil ativo', async () => {
    await gravarPersona(completarPersona({ nome: 'Caio', sobre: 'x', tracos: ['Tímido'], apelidos: { Amigos: ['Cai'] } }));
    const p = await lerPersona();
    expect(Object.keys(p).sort()).toEqual(['apelidos', 'genero', 'idade', 'nome', 'sobre', 'tracos']);
    expect(p).toMatchObject({ nome: 'Caio', tracos: ['Tímido'], apelidos: { Amigos: ['Cai'] } });
  });

  it('criar um perfil o torna ativo, e cada perfil guarda a sua persona', async () => {
    await gravarPersona(completarPersona({ nome: 'Caio' }));
    const idNovo = await criarPerfil('Eu na história', completarPersona({ nome: 'Kael', sobre: 'Um mago.' }));
    expect((await lerPerfis()).ativo).toBe(idNovo);
    expect((await lerPersona()).nome).toBe('Kael');
    const primeiro = (await lerPerfis()).lista[0]!;
    await escolherPerfil(primeiro.id);
    expect((await lerPersona()).nome).toBe('Caio');
  });

  it('gravar a persona não muda o rótulo do perfil, e renomear muda só o rótulo', async () => {
    await gravarPersona(completarPersona({ nome: 'Caio' }));
    const id = (await lerPerfis()).ativo;
    await renomearPerfil(id, 'Eu de verdade');
    await gravarPersona(completarPersona({ nome: 'Caio Silva' }));
    const perfil = (await lerPerfis()).lista[0]!;
    expect(perfil).toMatchObject({ rotulo: 'Eu de verdade', nome: 'Caio Silva' });
    await renomearPerfil(id, '   ');
    expect((await lerPerfis()).lista[0]!.rotulo).toBe('Eu de verdade');
  });

  it('o último perfil não sai; apagar o ativo passa para o primeiro que sobrar', async () => {
    const primeiro = (await lerPerfis()).ativo;
    expect(await apagarPerfil(primeiro)).toBe(false);
    const segundo = await criarPerfil('Outro');
    expect((await lerPerfis()).ativo).toBe(segundo);
    expect(await apagarPerfil(segundo)).toBe(true);
    const depois = await lerPerfis();
    expect(depois.lista).toHaveLength(1);
    expect(depois.ativo).toBe(primeiro);
  });

  it('aceita o objeto reativo da tela (proxy) sem DataCloneError', async () => {
    const reativo = new Proxy(
      { nome: 'Caio', sobre: '', idade: null, tracos: new Proxy(['Tímido'], {}), apelidos: { Amigos: new Proxy(['Cai'], {}) } },
      {},
    );
    await expect(gravarPersona(reativo as never)).resolves.toBeUndefined();
    await expect(criarPerfil('Outro', reativo as never)).resolves.toBeTypeOf('string');
    expect((await lerPersona()).apelidos).toEqual({ Amigos: ['Cai'] });
  });

  it(`o limite de traços é ${MAX_TRACOS} (constante usada pela tela)`, () => {
    expect(MAX_TRACOS).toBe(5);
  });
});

describe('apelidos', () => {
  const romance = CONJUNTOS_DE_ESTAGIOS.find((c) => c.id === 'romance')!.estagios.map((e) => e.nome);
  const persona = completarPersona({ nome: 'Caio', sobre: 'Gosta de café.', tracos: ['Tímido', 'Brincalhão'] });

  it('o pedido leva o perfil como dado e todos os estágios', () => {
    const [sistema, usuario] = montarPedidoDeApelidos(persona, romance);
    expect(sistema!.content).toContain('<perfil>');
    expect(usuario!.content).toContain('Nome: Caio');
    expect(usuario!.content).toContain('Traços: Tímido, Brincalhão');
    for (const e of romance) expect(usuario!.content).toContain(e);
  });

  it('lê só estágios de verdade, ignora acento e caixa, e limita a 3 apelidos curtos', () => {
    const r = lerApelidos('```json\n{"amigos":["Cai","Caiozinho","Cacá","Quarto"],"Apaixonados":["meu bem"],"Inventado":["x"]}\n```', romance);
    expect(r).toEqual({ Amigos: ['Cai', 'Caiozinho', 'Cacá'], Apaixonados: ['meu bem'] });
  });

  it('resposta ilegível não vira apelido nenhum', () => {
    expect(lerApelidos('não sei', romance)).toEqual({});
  });

  it('gerarApelidos chama a IA e devolve o que serviu; resposta sem nada serve de erro', async () => {
    const opcoes = { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'sk-ant-x' } };
    const ok = fetchFalso({ claude: () => resposta(claudeOk('{"Conhecidos":["Caio"],"Juntos":["amor"]}')) });
    const r = await gerarApelidos(persona, romance, opcoes, { fetchImpl: ok.impl });
    expect(r).toEqual({ Conhecidos: ['Caio'], Juntos: ['amor'] });
    expect(ok.chamadas).toHaveLength(1);

    const ruim = fetchFalso({ claude: () => resposta(claudeOk('desculpa, não consegui')) });
    await expect(gerarApelidos(persona, romance, opcoes, { fetchImpl: ruim.impl })).rejects.toThrow(/não devolveu apelidos/);

    const recusada = fetchFalso({ claude: () => json({ error: { message: 'x' } }, 401) });
    await expect(gerarApelidos(persona, romance, opcoes, { fetchImpl: recusada.impl })).rejects.toThrow();
  });
});
