import { describe, expect, it } from 'vitest';
import { completarEstado, completarPersonagem } from '../dados/tipos';
import { aplicarEstadoDaIA, lerEstadoDaIA, MIN_REPLIES_PER_STAGE, normalizarHora } from './estado';
import { estagioAtual, estagiosDe, lerDirecao, moverEstagio } from './relacionamento';

const mei = completarPersonagem({ nome: 'Mei' });

describe('lerEstadoDaIA', () => {
  it('lê o objeto completo', () => {
    const r = lerEstadoDaIA('{"local":"café","clima":"chuva fina","hora":"21:30","dia":2,"relacao":"subiu","motivo":"ela abriu o jogo"}');
    expect(r).toMatchObject({ local: 'café', clima: 'chuva fina', hora: '21:30', dia: 2, relacao: 'subiu', motivo: 'ela abriu o jogo' });
  });

  it('aceita vírgula sobrando, cercas de código e bloco cortado', () => {
    expect(lerEstadoDaIA('{"local":"praça",}')?.local).toBe('praça');
    expect(lerEstadoDaIA('```json\n{"clima":"sol"}\n```')?.clima).toBe('sol');
    const cortado = lerEstadoDaIA('{"local":"cinema","clima":"fr');
    expect(cortado?.local).toBe('cinema');
  });

  it('devolve null quando não há nada legível', () => {
    expect(lerEstadoDaIA(null)).toBeNull();
    expect(lerEstadoDaIA('sem json nenhum')).toBeNull();
  });

  it('ignora tipos errados e corta textos longos', () => {
    const r = lerEstadoDaIA(JSON.stringify({ local: 42, clima: 'x'.repeat(500), dia: 'dois', relacao: 'voou' }));
    expect(r?.local).toBe('');
    expect(r?.clima.length).toBe(80);
    expect(r?.dia).toBeNull();
    expect(r?.relacao).toBe('igual');
  });

  it('normaliza a hora', () => {
    expect(normalizarHora('9:05')).toBe('09:05');
    expect(normalizarHora('21h30')).toBe('21:30');
    expect(normalizarHora('25:00')).toBe('');
    expect(normalizarHora('de noite')).toBe('');
  });
});

describe('relacionamento', () => {
  it('escolhe o conjunto de estágios pelo tipo de história e pela rivalidade', () => {
    expect(estagiosDe(mei).map((e) => e.nome)).toEqual(['Desconhecidos', 'Conhecidos', 'Amigos', 'Próximos', 'Apaixonados', 'Juntos']);
    expect(estagiosDe(completarPersonagem({ nome: 'X', tipoDeHistoria: 'ficcao' })).map((e) => e.nome)).toEqual(['Estranhos', 'Conhecidos', 'Aliados', 'Amigos', 'Inseparáveis']);
    const rival = completarPersonagem({ nome: 'X', relacionamento: { ativo: true, visivel: false, rivalidade: true } });
    expect(estagiosDe(rival)[0]!.nome).toBe('Inimigos');
  });

  it('sobe e desce no máximo um por vez e não sai da lista', () => {
    expect(moverEstagio(0, 'subiu', 6)).toBe(1);
    expect(moverEstagio(5, 'subiu', 6)).toBe(5);
    expect(moverEstagio(0, 'desceu', 6)).toBe(0);
    expect(moverEstagio(3, 'desceu', 6)).toBe(2);
    expect(moverEstagio(3, 'igual', 6)).toBe(3);
    expect(moverEstagio(99, 'igual', 6)).toBe(5);
  });

  it('o estágio atual fica sempre dentro da lista', () => {
    expect(estagioAtual(mei, { estagio: 2 }).nome).toBe('Amigos');
    expect(estagioAtual(mei, { estagio: 40 }).nome).toBe('Juntos');
    expect(estagioAtual(mei, { estagio: -3 }).nome).toBe('Desconhecidos');
  });

  it('entende as palavras da IA', () => {
    expect(lerDirecao('Subiu')).toBe('subiu');
    expect(lerDirecao('desceu um pouco')).toBe('desceu');
    expect(lerDirecao('igual')).toBe('igual');
    expect(lerDirecao(7)).toBe('igual');
  });
});

describe('aplicarEstadoDaIA', () => {
  const ini = completarEstado(undefined);

  it('sem bloco, só conta a resposta e não muda o resto', () => {
    const r = aplicarEstadoDaIA(ini, mei, null);
    expect(r.estado.respostas).toBe(1);
    expect(r.estado.local).toBe('');
    expect(r.passo).toBe(0);
    expect(ini.respostas).toBe(0);
  });

  it('guarda local e clima e mantém o que a IA não repetiu', () => {
    const a = aplicarEstadoDaIA(ini, mei, lerEstadoDaIA('{"local":"café","clima":"chuva"}')).estado;
    const b = aplicarEstadoDaIA(a, mei, lerEstadoDaIA('{"local":"rua"}')).estado;
    expect(b.local).toBe('rua');
    expect(b.clima).toBe('chuva');
    expect(b.respostas).toBe(2);
  });

  it('relação sobe um passo e guarda o motivo (depois de alguns turnos no estágio)', () => {
    const later = completarEstado({ respostas: MIN_REPLIES_PER_STAGE });
    const r = aplicarEstadoDaIA(later, mei, lerEstadoDaIA('{"relacao":"subiu","motivo":"ela contou um segredo"}'));
    expect(r.estado.estagio).toBe(1);
    expect(r.estado.motivoDoEstagio).toBe('ela contou um segredo');
    expect(r.estado.estagioDesde).toBe(MIN_REPLIES_PER_STAGE + 1);
    expect(r.passo).toBe(1);
  });

  it('6.8.1: a relação não sobe logo nas primeiras respostas nem duas vezes seguidas', () => {
    // The bug: the AI marked "subiu" on the first reply and the second one was already warmer.
    const first = aplicarEstadoDaIA(ini, mei, lerEstadoDaIA('{"relacao":"subiu","motivo":"foi simpático"}'));
    expect(first.estado.estagio).toBe(0);
    expect(first.passo).toBe(0);
    // It climbed once; right after, another "subiu" waits its turn.
    const climbed = aplicarEstadoDaIA(completarEstado({ respostas: 10 }), mei, lerEstadoDaIA('{"relacao":"subiu"}')).estado;
    expect(climbed.estagio).toBe(1);
    const again = aplicarEstadoDaIA(climbed, mei, lerEstadoDaIA('{"relacao":"subiu"}'));
    expect(again.estado.estagio).toBe(1);
    // Going back is never held.
    const down = aplicarEstadoDaIA(climbed, mei, lerEstadoDaIA('{"relacao":"desceu"}'));
    expect(down.estado.estagio).toBe(0);
    expect(down.passo).toBe(-1);
  });

  it('relação desligada ignora subir e descer', () => {
    const fixo = completarPersonagem({ nome: 'F', relacionamento: { ativo: false, visivel: false, rivalidade: false } });
    expect(aplicarEstadoDaIA(ini, fixo, lerEstadoDaIA('{"relacao":"subiu"}')).estado.estagio).toBe(0);
  });

  it('no último estágio, subir não faz nada', () => {
    const topo = completarEstado({ estagio: 5 });
    const r = aplicarEstadoDaIA(topo, mei, lerEstadoDaIA('{"relacao":"subiu"}'));
    expect(r.estado.estagio).toBe(5);
    expect(r.passo).toBe(0);
  });

  it('hora e dia só valem com tempo narrativo, e o dia nunca volta nem pula demais', () => {
    expect(aplicarEstadoDaIA(ini, mei, lerEstadoDaIA('{"hora":"22:00","dia":3}')).estado.hora).toBe('');
    const tempo = completarPersonagem({ nome: 'T', tempoNarrativo: true });
    const a = aplicarEstadoDaIA(completarEstado({ dia: 2 }), tempo, lerEstadoDaIA('{"hora":"22:00","dia":3}')).estado;
    expect(a).toMatchObject({ hora: '22:00', dia: 3 });
    expect(aplicarEstadoDaIA(a, tempo, lerEstadoDaIA('{"dia":1}')).estado.dia).toBe(3);
    expect(aplicarEstadoDaIA(a, tempo, lerEstadoDaIA('{"dia":400}')).estado.dia).toBe(3);
  });

  it('repassa fase_evento e arco_beat para as regras da 1.1', () => {
    const r = aplicarEstadoDaIA(ini, mei, lerEstadoDaIA('{"fase_evento":"confiou","arco_beat":"primeiro beijo"}'));
    expect(r.faseEvento).toBe('confiou');
    expect(r.arcoBeat).toBe('primeiro beijo');
  });
});
