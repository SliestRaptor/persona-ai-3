import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { limparDisjuntor } from '../ai/cliente';
import { db } from '../dados/db';
import { conversaDoPersonagem, gravarEstado, gravarPersona, listarMensagens } from '../dados/repositorio';
import { completarEstado, completarPersona, type EstadoDaConversa, type Fase, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { claudeOk, fetchFalso, resposta } from '../testes/ajudantes';
import { sistemaDe } from '../testes/ajudantes';
import { garantirSecundarios, guardarFalaDoUsuario, montarPedido, responder, type OpcoesDoChat } from './conversa';
import { MINIMO_NA_FASE } from './fases';

const opcoes: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: '', chaves: { anthropic: 'sk-ant-x', openai: '' }, tamanho: 'normal', sugestoes: false };

const fases: Fase[] = [
  { nome: 'Fria', texto: 'Distante e seca.', expressao: '', exemplos: '', gatilho: 'Caio a defende diante da turma' },
  { nome: 'Aberta', texto: 'Confia de verdade.', expressao: '', exemplos: '' },
];

async function montar(extra: Partial<Personagem> = {}, estado: Partial<EstadoDaConversa> = {}) {
  const personagem: Personagem = { ...MEI_DE_TESTE, criadoEm: Date.now(), ...extra };
  personagem.id = (await db.personagens.add(personagem)) as number;
  const conversa = await conversaDoPersonagem(personagem);
  const e = completarEstado(estado);
  await gravarEstado(conversa.id!, e);
  conversa.estado = e;
  return { personagem, conversa };
}

/** A IA falsa: uma resposta de personagem fixa; a checagem de continuidade e a memória caem em rotas à parte. */
function iaFalsa(fala: string, lembrete = '') {
  return fetchFalso({
    claude: (c) => {
      const sistema = sistemaDe(c.corpo);
      if (sistema.includes('Você é Mei')) return resposta(claudeOk(fala));
      if (sistema.includes('continuidade')) return resposta(claudeOk(JSON.stringify({ lembrete })));
      return resposta(claudeOk('{"fatos":[]}'));
    },
  });
}

const doPersonagem = (f: ReturnType<typeof iaFalsa>) => f.chamadas.filter((c) => sistemaDe(c.corpo).includes('Você é Mei'));

beforeEach(async () => {
  limparDisjuntor();
  await db.delete();
  await db.open();
  await gravarPersona(completarPersona({ nome: 'Caio' }));
});

describe('fase de personalidade na conversa', () => {
  it('a IA marca "mudou" com a oferta feita: a fase anda e a contagem zera', async () => {
    const { personagem, conversa } = await montar({ fases }, { mensagensNaFase: MINIMO_NA_FASE });
    await guardarFalaDoUsuario(conversa, 'Eu falei por você na frente de todo mundo.');
    const f = iaFalsa('*abaixa o olhar* Obrigada.\n[ESTADO]{"fase_evento":"mudou"}[/ESTADO]');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(conversa.estado).toMatchObject({ fase: 1, mensagensNaFase: 0 });
    // O pedido já tinha avisado a IA do gatilho (a fase atual e a pergunta de mudança).
    expect(sistemaDe(doPersonagem(f)[0]!.corpo)).toContain('"fase_evento":""');
    expect(JSON.stringify(doPersonagem(f)[0]!.corpo.messages)).toContain('Caio a defende diante da turma');
  });

  it('cedo demais: a IA diz "mudou" mas não houve oferta, então a fase fica', async () => {
    const { personagem, conversa } = await montar({ fases }, { mensagensNaFase: 1 });
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = iaFalsa('Oi.\n[ESTADO]{"fase_evento":"mudou"}[/ESTADO]');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(conversa.estado).toMatchObject({ fase: 0, mensagensNaFase: 2 });
    expect(JSON.stringify(doPersonagem(f)[0]!.corpo.messages)).not.toContain('Caio a defende diante da turma');
  });

  it('desfazer: a mensagem guarda o estado de antes, com a fase velha', async () => {
    const { personagem, conversa } = await montar({ fases }, { mensagensNaFase: MINIMO_NA_FASE });
    await guardarFalaDoUsuario(conversa, 'x');
    const f = iaFalsa('Tá.\n[ESTADO]{"fase_evento":"mudou"}[/ESTADO]');
    const r = await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(r.mensagem.estadoAntes).toMatchObject({ fase: 0, mensagensNaFase: MINIMO_NA_FASE });
  });
});

describe('arco na conversa', () => {
  it('anda um passo quando a IA diz "feito" e só então', async () => {
    const arco = ['Primeira briga', 'Primeiro beijo'];
    const { personagem, conversa } = await montar({ arco }, { respostas: 10, respostasDesdeOAvancoDoArco: 10 });
    await guardarFalaDoUsuario(conversa, 'a gente brigou feio');
    const f = iaFalsa('*bate a porta*\n[ESTADO]{"arco_beat":"feito"}[/ESTADO]');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(conversa.estado).toMatchObject({ arcoConcluidos: 1, respostasDesdeOAvancoDoArco: 0 });
    expect(JSON.stringify(doPersonagem(f)[0]!.corpo.messages)).toContain('Primeira briga');
  });

  it('a conversa recém-começada respira: nenhum passo é oferecido nem aceito', async () => {
    const arco = ['Primeira briga'];
    const { personagem, conversa } = await montar({ arco }, { respostas: 1 });
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = iaFalsa('Oi.\n[ESTADO]{"arco_beat":"feito"}[/ESTADO]');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(conversa.estado!.arcoConcluidos).toBe(0);
  });
});

describe('estilo e atrito', () => {
  it('uma resposta com tom de coach deixa o aviso para a próxima', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, 'tô mal');
    const f = iaFalsa('Ninguém merece passar por isso.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(conversa.estado!.alertaDeEstilo).toContain('terapeuta');
    await guardarFalaDoUsuario(conversa, 'e agora?');
    const g = iaFalsa('Tá.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: g.impl });
    expect(JSON.stringify(doPersonagem(g)[0]!.corpo.messages)).toContain('terapeuta');
    expect(conversa.estado!.alertaDeEstilo).toBe('');
  });

  it('o atrito do clima entra uma vez e depois fica em silêncio', async () => {
    const { personagem, conversa } = await montar({}, { clima: 'Chuva fina', local: 'Calçada em frente', respostas: 20 });
    await guardarFalaDoUsuario(conversa, 'vamos andar');
    const f = iaFalsa('Vamos.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(JSON.stringify(doPersonagem(f)[0]!.corpo.messages)).toContain('Atrito da cena');
    expect(conversa.estado!.consequenciasUsadas).toEqual(['chuva-fora']);

    await guardarFalaDoUsuario(conversa, 'e agora');
    const g = iaFalsa('Agora.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: g.impl });
    expect(JSON.stringify(doPersonagem(g)[0]!.corpo.messages)).not.toContain('Atrito da cena');
  });
});

describe('lore na conversa', () => {
  const topicosDeLore = [
    { titulo: 'O muro', gatilhos: ['muro'], texto: 'Dá para a rua dos fundos.' },
    { titulo: 'A dívida', gatilhos: ['divida'], texto: 'Ela deve ao banco.' },
  ];
  it('só o tópico citado nas últimas falas vai ao prompt', async () => {
    const { personagem, conversa } = await montar({ topicosDeLore });
    await guardarFalaDoUsuario(conversa, 'pulei o muro ontem');
    const f = iaFalsa('Eu vi.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    // The lore of the moment rides with the last line (3.0.0), not in the cached system prompt.
    const sistema = JSON.stringify(doPersonagem(f)[0]!.corpo.messages);
    expect(sistema).toContain('Dá para a rua dos fundos.');
    expect(sistema).not.toContain('Ela deve ao banco.');
  });
});

describe('Direção', () => {
  it('a Direção escolhida junto da fala vira instrução na resposta, e o pedido de montarPedido mostra o mesmo', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, '...', 'tensao');
    const pedido = await montarPedido({ personagem, conversa, opcoes });
    expect(JSON.stringify(pedido)).toContain('Direção escolhida por Caio');
    const f = iaFalsa('Hm.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(JSON.stringify(doPersonagem(f)[0]!.corpo.messages)).toContain('Direção escolhida por Caio');
  });

  it('com personagem menor de idade a direção sensual nunca chega à IA', async () => {
    const { personagem, conversa } = await montar({ idade: 17 });
    await guardarFalaDoUsuario(conversa, '...', 'intimo');
    const f = iaFalsa('Hm.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(JSON.stringify(doPersonagem(f)[0]!.corpo.messages)).not.toContain('Direção escolhida');
  });
});

describe('continuidade a cada 3 respostas', () => {
  it('na terceira resposta, uma checagem em segundo plano grava o lembrete', async () => {
    const { personagem, conversa } = await montar({}, { respostas: 2 });
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = iaFalsa('Oi.', 'Estão no café, chovendo.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    await vi.waitFor(() => expect(conversa.estado!.lembrete).toBe('Estão no café, chovendo.'));
    const gravado = (await db.conversas.get(conversa.id!))!;
    expect(gravado.estado?.lembrete).toBe('Estão no café, chovendo.');
    expect(gravado.estado?.respostas).toBe(3);
  });

  it('fora da terceira, nenhuma chamada a mais', async () => {
    const { personagem, conversa } = await montar({}, { respostas: 0 });
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = iaFalsa('Oi.', 'x');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    await new Promise((r) => setTimeout(r, 30));
    expect(f.chamadas.filter((c) => sistemaDe(c.corpo).includes('continuidade'))).toHaveLength(0);
  });

  it('a checagem que falha não derruba a conversa nem apaga o lembrete anterior', async () => {
    const { personagem, conversa } = await montar({}, { respostas: 2, lembrete: 'Antigo.' });
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({
      claude: (c) => (sistemaDe(c.corpo).includes('Você é Mei') ? resposta(claudeOk('Oi.')) : resposta('{}', 401)),
    });
    const r = await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(r.mensagem.texto).toBe('Oi.');
    await new Promise((x) => setTimeout(x, 30));
    expect(conversa.estado!.lembrete).toBe('Antigo.');
  });
});

describe('pessoas ao redor', () => {
  const lista = JSON.stringify({ secundarios: [{ nome: 'Lia', relacao: 'melhor amiga', personalidade: 'fofoqueira', segredo: 'gosta do ex' }] });
  it('inventa uma vez só, guarda na conversa e entra no prompt', async () => {
    const { personagem, conversa } = await montar();
    const f = fetchFalso({ claude: () => resposta(claudeOk(lista)) });
    expect(await garantirSecundarios({ personagem, conversa, opcoes }, { fetchImpl: f.impl })).toBe(true);
    expect(conversa.secundarios?.[0]?.nome).toBe('Lia');
    expect((await db.conversas.get(conversa.id!))!.secundarios).toHaveLength(1);
    expect(await garantirSecundarios({ personagem, conversa, opcoes }, { fetchImpl: f.impl })).toBe(false);
    expect(f.chamadas).toHaveLength(1);

    await guardarFalaDoUsuario(conversa, 'oi');
    const g = iaFalsa('Oi.');
    await responder({ personagem, conversa, opcoes }, { fetchImpl: g.impl });
    expect(sistemaDe(doPersonagem(g)[0]!.corpo)).toContain('Lia (melhor amiga)');
    expect((await listarMensagens(conversa.id!)).length).toBe(3);
  });

  it('falha de rede não marca nada (tenta de novo na próxima abertura)', async () => {
    const { personagem, conversa } = await montar();
    const f = fetchFalso({ claude: () => resposta('{}', 401) });
    expect(await garantirSecundarios({ personagem, conversa, opcoes }, { fetchImpl: f.impl })).toBe(false);
    expect(conversa.secundarios).toBeUndefined();
  });

  it('sem ninguém aproveitável marca "nenhum" e não gasta de novo', async () => {
    const { personagem, conversa } = await montar();
    const f = fetchFalso({ claude: () => resposta(claudeOk('{"secundarios":[]}')) });
    expect(await garantirSecundarios({ personagem, conversa, opcoes }, { fetchImpl: f.impl })).toBe(false);
    expect(conversa.secundarios).toEqual([]);
    await garantirSecundarios({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(f.chamadas).toHaveLength(1);
  });
});
