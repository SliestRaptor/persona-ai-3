import { describe, expect, it } from 'vitest';
import { descreverAusencia, deveCutucar, deveTomarIniciativa, ESPERA_DA_CUTUCADA, HORA, NUDGE_COOLDOWN, type UltimaFala } from './iniciativa';

const AGORA = 1_000_000_000_000;
const u = (criadoEm: number): UltimaFala => ({ papel: 'usuario', criadoEm });
const p = (criadoEm: number, iniciativa = false): UltimaFala => ({ papel: 'personagem', criadoEm, iniciativa });

describe('deveTomarIniciativa (volta)', () => {
  const base = { agora: AGORA, atualizadaEm: AGORA - 4 * HORA, iniciativaEm: 0, falas: [p(0), u(1), p(2)] };

  it('fala depois de mais de 3 horas parada', () => {
    expect(deveTomarIniciativa(base)).toBe(true);
  });
  it('não fala se a conversa parou há pouco', () => {
    expect(deveTomarIniciativa({ ...base, atualizadaEm: AGORA - 2 * HORA })).toBe(false);
  });
  it('não fala em cima de uma fala do usuário sem resposta', () => {
    expect(deveTomarIniciativa({ ...base, falas: [p(0), u(1)] })).toBe(false);
  });
  it('não fala se o usuário nunca disse nada', () => {
    expect(deveTomarIniciativa({ ...base, falas: [p(0)] })).toBe(false);
  });
  it('respeita o intervalo de 6 horas entre iniciativas', () => {
    expect(deveTomarIniciativa({ ...base, iniciativaEm: AGORA - 5 * HORA })).toBe(false);
    expect(deveTomarIniciativa({ ...base, iniciativaEm: AGORA - 7 * HORA })).toBe(true);
  });
  it('não insiste se a última fala já foi iniciativa dela', () => {
    expect(deveTomarIniciativa({ ...base, falas: [p(0), u(1), p(2, true)] })).toBe(false);
  });
  it('conversa vazia não tem iniciativa', () => {
    expect(deveTomarIniciativa({ ...base, falas: [] })).toBe(false);
  });
});

describe('deveCutucar', () => {
  const base = { agora: AGORA, falas: [p(0), u(1), p(AGORA - ESPERA_DA_CUTUCADA - 1)], abaVisivel: true, podeResponder: true, gerando: false, digitando: false };

  it('cutuca depois de 10 minutos parada, com a aba aberta', () => {
    expect(deveCutucar(base)).toBe(true);
  });
  it('não cutuca antes de 10 minutos (resposta longa leva tempo para escrever)', () => {
    expect(deveCutucar({ ...base, falas: [p(0), u(1), p(AGORA - 60_000)] })).toBe(false);
    expect(deveCutucar({ ...base, falas: [p(0), u(1), p(AGORA - 5 * 60_000)] })).toBe(false);
  });
  it('não cutuca com a aba escondida, sem chave, gerando ou com o usuário digitando', () => {
    expect(deveCutucar({ ...base, abaVisivel: false })).toBe(false);
    expect(deveCutucar({ ...base, podeResponder: false })).toBe(false);
    expect(deveCutucar({ ...base, gerando: true })).toBe(false);
    expect(deveCutucar({ ...base, digitando: true })).toBe(false);
  });
  it('cutuca uma vez só: depois da cutucada a porta fecha', () => {
    expect(deveCutucar({ ...base, falas: [p(0), u(1), p(2), p(AGORA - ESPERA_DA_CUTUCADA - 1, true)] })).toBe(false);
  });
  it('não cutuca a primeira mensagem do personagem (o usuário ainda não falou)', () => {
    expect(deveCutucar({ ...base, falas: [p(AGORA - ESPERA_DA_CUTUCADA - 1)] })).toBe(false);
  });
  it('não cutuca se o usuário está sem resposta', () => {
    expect(deveCutucar({ ...base, falas: [p(0), u(AGORA - ESPERA_DA_CUTUCADA - 1)] })).toBe(false);
  });
});

describe('descreverAusencia', () => {
  it('escolhe a palavra pelo tamanho do sumiço', () => {
    expect(descreverAusencia(4 * HORA)).toBe('algumas horas');
    expect(descreverAusencia(10 * HORA)).toBe('boa parte do dia');
    expect(descreverAusencia(24 * HORA)).toBe('um dia');
    expect(descreverAusencia(72 * HORA)).toBe('alguns dias');
    expect(descreverAusencia(24 * 10 * HORA)).toBe('mais de uma semana');
  });
});

describe('deveCutucar: waiting and cooldown', () => {
  const base = { agora: AGORA, falas: [p(0), u(1), p(AGORA - ESPERA_DA_CUTUCADA - 1)], abaVisivel: true, podeResponder: true, gerando: false, digitando: false };

  it('never nudges while she is waiting for the answer to a question', () => {
    expect(deveCutucar({ ...base, falas: [p(0), u(1), { ...p(AGORA - 3 * ESPERA_DA_CUTUCADA), asked: true }] })).toBe(false);
  });
  it('at most one nudge every half hour, even after the person answered it', () => {
    const recent = AGORA - NUDGE_COOLDOWN + 60_000;
    expect(deveCutucar({ ...base, falas: [p(0), p(recent, true), u(recent + 1), p(AGORA - ESPERA_DA_CUTUCADA - 1)] })).toBe(false);
    const old = AGORA - NUDGE_COOLDOWN - 60_000;
    expect(deveCutucar({ ...base, falas: [p(0), p(old, true), u(old + 1), p(AGORA - ESPERA_DA_CUTUCADA - 1)] })).toBe(true);
  });
});
