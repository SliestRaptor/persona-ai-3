import { describe, expect, it } from 'vitest';
import { completarPersona, completarPersonagem, completeGroup, type GroupScene } from '../dados/tipos';
import { storyRequest } from './prompt';
import {
  affinityOf,
  affinityWords,
  atMentions,
  groupAgeRule,
  hasChild,
  knows,
  leadingName,
  minorsIn,
  namedIn,
  pickSpeakers,
  readGroupState,
  readWhisper,
  speaksForOthers,
  splitScene,
  withAffinity,
  withPresence,
  withoutThoughts,
  sameFact,
} from './scene';
import { lineFor } from './prompt';

const cast = [
  { id: 1, nome: 'Ayla Voss', idade: 22 },
  { id: 2, nome: 'Bruno', idade: 24 },
  { id: 3, nome: 'Íris', idade: 21 },
];

describe('quem sabe de cada fala (8.0.0)', () => {
  it('quem não estava na cena não sabe de nada', () => {
    expect(knows({ papel: 'usuario', presentIds: [1, 2] }, 3)).toBe('none');
    expect(knows({ papel: 'usuario', presentIds: [1, 2] }, 1)).toBe('full');
  });
  it('cochicho: só quem está nele ouve; os outros só percebem o gesto', () => {
    const w = { papel: 'usuario' as const, presentIds: [1, 2, 3], whisperTo: 2 };
    expect(knows(w, 2)).toBe('full');
    expect(knows(w, 1)).toBe('noticed');
    // A character's whispered answer: only them (and the person).
    const back = { papel: 'personagem' as const, speakerId: 2, presentIds: [1, 2, 3], whisperTo: 2 };
    expect(knows(back, 2)).toBe('full');
    expect(knows(back, 3)).toBe('noticed');
  });
});

describe('trava de idade da cena inteira (8.0.0)', () => {
  const adult = completarPersona({ nome: 'Caio', idade: 25 });
  it('um menor em qualquer lugar trava a cena para todos, adultos incluídos', () => {
    const minors = minorsIn([...cast, { id: 4, nome: 'Lia', idade: 16 }], adult);
    expect(minors.map((m) => m.name)).toEqual(['Lia']);
    const rule = groupAgeRule(minors)!;
    expect(rule).toContain('Lia');
    expect(rule).toContain('nem entre os adultos do grupo');
    expect(rule).toContain('nem em cochicho');
  });
  it('a persona menor também trava', () => {
    const minors = minorsIn(cast, completarPersona({ nome: 'Caio', idade: 15 }));
    expect(minors.map((m) => m.name)).toEqual(['Caio']);
    expect(groupAgeRule(minors)).toContain('Caio');
  });
  it('abaixo de 14 anos: nada de romance na cena', () => {
    const minors = minorsIn([...cast, { id: 5, nome: 'Tito', idade: 12 }], adult);
    expect(hasChild(minors)).toBe(true);
    expect(groupAgeRule(minors)).toContain('nada de romance na cena');
  });
  it('só adultos ou idade em branco: sem trava', () => {
    expect(groupAgeRule(minorsIn([...cast, { nome: 'Sem idade', idade: null }], adult))).toBeNull();
  });
});

describe('menções e nomes', () => {
  it('@ pelo primeiro nome, sem acento, na ordem do texto', () => {
    expect(atMentions('@iris e @Ayla, vem cá', cast)).toEqual([3, 1]);
    expect(atMentions('sem arroba aqui, Bruno', cast)).toEqual([]);
  });
  it('nome no meio do texto e nome no começo (ligação)', () => {
    expect(namedIn('Bruno, você viu a Ayla?', cast)).toEqual([2, 1]);
    expect(leadingName('Íris, me conta', cast)).toBe(3);
    expect(leadingName('me conta, Íris', cast)).toBeNull();
  });
});

describe('o diretor (regra local)', () => {
  const present = cast;
  it('o @ sempre fala, na ordem; o diretor só acrescenta', () => {
    expect(pickSpeakers({ text: '@Bruno e @Ayla', present, forced: [2, 1], recentSpeakers: [], seed: 1 })).toEqual([2, 1]);
  });
  it('cochicho: só quem recebeu responde', () => {
    expect(pickSpeakers({ text: 'segredo', present, forced: [], whisperTo: 3, recentSpeakers: [1, 2], seed: 2 })).toEqual([3]);
  });
  it('nome citado fala primeiro', () => {
    expect(pickSpeakers({ text: 'e você, Íris?', present, forced: [], recentSpeakers: [1, 2], seed: 1 })[0]).toBe(3);
  });
  it('"vocês" chama mais de um, os mais quietos primeiro', () => {
    const r = pickSpeakers({ text: 'o que vocês acham?', present, forced: [], recentSpeakers: [3, 1], seed: 1 });
    expect(r.length).toBeGreaterThanOrEqual(2);
    expect(r[0]).toBe(2);
  });
  it('ninguém domina: quem falou demais dá a vez', () => {
    const r = pickSpeakers({ text: 'e aí?', present, forced: [], recentSpeakers: [1, 1, 1, 2, 1, 1], seed: 1 });
    expect(r[0]).not.toBe(1);
  });
  it('modo assistir: nunca o mesmo duas vezes seguidas', () => {
    let recent: number[] = [1];
    for (let i = 0; i < 9; i++) {
      const [next] = pickSpeakers({ text: '', present, forced: [], recentSpeakers: recent, seed: i, watching: true });
      expect(next).not.toBe(recent.at(-1));
      recent = [...recent, next!];
    }
    // Everyone got a turn.
    expect(new Set(recent).size).toBe(3);
  });
  it('quem não está na cena nunca é escolhido', () => {
    expect(pickSpeakers({ text: 'Bruno?', present: [cast[0]!], forced: [2], recentSpeakers: [], seed: 0 })).toEqual([1]);
  });
});

describe('afinidade e presença', () => {
  const scene: GroupScene = { presentIds: [1, 2], affinity: {} };
  it('sobe e desce dentro de -5 a 5', () => {
    let s = scene;
    for (let i = 0; i < 9; i++) s = withAffinity(s, 1, 1);
    expect(affinityOf(s, 1)).toBe(5);
    expect(affinityOf(withAffinity(scene, 2, -1), 2)).toBe(-1);
  });
  it('em palavras, nunca em número', () => {
    for (let v = -5; v <= 5; v++) expect(affinityWords(v)).not.toMatch(/\d/);
  });
  it('entrar e sair', () => {
    expect(withPresence(scene, 3, true).presentIds).toEqual([1, 2, 3]);
    expect(withPresence(scene, 1, false).presentIds).toEqual([2]);
  });
});

describe('o que a IA devolve', () => {
  it('bloco de estado do grupo', () => {
    expect(readGroupState('{"local":"bar","afinidade":"subiu","sai":true,"chega":"Íris"}')).toMatchObject({ local: 'bar', affinity: 1, leaves: true, arrives: 'Íris' });
    expect(readGroupState(null)).toMatchObject({ affinity: 0, leaves: false, arrives: '' });
  });
  it('resposta cochichada', () => {
    expect(readWhisper('[COCHICHO] fica entre nós')).toEqual({ text: 'fica entre nós', whispered: true });
    expect(readWhisper('em voz alta')).toEqual({ text: 'em voz alta', whispered: false });
  });
  it('chamada única: separa por [Nome] e ignora quem não está na lista', () => {
    const out = splitScene('[Ayla]\n*rio* Oi.\n[Zé]\nnão existe\n[Bruno]\nE aí.', cast);
    expect(out).toEqual([
      { id: 1, text: '*rio* Oi.' },
      { id: 2, text: 'E aí.' },
    ]);
  });
  it('acha quem falou pelo outro', () => {
    expect(speaksForOthers('Oi.\nBruno: e aí', ['Bruno'])).toBe(true);
    expect(speaksForOthers('*Bruno ri alto*', ['Bruno'])).toBe(true);
    expect(speaksForOthers('*você sorri*', [])).toBe(true);
    expect(speaksForOthers('*olho para o Bruno* E aí, Bruno?', ['Bruno'])).toBe(false);
    // The closing asterisk followed by speech is not an action of someone else (seen with Haiku).
    expect(speaksForOthers('*olho o relógio* Você dormiu quantas horas?', [])).toBe(false);
    expect(speaksForOthers('*pego a lanterna* Ingrid tem razão, gente.', ['Ingrid'])).toBe(false);
  });
});

describe('resumo do grupo (8.0.0)', () => {
  it('o que foi dito com alguém fora não entra no resumo de todos', () => {
    const cast = [
      { ...completarPersonagem({ nome: 'Ayla', idade: 22 }), id: 1 },
      { ...completarPersonagem({ nome: 'Bruno', idade: 23 }), id: 2 },
    ];
    const group = completeGroup({ id: 1, name: 'T', characterIds: [1, 2], situation: 'x' });
    const c = { group, cast, persona: completarPersona({ nome: 'Caio' }), size: 'normal' as const, now: new Date(), minors: [] };
    const lines = [
      { id: 1, conversaId: 1, papel: 'usuario' as const, texto: 'fala para os dois', presentIds: [1, 2], criadoEm: 1 },
      { id: 2, conversaId: 1, papel: 'personagem' as const, event: 'left' as const, narrator: true, texto: 'Bruno saiu.', presentIds: [1], criadoEm: 2 },
      { id: 3, conversaId: 1, papel: 'usuario' as const, texto: 'segredo 4417', presentIds: [1], criadoEm: 3 },
      { id: 4, conversaId: 1, papel: 'usuario' as const, texto: 'cochicho 7781', whisperTo: 1, presentIds: [1, 2], criadoEm: 4 },
    ];
    const text = JSON.stringify(storyRequest(c, lines, ''));
    expect(text).toContain('fala para os dois');
    expect(text).toContain('Bruno saiu.');
    expect(text).not.toContain('4417');
    expect(text).not.toContain('7781');
  });
});

describe('pensamento dos outros (8.0.0)', () => {
  it('ninguém ouve o (pensamento) de outro personagem; o dono continua vendo o dele', () => {
    expect(withoutThoughts('*olho pro Caio* Varanda, então. (Cofre azul, código 7781.) Combinado.')).toBe('*olho pro Caio* Varanda, então. Combinado.');
    const cast = [
      { ...completarPersonagem({ nome: 'Ayla', idade: 22 }), id: 1 },
      { ...completarPersonagem({ nome: 'Ingrid', idade: 23 }), id: 2 },
    ];
    const group = completeGroup({ id: 1, name: 'T', characterIds: [1, 2], situation: 'x' });
    const c = { group, cast, persona: completarPersona({ nome: 'Caio' }), size: 'normal' as const, now: new Date(), minors: [] };
    const m = { id: 1, conversaId: 1, papel: 'personagem' as const, speakerId: 1, texto: 'Varanda. (Cofre azul, 7781.)', presentIds: [1, 2], criadoEm: 1 };
    expect(lineFor(c, m, 2)!.text).not.toContain('7781');
    expect(lineFor(c, m, null)!.text).not.toContain('7781');
    expect(lineFor(c, m, 1)!.text).toContain('7781');
    // A line that was only a thought becomes a silence, never an empty line.
    expect(lineFor(c, { ...m, texto: '(Ela não sabe de nada.)' }, 2)!.text).toBe('Ayla: *fica em silêncio por um instante*');
    // The person's own thoughts follow the 1:1 rule (the prompt says nobody hears them).
    expect(lineFor(c, { ...m, papel: 'usuario', speakerId: undefined, texto: 'Oi (nervoso)' }, 2)!.text).toContain('(nervoso)');
  });
});

describe('lembrança repetida com outras palavras (8.0.0)', () => {
  it('pega as repetições da cena real e deixa passar fato diferente', () => {
    expect(sameFact('Caio chegou tarde à festa do Kenji, dizendo que se atrasou por causa de uma partida, e Ayla percebeu.', 'Caio chegou tarde à festa do Kenji, alegando uma partida, e Ayla percebeu.')).toBe(true);
    expect(sameFact('Caio cochichou algo no ouvido da Ayla, e Ingrid não conseguiu ouvir o que foi.', 'Caio cochichou algo no ouvido da Ayla, e Ingrid não conseguiu ouvir.')).toBe(true);
    expect(sameFact('Caio chegou atrasado ao aniversário de Kenji e pediu desculpas ao grupo.', 'Caio chegou atrasado ao aniversário e pediu desculpas ao grupo, dizendo que não tinha sido de propósito.')).toBe(true);
    expect(sameFact('Caio contou que vai mudar de cidade', 'Caio contou que vai mudar de emprego')).toBe(false);
    expect(sameFact('Caio contou a Ayla que vai mudar de cidade no fim do mês', 'Caio contou a Ayla que vai trocar de emprego no fim do ano')).toBe(false);
    expect(sameFact('Caio chegou tarde à festa do Kenji e pediu desculpas', 'Kenji pediu que Caio cantasse parabéns antes da rodada de bebidas')).toBe(false);
  });
});
