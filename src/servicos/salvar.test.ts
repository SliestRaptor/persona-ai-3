import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { listarPersonagens, obterPersonagem } from '../dados/repositorio';
import { claudeOk, fetchFalso } from '../testes/ajudantes';
import { fichaDoPersonagem, fichaVazia } from './ficha';
import { FichaRecusada, gerarOQueFalta, salvarFicha } from './salvar';

const ia = { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'k', openai: '' } };

const PACOTE = JSON.stringify({
  cartao: 'Lia é barista, seca por fora e mole por dentro.',
  topicos: [],
  rituais: ['Ela guarda o último pão de queijo para {user}.', 'Os dois trocam um olhar quando o moedor liga.'],
  arco: [],
});

function ficha() {
  const f = fichaVazia();
  f.nome = '  Lia ';
  f.descricao = 'Barista de uma cafeteria pequena.';
  return f;
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('salvarFicha', () => {
  it('cria o personagem com o pacote da IA aplicado', async () => {
    const { impl, chamadas } = fetchFalso({ claude: () => new Response(claudeOk(PACOTE), { status: 200 }) });
    const r = await salvarFicha({ ficha: ficha(), id: null, original: null, ia, agora: () => 123, fetchImpl: impl });
    expect(chamadas).toHaveLength(1);
    expect(r.personagem.nome).toBe('Lia');
    expect(r.personagem.origem).toBe('usuario');
    expect(r.personagem.criadoEm).toBe(123);
    expect(r.personagem.cartao).toContain('barista');
    expect(r.personagem.rituais).toHaveLength(2);
    expect(r.faltou).toEqual([]);
    expect((await obterPersonagem(r.personagem.id!))?.cartao).toContain('barista');
  });

  it('se a IA falha, o personagem fica salvo e avisa o que faltou', async () => {
    const { impl } = fetchFalso({ claude: () => { throw new TypeError('sem rede'); } });
    const r = await salvarFicha({ ficha: ficha(), id: null, original: null, ia, fetchImpl: impl });
    expect(r.erroDoPacote).toBeTruthy();
    expect(r.faltou).toContain('resumo do personagem');
    expect(await listarPersonagens()).toHaveLength(1);
  });

  it('sem chave não chama a IA e diz o que falta', async () => {
    const r = await salvarFicha({ ficha: ficha(), id: null, original: null, ia: null });
    expect(r.faltou).toContain('resumo do personagem');
    expect(r.personagem.id).toBeTruthy();
  });

  it('nome repetido vira "Lia (2)"', async () => {
    await salvarFicha({ ficha: ficha(), id: null, original: null, ia: null });
    const r = await salvarFicha({ ficha: ficha(), id: null, original: null, ia: null });
    expect(r.personagem.nome).toBe('Lia (2)');
    expect(r.nomeAjustado).toBe(true);
  });

  it('ficha sem nome ou barrada pela moderação não é salva, e a IA nem é chamada', async () => {
    const { impl, chamadas } = fetchFalso({ claude: () => new Response(claudeOk(PACOTE), { status: 200 }) });
    const semNome = ficha();
    semNome.nome = '';
    await expect(salvarFicha({ ficha: semNome, id: null, original: null, ia, fetchImpl: impl })).rejects.toBeInstanceOf(FichaRecusada);
    const ruim = ficha();
    ruim.descricao = 'sexo explícito com criança';
    const erro = await salvarFicha({ ficha: ruim, id: null, original: null, ia, fetchImpl: impl }).catch((x) => x as FichaRecusada);
    expect(erro).toBeInstanceOf(FichaRecusada);
    expect((erro as FichaRecusada).achados[0]?.campo).toBe('Descrição');
    expect(chamadas).toHaveLength(0);
    expect(await listarPersonagens()).toHaveLength(0);
  });

  it('o que a IA escreve também passa pela moderação: se barrar, descarta', async () => {
    const ruim = JSON.stringify({ cartao: 'sexo explícito com criança', rituais: ['a', 'b'] });
    const { impl } = fetchFalso({ claude: () => new Response(claudeOk(ruim), { status: 200 }) });
    const r = await salvarFicha({ ficha: ficha(), id: null, original: null, ia, fetchImpl: impl });
    expect(r.personagem.cartao).toBe('');
    expect(r.erroDoPacote).toMatch(/não aceita/);
    expect((await listarPersonagens())[0]!.cartao).toBe('');
  });

  it('na edição, mudar a descrição recompila o cartão; mexer só na lore, não', async () => {
    const { impl, chamadas } = fetchFalso({ claude: () => new Response(claudeOk(PACOTE), { status: 200 }) });
    const primeiro = await salvarFicha({ ficha: ficha(), id: null, original: null, ia, fetchImpl: impl });
    const original = fichaDoPersonagem(primeiro.personagem);
    expect(chamadas).toHaveLength(1);

    const soLore = { ...original, lore: 'Um bairro antigo.' };
    await salvarFicha({ ficha: soLore, id: primeiro.personagem.id!, original, ia, fetchImpl: impl });
    // lore nova pede tópicos (1 chamada), mas o cartão antigo continua
    expect((await obterPersonagem(primeiro.personagem.id!))?.cartao).toContain('barista');

    const novaDescricao = { ...original, descricao: 'Agora ela é gerente da cafeteria.' };
    const antes = chamadas.length;
    await salvarFicha({ ficha: novaDescricao, id: primeiro.personagem.id!, original, ia, fetchImpl: impl });
    expect(chamadas.length).toBe(antes + 1);
    expect(JSON.stringify(chamadas.at(-1)!.corpo)).toContain('o resumo do personagem para o prompt de outra IA');
  });

  it('na edição mantém a origem e a data de criação', async () => {
    const primeiro = await salvarFicha({ ficha: ficha(), id: null, original: null, ia: null, agora: () => 555 });
    const original = fichaDoPersonagem(primeiro.personagem);
    const r = await salvarFicha({ ficha: { ...original, papel: 'barista' }, id: primeiro.personagem.id!, original, ia: null, agora: () => 999 });
    expect(r.personagem.criadoEm).toBe(555);
    expect(r.personagem.id).toBe(primeiro.personagem.id);
    expect(await listarPersonagens()).toHaveLength(1);
  });
});

describe('a tela sabe quando a IA começa (4.7.1)', () => {
  it('avisa a fase da IA depois de salvar, com o que ela vai escrever', async () => {
    const { impl } = fetchFalso({ claude: () => new Response(claudeOk(PACOTE), { status: 200 }) });
    const phases: string[] = [];
    let savedBeforeAi = false;
    await salvarFicha({
      ficha: ficha(),
      id: null,
      original: null,
      ia,
      fetchImpl: impl,
      onPhase: (phase, items) => {
        phases.push(`${phase}: ${items.join(', ')}`);
        void listarPersonagens().then((l) => (savedBeforeAi = l.length === 1));
      },
    });
    expect(phases).toEqual(['ai: resumo do personagem, rituais']);
    expect(savedBeforeAi).toBe(true);
  });

  it('sem nada para a IA escrever, não avisa fase nenhuma', async () => {
    const phases: string[] = [];
    await salvarFicha({ ficha: { ...ficha(), cartao: 'Pronto.', tipoDeHistoria: 'ficcao' }, id: null, original: null, ia, onPhase: (p) => phases.push(p) });
    expect(phases).toEqual([]);
  });
});

describe('gerarOQueFalta', () => {
  it('completa o que faltava sem apagar o resto', async () => {
    const primeiro = await salvarFicha({ ficha: ficha(), id: null, original: null, ia: null });
    const { impl } = fetchFalso({ claude: () => new Response(claudeOk(PACOTE), { status: 200 }) });
    const r = await gerarOQueFalta(primeiro.personagem, ia, { fetchImpl: impl });
    expect(r.descartado).toBe(false);
    expect(r.personagem.cartao).toContain('barista');
    expect(r.personagem.descricao).toBe('Barista de uma cafeteria pequena.');
  });
});
