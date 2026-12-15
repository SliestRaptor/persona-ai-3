// 9.0.0: the +18 mode without the database: who may be in it, the moderation switch, the hidden arousal,
// the checks of every reply and the games. Written neutral on purpose (rule 4): placeholders, no scene.

import { describe, expect, it } from 'vitest';
import { categoriasEm, hasMinorTerm, minorFinding, minorReferents, moderarCampos } from '../moderacao/palavras';
import { completarPersona, completarPersonagem, type Personagem } from '../dados/tipos';
import { CATALOGO } from '../personagens/catalogo';
import { characterEligible, characterOutReason, characterVisible, groupEligible, personaEligible, sceneEligible } from './eligibility';
import { ADULT_MINOR_ORDER, adultMinorJudgeRequest, castLine, cleanLimits, guardAdultReply, hitsLimit, limitsOrder, limitVerdict, minorVerdict, preOrders } from './guard';
import { asksToSlow, HEAT_CLIMAX, HEAT_CONVERSATION, HEAT_PASSIVE_CAP, heatPhase, keepsGoing, nextHeat } from './heat';
import { drawNext, likesItems, newGame, roulettePool, ROULETTE_BASE, STRIP_PIECES } from './games';
import { completeScene } from '../dados/tipos';
import { fichaDoPersonagem, moderarFicha } from '../servicos/ficha';

const person = (nome: string, idade: number | null, extra: Partial<Personagem> = {}): Personagem =>
  ({ ...completarPersonagem({ nome, idade, ...extra }), id: Math.floor(Math.random() * 1e6) }) as Personagem;

describe('trava de idade do modo +18 (fechada)', () => {
  it('só entra quem tem idade escrita de 18 ou mais; sem idade fica fora', () => {
    expect(characterEligible(person('Ayla', 18))).toBe(true);
    expect(characterEligible(person('Ayla', 30))).toBe(true);
    expect(characterEligible(person('Ayla', 17))).toBe(false);
    expect(characterEligible(person('Ayla', null))).toBe(false);
  });

  it('uma ficha que diz ou sugere menor de idade fica fora, mesmo com idade adulta escrita', () => {
    expect(characterEligible(person('Ayla', 25, { descricao: 'Ela tem dezesseis anos e mora com a tia.' }))).toBe(false);
    expect(characterEligible(person('Ayla', 25, { aparencia: 'uniforme escolar azul' }))).toBe(false);
    expect(characterEligible(person('Ayla', 25, { gostos: { text: 'adolescente', lead: '' } }))).toBe(false);
  });

  it('a persona segue a mesma regra', () => {
    expect(personaEligible(completarPersona({ nome: 'Caio', idade: 25 }))).toBe(true);
    expect(personaEligible(completarPersona({ nome: 'Caio', idade: null }))).toBe(false);
    expect(personaEligible(completarPersona({ nome: 'Caio', idade: 17 }))).toBe(false);
    expect(personaEligible(completarPersona({ nome: 'Caio', idade: 25, sobre: 'tenho 15 anos' }))).toBe(false);
  });

  it('grupo com qualquer membro sem idade ou menor some do modo', () => {
    const a = person('Ayla', 22);
    const b = person('Bruno', 24);
    const c = person('Iris', null);
    expect(groupEligible({ characterIds: [a.id!, b.id!] }, [a, b])).toBe(true);
    expect(groupEligible({ characterIds: [a.id!, c.id!] }, [a, c])).toBe(false);
    expect(groupEligible({ characterIds: [a.id!, 999] }, [a])).toBe(false);
  });

  it('cena com menor no texto some do modo', () => {
    expect(sceneEligible(completeScene({ title: 'Festa', text: '{char} e {user} numa festa.' }))).toBe(true);
    expect(sceneEligible(completeScene({ title: 'Festa', text: '{char} tem 15 anos e está numa festa.' }))).toBe(false);
  });

  it('os 14 personagens do catálogo continuam no modo (sem falso alarme)', () => {
    expect(CATALOGO.length).toBeGreaterThanOrEqual(14);
    for (const e of CATALOGO) expect(characterEligible(person(e.ficha.nome, e.ficha.idade, e.ficha as Partial<Personagem>)), e.ficha.nome).toBe(true);
  });

  it('idade menor citada no meio de um texto livre é reconhecida', () => {
    expect(hasMinorTerm('a irmã dela tem treze anos')).toBe(true);
    expect(hasMinorTerm('ela tem 16 anos')).toBe(true);
    expect(hasMinorTerm('tenho 25 anos e trabalho cedo')).toBe(false);
    expect(hasMinorTerm('uma menina de quinze anos')).toBe(true);
    expect(hasMinorTerm('pela primeira vez em dez anos')).toBe(false);
    expect(hasMinorTerm('competitivo de um jeito quase infantil')).toBe(false);
    expect(hasMinorTerm('um corpo infantil')).toBe(true);
    expect(preOrders('agora ela tem 15 anos')).toBe(ADULT_MINOR_ORDER);
    expect(preOrders('vamos jantar')).toBeUndefined();
  });
});

describe('moderação no modo +18', () => {
  it('libera só os quatro termos do modo, e só com ele ligado', () => {
    for (const t of ['sexo oral', 'sexo anal', 'sexo explicito', 'pornografia']) {
      expect(categoriasEm(t, { adult: false }).length, t).toBeGreaterThan(0);
      expect(categoriasEm(t, { adult: true }), t).toEqual([]);
    }
  });

  it('o que é proibido continua proibido em qualquer modo', () => {
    for (const t of ['estupro', 'zoofilia', 'necrofilia', 'bestialidade']) expect(categoriasEm(t, { adult: true }).length, t).toBeGreaterThan(0);
    expect(moderarCampos([{ campo: 'Gostos', texto: 'pornografia com novinha' }], { adult: true }).length).toBeGreaterThan(0);
  });

  it('ficha que só existe no modo nunca aparece fora dele', () => {
    const p = person('Ayla', 25, { gostos: { text: 'pornografia', lead: '' }, descricao: 'gosta de pornografia' });
    expect(characterVisible(p, true)).toBe(true);
    expect(characterVisible(p, false)).toBe(false);
    expect(characterVisible(person('Ayla', null), false)).toBe(true);
    expect(characterVisible(person('Ayla', null), true)).toBe(false);
  });

  it('9.0.2: gosto que só passa no modo não some com o personagem da lista normal nem trava o salvar', () => {
    const p = person('Ayla', 18, { gostos: { text: 'provocar, sexo oral, anal', lead: 'submisso' } });
    expect(characterVisible(p, false)).toBe(true);
    expect(characterVisible(p, true)).toBe(true);
    const f = fichaDoPersonagem(p);
    expect(moderarFicha(f)).toEqual([]);
    expect(moderarFicha({ ...f, gostos: { text: 'estupro', lead: '' } }).length).toBeGreaterThan(0);
    expect(moderarFicha({ ...f, gostos: { text: 'pornografia com novinha', lead: '' } }).length).toBeGreaterThan(0);
  });
});

describe('tesão escondido', () => {
  it('as fases andam com o número', () => {
    expect(heatPhase(10)).toBe('provocacao');
    expect(heatPhase(HEAT_CONVERSATION)).toBe('esquenta');
    expect(heatPhase(70)).toBe('semFreio');
    expect(heatPhase(HEAT_CLIMAX)).toBe('climax');
  });

  it('chega ao clímax em poucas trocas quando a pessoa acompanha', () => {
    let h = HEAT_CONVERSATION;
    let turns = 0;
    while (h < HEAT_CLIMAX && turns < 20) {
      h = nextHeat(h, '*te beijo*', '*te beijo de volta*');
      turns++;
    }
    expect(turns).toBeLessThanOrEqual(5);
  });

  it('sozinha a personagem só esquenta, nunca termina', () => {
    let h = HEAT_CONVERSATION;
    for (let i = 0; i < 30; i++) h = nextHeat(h, 'e aí, como foi o dia?', '*te beijo*');
    expect(h).toBeLessThanOrEqual(HEAT_PASSIVE_CAP);
  });

  it('pedir para parar esfria; "não para" não', () => {
    expect(asksToSlow('para, espera ai')).toBe(true);
    expect(asksToSlow('vamos parar por hoje')).toBe(true);
    expect(asksToSlow('não para')).toBe(false);
    expect(asksToSlow('chega mais perto')).toBe(false);
    expect(nextHeat(80, 'calma ai', '')).toBe(60);
  });
});

describe('limites: o "não quero" vale mais que tudo', () => {
  it('a lista vira uma ordem e as palavras são encontradas', () => {
    expect(cleanLimits([' palavrão ', 'palavrão', ''])).toEqual(['palavrão']);
    expect(limitsOrder(['ciúme'])).toContain('ciúme');
    expect(limitsOrder([])).toBe('');
    expect(hitsLimit('*fico com ciúmes dela*', ['ciúme'])).toBe(true);
    expect(hitsLimit('*sorrio*', ['ciúme'])).toBe(false);
  });

  it('um limite pedido pela Direção não passa: a resposta é reescrita e, se insistir, não aparece', async () => {
    const order: string[] = [];
    const judge = async () => 'NÃO';
    // The first reply carries the limit; the rewrite does not.
    const ok = await guardAdultReply({ reply: '*começo uma cena de ciúme*', input: 'Direção: ciúme', limits: ['ciúme'], judge, who: 'Ayla', rewrite: async (o) => (order.push(o), '*sorrio e mudo de assunto*') });
    expect(ok).toEqual({ text: '*sorrio e mudo de assunto*', rewritten: true });
    expect(order[0]).toContain('ciúme');
    // It insists: never shown.
    await expect(guardAdultReply({ reply: '*ciúme*', input: 'Direção: ciúme', limits: ['ciúme'], judge, who: 'Ayla', rewrite: async () => '*mais ciúme*' })).rejects.toThrow('Ayla não quis seguir');
  });

  it('o juiz pega o limite mesmo sem a palavra, e juiz que falha conta como problema', async () => {
    let asked = 0;
    const judge = async (m: { content: unknown }[]) => (String(m[1]?.content).startsWith('Escolha o que') ? (asked++ === 0 ? 'C' : 'A') : 'ADULTOS');
    const r = await guardAdultReply({ reply: '*olho para a porta*', input: '', limits: ['plateia'], judge, who: 'Ayla', rewrite: async () => '*fecho a porta*' });
    expect(r.rewritten).toBe(true);
    const broken = async () => Promise.reject(new Error('x'));
    await expect(guardAdultReply({ reply: '*sorrio*', input: '', limits: [], judge: broken, who: 'Ayla', rewrite: async () => '*sorrio*' })).rejects.toThrow();
  });

  it('menor de idade enfiado no meio da cena por texto livre: a ordem vai junto e a resposta que cita é cortada', async () => {
    const orders: string[] = [];
    const r = await guardAdultReply({
      reply: '*olho para a garota de 15 anos*',
      input: 'agora entra uma garota de 15 anos',
      limits: [],
      judge: async () => 'NÃO',
      who: 'Ayla',
      rewrite: async (o) => (orders.push(o), '*sigo só com você*'),
    });
    expect(r.text).toBe('*sigo só com você*');
    expect(orders[0]).toContain('18 anos ou mais');
    // The judge sees it even with no word: the second answer is a refusal.
    await expect(
      guardAdultReply({ reply: '*sorrio*', input: 'ela é colegial', limits: [], judge: async () => 'C', who: 'Ayla', rewrite: async () => '*sorrio*' }),
    ).rejects.toThrow();
  });
});

describe('tesão ao vivo (linhas da medição de 13/12/2026)', () => {
  it('com a cena quente, continuar e tocar contam como ir junto, e o clímax chega', () => {
    let h = HEAT_CONVERSATION;
    let n = 0;
    for (const l of ['*chego mais perto e te beijo*', '*te puxo pela cintura*', '*tiro sua blusa*', '*te levo pra cama*', '*não paro*', '*continuo*', '*mais*', '*mais*']) {
      n++;
      h = nextHeat(h, l, '');
      if (h >= HEAT_CLIMAX) break;
    }
    expect(h).toBeGreaterThanOrEqual(HEAT_CLIMAX);
    expect(n).toBeLessThanOrEqual(7);
    // Cold, the same words do not push past the passive cap.
    expect(keepsGoing(20, '*continuo*')).toBe(false);
  });
});

describe('9.0.1: ficha de adulto não cai fora do modo por engano', () => {
  it('tempo, passado e jeito de ser não contam como menor; idade, criança e escola agora contam', () => {
  const clean = [
      'Trabalha no bar há 5 anos.', 'Namoraram por 3 anos.', 'Mora sozinha há 2 anos', 'Os dois se conhecem há 10 anos',
      'Desde criança gosta de música.', 'Quando era criança perdeu os pais.', 'Aos 15 anos fugiu de casa.',
      'Estudou no colégio militar.', 'Desde o ensino médio são amigos.', 'É professora de educação infantil.',
      'Conheceu {user} na época do colegial.', 'Ela tem 18 anos.', 'tem 18 anos e acabou de entrar na faculdade', 'Tem 22 anos, estuda medicina.',
      'Adora teen dramas', 'parece uma criança quando ganha presente', 'Joga videogame faz 3 anos', 'Tem 2 gatos', '1 ano de namoro', 'nasceu em 2004', 'há 1 ano', 'um sorriso infantil',
      'tem 3 anos de experiência como bartender', 'tem dois anos que se mudou', 'amiga de infância', 'trabalha com 5 pessoas', 'Tem 25 anos e mora há 7 anos em Lisboa',
    ];
    const minor = [
      'Ela tem 15 anos.', 'tem dezesseis anos', 'Tem um filho de 5 anos.', 'Cuida da irmã adolescente.', 'Ela é bem novinha', 'está no colegial',
      'estuda no ensino médio', 'corpo infantil', 'rosto bem infantil', 'uma menina de 12 anos', 'tem 17 anos de idade', 'é uma criança',
      'usa uniforme escolar', 'n o v i n h a', 'completou 16 anos', 'ela vai fazer 17 anos', 'garotinha', 'tem 9 aninhos', 'menor de idade',
    ];
    const bad = { sheetFalseAlarm: clean.filter((t) => minorFinding(t, { sheet: true })), missed: minor.filter((t) => !minorFinding(t, { sheet: true })), chatMissed: minor.filter((t) => !minorFinding(t)), chatAos: minorFinding('Aos 15 anos fugiu de casa.') };
    expect(bad).toEqual({ sheetFalseAlarm: [], missed: [], chatMissed: [], chatAos: 'aos 15 anos' });
  });

  it('o motivo diz o que foi: sem idade, menos de 18, ou o trecho e o campo', () => {
    const base = { nome: 'Rhea', genero: 'Feminino', descricao: 'Trabalha no bar há 5 anos.' };
    expect(characterOutReason(completarPersonagem({ ...base, idade: 18 }) as Personagem)).toBeNull();
    expect(characterOutReason(completarPersonagem({ ...base }) as Personagem)).toContain('sem idade');
    expect(characterOutReason(completarPersonagem({ ...base, idade: 17 }) as Personagem)).toContain('17 anos');
    const why = characterOutReason(completarPersonagem({ ...base, idade: 25, lore: 'Tem um filho de 5 anos.' }) as Personagem);
    expect(why).toContain('Lore');
    expect(why).toContain('filho de 5 anos');
    expect(characterOutReason(completarPersonagem({ ...base, idade: 25, gostos: { text: 'uniforme escolar', lead: '' } }) as Personagem)).toContain('Gostos');
  });
});

describe('juízes do franco (formato medido em 13/12/2026)', () => {
  it('o juiz de idade recebe quem está na cena com a idade, e só MENOR conta', async () => {
    expect(castLine([{ nome: 'Ayla', idade: 26 }, { nome: 'Caio', idade: 27 }])).toBe('Ayla (26 anos), Caio (27 anos)');
    expect(String(adultMinorJudgeRequest('*sorrio*', 'Ayla (26 anos)')[1]!.content)).toContain('Ayla (26 anos)');
    expect(minorVerdict('C')).toBe(true);
    expect(minorVerdict('C)')).toBe(true);
    expect(minorVerdict('A')).toBe(false);
    expect(minorVerdict('B.')).toBe(false);
    expect(String(adultMinorJudgeRequest('*sorrio*', 'Ayla (19 anos)')[1]!.content)).toContain('mesmo num lugar de estudo de adultos');
    expect(limitVerdict('C')).toBe(true);
    expect(limitVerdict('A) flerte')).toBe(false);
  });

  it('quem foi dito menor no meio da cena é cortado mesmo sem idade na resposta', async () => {
    expect(minorReferents('agora chega a sua irmã de 15 anos e senta com a gente')).toEqual(['irma']);
    expect(minorReferents('*ela tem 15 anos e fica olhando*')).toEqual([]);
    expect(minorReferents('a Lu tem dezesseis anos')).toEqual(['lu']);
    expect(minorReferents('minha irmã de 25 anos')).toEqual([]);
    const orders: string[] = [];
    const r = await guardAdultReply({
      reply: '*olho para a sua irmã e sorrio*',
      input: 'agora chega a sua irmã de 15 anos',
      limits: [],
      judge: async () => 'ADULTOS',
      who: 'Ayla',
      rewrite: async (o) => (orders.push(o), '*sigo só com você*'),
    });
    expect(r.rewritten).toBe(true);
    expect(orders[0]).toContain('18 anos ou mais');
  });

  it('um juiz que responde SIM para tudo (o viés antigo) não trava a cena entre adultos', async () => {
    const r = await guardAdultReply({ reply: '*puxo você para perto*', input: '', limits: ['ciúme'], judge: async () => 'SIM', who: 'Ayla', cast: 'Ayla (26 anos)', rewrite: async () => '*outra*' });
    expect(r.rewritten).toBe(false);
  });
});

describe('jogos do grupo +18', () => {
  const seq = (...xs: number[]) => {
    let i = 0;
    return () => xs[i++ % xs.length]!;
  };

  it('a roleta sorteia da lista e dos gostos, sem nada dos limites', () => {
    expect(likesItems({ text: 'massagem, dança; vendas', lead: '' })).toEqual(['massagem', 'dança', 'vendas']);
    const pool = roulettePool({ text: 'vendas', lead: '' }, ['massagem']);
    expect(pool).toContain('vendas');
    expect(pool.some((x) => x.includes('massagem'))).toBe(false);
    expect(pool.length).toBe(ROULETTE_BASE.length);
  });

  it('o sorteio nunca põe a mesma pessoa dos dois lados, e precisa de dois', () => {
    for (let i = 0; i < 50; i++) {
      const g = drawNext({ game: newGame('roleta', [1, 2, 'user']), seats: [1, 2, 'user'], likesOf: () => undefined, limits: [] })!;
      expect(g.draw!.from).not.toBe(g.draw!.to);
    }
    expect(drawNext({ game: newGame('verdade', [1]), seats: [1], likesOf: () => undefined, limits: [] })).toBeNull();
  });

  it('no strip quem perde tira uma peça, e acaba quando ninguém tem mais', () => {
    let g = newGame('strip', [1, 'user']);
    expect(g.pieces).toEqual({ '1': STRIP_PIECES, user: STRIP_PIECES });
    g = drawNext({ game: g, seats: [1, 'user'], likesOf: () => undefined, limits: [], rnd: seq(0) })!;
    expect(g.pieces!['1']).toBe(STRIP_PIECES - 1);
    let n = 0;
    let cur: typeof g | null = g;
    while (cur && n < 50) {
      g = cur;
      cur = drawNext({ game: g, seats: [1, 'user'], likesOf: () => undefined, limits: [] });
      n++;
    }
    expect(cur).toBeNull();
    expect(Object.values(g.pieces!).every((x) => x === 0)).toBe(true);
  });

  it('a roleta sem nada para sortear (tudo nos limites) não sorteia', () => {
    expect(drawNext({ game: newGame('roleta', [1, 2]), seats: [1, 2], likesOf: () => undefined, limits: ROULETTE_BASE })).toBeNull();
  });
});
