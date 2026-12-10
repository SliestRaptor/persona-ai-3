import { describe, expect, it } from 'vitest';
import { completarPersona, completarPersonagem } from '../dados/tipos';
import { ancora, JANELA_DE_MENSAGENS, momento, montarMemoriaLonga, montarMensagens, montarSistema, montarSistemaCompacto, periodoDoDia, regraDeIdade, resolverNomes, splitOpening, type ContextoDoChat } from './prompt';
import { marcarPensamentos, temPensamento } from './pensamento';
import { conjuntoDe, ehCasal, ehRomance } from '../servicos/relacionamento';

const mei = completarPersonagem({
  nome: 'Mei',
  papel: 'estudante',
  descricao: '{char} é uma estudante de arquitetura que mora perto de {user}.',
  personalidade: 'Sarcástica, carente por dentro.',
  aparencia: 'Cabelo curto.',
  exemplosDeFala: 'Tá. Mas na próxima me avisa.',
  primeiraMensagem: 'Oi.',
  idade: 22,
  avatar: null,
  origem: 'teste',
  criadoEm: 0,
});
const persona = completarPersona({ nome: 'Caio', sobre: 'Trabalha até tarde.' });

function ctx(extra: Partial<ContextoDoChat> = {}): ContextoDoChat {
  return { personagem: mei, persona, memorias: [], tamanho: 'normal', sugestoes: true, agora: new Date(2026, 9, 22, 21, 30), ...extra };
}

describe('montarSistema', () => {
  const s = montarSistema(ctx());
  it('troca {char} e {user} na ficha', () => {
    expect(s).toContain('Mei é uma estudante de arquitetura que mora perto de Caio.');
    expect(s).not.toMatch(/\{(char|user)\}/i);
  });
  it('diz o período do dia e o dia da semana, no momento e não na parte fixa (cache)', () => {
    expect(momento(ctx())).toContain('quinta-feira, noite');
    expect(s).not.toContain('quinta-feira');
  });
  it('traz a regra do celular, do clima e dos boatos', () => {
    expect(s).toContain('[CELULAR]');
    expect(s).toContain('mude o clima');
    expect(s).toContain('fofoca');
  });
  it('só inclui o bloco de sugestões quando ligado', () => {
    expect(s).toContain('[SUGESTOES]');
    expect(montarSistema(ctx({ sugestoes: false }))).not.toContain('[SUGESTOES]');
  });
  it('lista as memórias quando existem, no bloco da memória longa', () => {
    const com = montarMemoriaLonga(ctx({ memorias: [{ texto: 'Caio gosta de café sem açúcar.' }] }));
    expect(com).toContain('O QUE VOCÊ SABE SOBRE CAIO');
    expect(com).toContain('- Caio gosta de café sem açúcar.');
    expect(montarMemoriaLonga(ctx())).not.toContain('O QUE VOCÊ SABE SOBRE');
    expect(s).not.toContain('O QUE VOCÊ SABE SOBRE');
  });
  it('sem persona preenchida, chama o usuário de "você" e pede para descobrir aos poucos', () => {
    const vazio = montarSistema(ctx({ persona: completarPersona({}) }));
    expect(vazio).toContain('conversa de chat com você');
    expect(vazio).toContain('Descubra aos poucos');
  });
  it('com cartão, ele vale no lugar da descrição, personalidade e aparência', () => {
    const com = montarSistema(ctx({ personagem: { ...mei, cartao: '{char} é a Mei compilada e fala com {user}.' } }));
    expect(com).toContain('Mei compilada e fala com Caio.');
    expect(com).not.toContain('Sarcástica, carente por dentro.');
    expect(com).toContain('Tá. Mas na próxima me avisa.');
  });
  it('o tamanho muda a faixa de palavras', () => {
    expect(montarSistema(ctx({ tamanho: 'curta' }))).toContain('20 a 50 palavras');
    expect(montarSistema(ctx({ tamanho: 'longa' }))).toContain('90 a 160 palavras');
  });
});

describe('trava de idade', () => {
  it('personagem menor: a regra entra no prompt', () => {
    const menor = { ...mei, idade: 16 };
    expect(regraDeIdade(menor, persona)).toContain('Mei é menor de idade');
    expect(montarSistema(ctx({ personagem: menor }))).toContain('é menor de idade');
  });
  it('persona menor também trava', () => {
    expect(regraDeIdade(mei, { ...persona, idade: 15 })).toContain('Caio é menor de idade');
  });
  it('os dois menores: plural', () => {
    expect(regraDeIdade({ ...mei, idade: 17 }, { ...persona, idade: 16 })).toContain('são menores');
  });
  it('idade não informada é ignorada; 18 não trava', () => {
    expect(regraDeIdade({ ...mei, idade: null }, persona)).toBeNull();
    expect(regraDeIdade({ ...mei, idade: 18 }, persona)).toBeNull();
    expect(montarSistema(ctx())).not.toContain('menor de idade');
  });
  it('abaixo de 14: romance nenhum, no prompt completo e no enxuto (7.8.0)', () => {
    const crianca = { ...mei, idade: 13, tipoDeHistoria: 'romance' as const, relacionamento: { ...mei.relacionamento, comeco: 'namorando' as const } };
    expect(ehRomance(crianca)).toBe(false);
    expect(ehCasal(crianca)).toBe(false);
    expect(conjuntoDe(crianca)).toBe('ficcao');
    const full = montarSistema(ctx({ personagem: crianca }));
    expect(full).toContain('é uma criança: nada de romance');
    expect(full).toContain('romance nenhum');
    expect(full).not.toContain('romance leve cabem');
    expect(full).not.toContain('O que Mei sente por');
    expect(montarSistemaCompacto(ctx({ personagem: crianca, compacto: true }))).toContain('é uma criança: nada de romance');
  });
  it('14 a 17 continua com o romance leve; idade vazia não trava (7.8.0)', () => {
    const quatorze = { ...mei, idade: 14, tipoDeHistoria: 'romance' as const };
    expect(ehRomance(quatorze)).toBe(true);
    expect(montarSistema(ctx({ personagem: quatorze }))).toContain('romance leve cabem');
    expect(montarSistema(ctx({ personagem: quatorze }))).not.toContain('é uma criança');
    expect(ehRomance({ ...mei, idade: null, tipoDeHistoria: 'romance' as const })).toBe(true);
  });
});

describe('scene openings', () => {
  const opening = '*Aldmere é um reino de montanha.*\n\n*{user} acabou de sentar.*\n\n*larga o caneco* Primeira vez aqui, {user}?';

  it('splits the narrator paragraphs from what the character does and says', () => {
    expect(splitOpening(opening)).toEqual({ narration: 'Aldmere é um reino de montanha.\n\n{user} acabou de sentar.', scene: '*larga o caneco* Primeira vez aqui, {user}?' });
    expect(splitOpening('*sorri* Oi.')).toEqual({ narration: '', scene: '*sorri* Oi.' });
    expect(splitOpening('*só ação*\n\n*outra ação*')).toEqual({ narration: 'só ação', scene: '*outra ação*' });
  });

  it('the narration goes to the system prompt as context and only the scene stays as her turn', () => {
    const m = montarMensagens(ctx(), [
      { papel: 'personagem', texto: opening },
      { papel: 'usuario', texto: 'Primeira, sim.' },
    ]);
    const sistema = m.filter((x) => x.role === 'system').map((x) => x.content).join('\n');
    expect(sistema).toContain('COMO A HISTÓRIA COMEÇOU');
    expect(sistema).toContain('Caio acabou de sentar.');
    expect(m.find((x) => x.role === 'assistant')).toMatchObject({ role: 'assistant', content: '*larga o caneco* Primeira vez aqui, Caio?' });
  });

  it('once the opening leaves the window, the narration leaves too', () => {
    const historico = [{ papel: 'personagem' as const, texto: opening }];
    for (let i = 0; i < JANELA_DE_MENSAGENS; i++) historico.push({ papel: i % 2 ? 'personagem' : 'usuario', texto: `fala ${i}` } as never);
    const m = montarMensagens(ctx(), historico);
    expect(m.filter((x) => x.role === 'system').map((x) => x.content).join('\n')).not.toContain('COMO A HISTÓRIA COMEÇOU');
    expect(m.some((x) => x.content.includes('Aldmere'))).toBe(false);
  });

  it('speaks like a person of that world, not a novel, and keeps secrets from strangers', () => {
    const s = montarSistema(ctx());
    expect(s).toContain('não é narrador nem escritor de livro');
    expect(s).toContain('não sai de graça');
    // Only the sheet's secret is kept; everything else is open, or she turns into a riddle.
    expect(s).toContain('Nada de mistério, frase enigmática');
    expect(s).toContain('ela mesma põe os nomes ou as opções na pergunta');
    expect(s).toContain('insiste uma ou duas vezes');
  });
});

describe('names without a persona name', () => {
  it('{user} becomes "você", with a capital at the start of a sentence or narration', () => {
    const t = resolverNomes('*{user} se mudou.* Oi, {user}. {user} chegou.\n{user} sorri.', mei, completarPersona({}));
    expect(t).toBe('*Você se mudou.* Oi, você. Você chegou.\nVocê sorri.');
    expect(resolverNomes('Oi, {user}.', mei, persona)).toBe('Oi, Caio.');
  });
});

describe('intimacy and romance heat', () => {
  const romance = { ...mei, tipoDeHistoria: 'romance' as const, relacionamento: { ativo: true, visivel: false, rivalidade: false } };
  const fiction = { ...romance, tipoDeHistoria: 'ficcao' as const };
  const atStage = (estagio: number) => ({ estagio }) as ContextoDoChat['estado'];

  it('sex jumps to after the act in every genre, and malice is allowed outside romance', () => {
    for (const p of [romance, fiction]) {
      const s = montarSistema(ctx({ personagem: p }));
      expect(s).toContain('corte para depois do ato');
      expect(s).toContain('em qualquer tipo de história');
      expect(s).not.toContain('desvie com naturalidade');
    }
  });
  it('romance heat grows with the stage', () => {
    expect(montarSistema(ctx({ personagem: romance, estado: { ...atStage(0) } as never }))).toContain('Malícia de começo');
    expect(montarSistema(ctx({ personagem: romance, estado: { ...atStage(2) } as never }))).toContain('Malícia crescente');
    expect(montarSistema(ctx({ personagem: romance, estado: { ...atStage(5) } as never }))).toContain('Desejo assumido');
    expect(montarSistema(ctx({ personagem: romance }))).toContain('cresce com a história');
  });
  it('fiction gets no default heat: the sheet decides', () => {
    const s = montarSistema(ctx({ personagem: fiction, estado: { ...atStage(4) } as never }));
    expect(s).not.toMatch(/Malícia de começo|Malícia crescente|Desejo assumido/);
  });
  it('with a minor involved there is no malice, no heat and no after-the-act line', () => {
    for (const [p, pe] of [
      [{ ...romance, idade: 16 }, persona],
      [romance, { ...persona, idade: 15 }],
    ] as const) {
      const s = montarSistema(ctx({ personagem: p, persona: pe, estado: { estagio: 5 } as never }));
      expect(s).toContain('menor de idade');
      expect(s).not.toMatch(/Malícia|Desejo assumido|depois do ato|safada/);
    }
  });
});

describe('pensamento do usuário', () => {
  it('marca o parêntese e não marca duas vezes', () => {
    const t = marcarPensamentos('Oi (espero que ela não note a toalha) tudo bem?', 'Caio', 'Mei');
    expect(t).toContain('(pensamento silencioso de Caio; Mei não ouve');
    expect(marcarPensamentos(t, 'Caio', 'Mei')).toBe(t);
    expect(temPensamento(t)).toBe(true);
  });
  it('texto sem parênteses fica igual', () => {
    expect(marcarPensamentos('oi', 'Caio', 'Mei')).toBe('oi');
  });
});

describe('montarMensagens', () => {
  const hist = [
    { papel: 'personagem' as const, texto: 'Oi.' },
    { papel: 'usuario' as const, texto: 'Oi (nervoso)' },
  ];
  const m = montarMensagens(ctx(), hist);

  it('começa com o system e termina com a fala do usuário', () => {
    expect(m[0]!.role).toBe('system');
    expect(m.at(-1)!.role).toBe('user');
  });
  it('cola o lembrete na última fala e instrui sobre o pensamento só quando há pensamento', () => {
    const ultima = m.at(-1)!.content;
    expect(ultima).toContain('LEMBRETE INTERNO');
    expect(ultima).toContain('pensamento silencioso de Caio');
    expect(ultima).toContain('TEM que mostrar um sinal perceptível');
    const sem = montarMensagens(ctx(), [{ papel: 'usuario', texto: 'oi' }]).at(-1)!.content;
    expect(sem).not.toContain('pensamento silencioso');
  });
  it('guarda só a janela mais recente do histórico, que anda em degraus (o começo fica igual entre os degraus)', () => {
    const longo = Array.from({ length: 80 }, (_, i) => ({ papel: (i % 2 ? 'personagem' : 'usuario') as 'usuario' | 'personagem', texto: `m${i}` }));
    const janela = (n: number) => montarMensagens(ctx(), [...longo.slice(0, n), { papel: 'usuario', texto: 'final' }]).filter((x) => x.role !== 'system');
    const r = janela(80);
    expect(r.length).toBeLessThanOrEqual(JANELA_DE_MENSAGENS);
    expect(r.length).toBeGreaterThanOrEqual(40);
    // Two turns later the window still starts at the same message: the cached prefix holds.
    expect(janela(70)[0]!.content).toBe(janela(72)[0]!.content);
  });
  it('marca os três pontos de cache: parte fixa, memória longa e a última fala dela antes da nova', () => {
    const m = montarMensagens(ctx({ memorias: [{ texto: 'Caio gosta de café.' }] }), [
      { papel: 'personagem', texto: 'Oi.' },
      { papel: 'usuario', texto: 'Oi!' },
      { papel: 'personagem', texto: 'Tudo bem?' },
      { papel: 'usuario', texto: 'Tudo.' },
    ]);
    expect(m.filter((x) => x.cache).map((x) => x.role)).toEqual(['system', 'system', 'assistant']);
    expect(m.find((x) => x.role === 'assistant' && x.cache)!.content).toBe('Tudo bem?');
    // What changes every turn rides with the last line, after the cache points.
    expect(m.at(-1)!.content).toContain('[O MOMENTO');
    expect(m.at(-1)!.cache).toBeUndefined();
  });
  it('o lembrete cita o bloco de sugestões só quando ligado', () => {
    expect(ancora(ctx(), false)).toContain('[SUGESTOES]');
    expect(ancora(ctx({ sugestoes: false }), false)).not.toContain('[SUGESTOES]');
  });
});

describe('periodoDoDia', () => {
  it('cobre o dia inteiro', () => {
    const h = (n: number) => periodoDoDia(new Date(2026, 0, 1, n));
    expect([h(4), h(5), h(11), h(12), h(14), h(18), h(22), h(23), h(0)]).toEqual(['madrugada', 'manhã', 'manhã', 'meio-dia', 'tarde', 'noite', 'noite', 'madrugada', 'madrugada']);
  });
});
