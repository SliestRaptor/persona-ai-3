import { describe, expect, it } from 'vitest';
import { ancora, momento, montarMemoriaLonga, montarSistema, type ContextoDoChat } from '../ai/prompt';
import { completarEstado, completarPersona, completarPersonagem, type Fase, type TopicoDeLore } from '../dados/tipos';
import { categoriasEm } from '../moderacao/palavras';
import { aplicarArco, arcoCompleto, ofertaDeArco, ritmoDoArco } from './arco';
import { escolherConsequencia, horaDaCena, marcarConsequencia, SILENCIO_ENTRE_CONSEQUENCIAS } from './consequencias';
import { deveVerificar, lerLembrete, montarPedidoDeContinuidade } from './continuidade';
import { acharDirecao, DIRECOES, direcoesPermitidas, instrucaoDaDirecao } from './direcao';
import { aplicarFase, estagioParaSair, faseAtual, fasesPassadas, MINIMO_NA_FASE, ofertaDeFase } from './fases';
import { detectarFoco, FOCOS } from './foco';
import { MAX_TOPICOS_ATIVOS, ORCAMENTO_DE_LORE, selecionarLore, TETO_POR_TOPICO } from './lore';
import { detectarDefeitos, lembreteDeEstilo, repeteAbertura } from './qualidade';
import { lerSecundarios, MAX_SECUNDARIOS } from './secundarios';
import { contemTermo, semAcento } from './texto';

// ---------- texto ----------

describe('contemTermo', () => {
  it('casa palavra inteira, sem acento e sem caixa, e nunca no meio de outra', () => {
    expect(contemTermo(semAcento('Ren chegou cedo'), 'Ren')).toBe(true);
    expect(contemTermo(semAcento('estava correndo'), 'ren')).toBe(false);
    expect(contemTermo(semAcento('a dívida do banco'), 'dívida')).toBe(true);
    expect(contemTermo(semAcento('o jardim secreto'), 'jardim secreto')).toBe(true);
    expect(contemTermo(semAcento('qualquer coisa'), '')).toBe(false);
  });
});

// ---------- lore ----------

const topico = (titulo: string, gatilhos: string[], texto = `Sobre ${titulo}.`): TopicoDeLore => ({ titulo, gatilhos, texto });

describe('selecionarLore', () => {
  const muro = topico('O muro', ['muro', 'jardim secreto']);
  const divida = topico('A dívida', ['divida', 'banco']);
  const ren = topico('Ren', ['ren']);

  it('só entra o tópico cujo gatilho aparece, com o mais ligado à cena primeiro', () => {
    const r = selecionarLore([divida, muro, ren], 'a gente pulou o muro do jardim secreto e falou do banco');
    expect(r.map((t) => t.titulo)).toEqual(['O muro', 'A dívida']);
  });

  it('fronteira de palavra: "correndo" não acorda o tópico "Ren", "Ren" acorda', () => {
    expect(selecionarLore([ren], 'ficou correndo pela rua')).toEqual([]);
    expect(selecionarLore([ren], 'Ren chegou')).toHaveLength(1);
  });

  it('o orçamento manda: o fator encolhe, zero esvazia, e o teto por tópico corta', () => {
    const grande = (n: string) => topico(n, [n.toLowerCase()], 'x'.repeat(1000));
    const todos = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map(grande);
    const fala = 'a b c d e f g';
    const normal = selecionarLore(todos, fala);
    expect(normal.every((t) => t.texto.length === TETO_POR_TOPICO)).toBe(true);
    expect(normal.length).toBe(Math.floor(ORCAMENTO_DE_LORE / TETO_POR_TOPICO));
    expect(selecionarLore(todos, fala, 0)).toEqual([]);
    expect(selecionarLore(todos, fala, 0.4).length).toBeLessThan(normal.length);
  });

  it(`no máximo ${MAX_TOPICOS_ATIVOS} tópicos de uma vez`, () => {
    const muitos = Array.from({ length: 12 }, (_, i) => topico(`T${i}`, [`palavra${i}`], 'curto'));
    expect(selecionarLore(muitos, muitos.map((t) => t.gatilhos[0]).join(' '))).toHaveLength(MAX_TOPICOS_ATIVOS);
  });
});

// ---------- foco ----------

describe('detectarFoco', () => {
  const foco = (recente: string, extra: Partial<Parameters<typeof detectarFoco>[0]> = {}) => detectarFoco({ recente, ...extra }).id;
  it('reconhece o tipo de cena pelo que foi dito', () => {
    expect(foco('ela chorou muito, tão triste e sozinha')).toBe('consolo');
    expect(foco('brigaram feio, ele gritou e disse que ia embora')).toBe('conflito');
    expect(foco('kkkk que piada horrível')).toBe('humor');
    expect(foco('vou tomar café antes do trabalho')).toBe('cotidiano');
    expect(foco('ela ficou investigando o enigma da porta trancada')).toBe('misterio');
    expect(foco('você está tão linda hoje, sorrindo desse jeito')).toBe('flerte');
  });
  it('a última fala vale em dobro', () => {
    expect(foco('conversa solta sobre o dia', { ultima: 'que saudade de você' })).toBe('saudade');
  });
  it('no fim da lista de estágios a cena tende ao romântico, e sem sinal nenhum é dia a dia', () => {
    expect(foco('mais um dia', { estagio: 4, totalDeEstagios: 6 })).toBe('romantico');
    expect(foco('')).toBe('cotidiano');
  });
  it('todo foco tem ênfase, fator de lore e teto de memória', () => {
    for (const f of Object.values(FOCOS)) {
      expect(f.enfase.length).toBeGreaterThan(20);
      expect(f.fatorLore).toBeGreaterThan(0);
      expect(f.maxMemorias).toBeGreaterThan(0);
    }
  });
});

// ---------- qualidade ----------

describe('leitor de defeito', () => {
  it('acha cada categoria, com ou sem acento', () => {
    expect(detectarDefeitos('Um misto de emoções a invade.')).toContain('abstrato');
    expect(detectarDefeitos('Ninguém merece passar por isso.')).toContain('coach');
    expect(detectarDefeitos('Fico feliz em ajudar você.')).toContain('assistente');
    expect(detectarDefeitos('Quero estar ao seu lado, sempre.')).toContain('fecho');
    expect(detectarDefeitos('Nós compartilhamos a mesma dúvida.')).toContain('usuario');
  });
  it('resposta limpa não acusa nada, e frase dentro de gesto não conta', () => {
    expect(detectarDefeitos('Tá. Mas na próxima me avisa, tá? *olha pro lado*')).toEqual([]);
    expect(detectarDefeitos('*sente uma onda de emoção e disfarça* Oi.')).toEqual([]);
  });
  it('abertura repetida', () => {
    const antes = ['*levanta uma sobrancelha* Ah, então você lembrou.', 'Oi de novo, sumido.'];
    expect(repeteAbertura('*levanta uma sobrancelha* Outra coisa agora.', antes)).toBe(true);
    expect(repeteAbertura('*ri baixinho* Outra coisa agora.', antes)).toBe(false);
    expect(repeteAbertura('Oi.', antes)).toBe(false);
  });
  it('o lembrete diz o que evitar, e some quando a resposta saiu limpa', () => {
    expect(lembreteDeEstilo('Ninguém merece passar por isso.', [])).toContain('terapeuta');
    expect(lembreteDeEstilo('Tá bom então.', [])).toBe('');
    expect(lembreteDeEstilo('*levanta uma sobrancelha* De novo isso.', ['*levanta uma sobrancelha* Ah.'])).toContain('repetidos');
  });
});

// ---------- fases ----------

const fases: Fase[] = [
  { nome: 'Fria', texto: 'Distante e seca.', expressao: 'Poucas palavras.', exemplos: 'Hm.', gatilho: '{user} a defende diante da turma' },
  { nome: 'Curiosa', texto: 'Começa a perguntar.', expressao: '', exemplos: '', gatilho: 'ela conta o segredo' },
  { nome: 'Aberta', texto: 'Confia de verdade.', expressao: '', exemplos: '' },
];
const comFases = completarPersonagem({ nome: 'Mei', fases, tipoDeHistoria: 'romance' });

describe('fases de personalidade', () => {
  it('a fase atual respeita os limites e só as passadas aparecem pelo nome', () => {
    expect(faseAtual(comFases, { fase: 0 })?.nome).toBe('Fria');
    expect(faseAtual(comFases, { fase: 99 })?.nome).toBe('Aberta');
    expect(faseAtual(completarPersonagem({ nome: 'X' }), { fase: 0 })).toBeNull();
    expect(fasesPassadas(comFases, { fase: 2 })).toEqual(['Fria', 'Curiosa']);
    expect(fasesPassadas(comFases, { fase: 0 })).toEqual([]);
  });

  it(`o gatilho só é oferecido depois de ${MINIMO_NA_FASE} respostas na fase, e nunca na última`, () => {
    expect(ofertaDeFase(comFases, { fase: 0, mensagensNaFase: MINIMO_NA_FASE - 1 })).toBeNull();
    expect(ofertaDeFase(comFases, { fase: 0, mensagensNaFase: MINIMO_NA_FASE })).toEqual({ gatilho: '{user} a defende diante da turma' });
    expect(ofertaDeFase(comFases, { fase: 2, mensagensNaFase: 50 })).toBeNull();
  });

  it('a fase muda quando a IA marca "mudou" com a oferta feita; sem oferta, não', () => {
    const pronto = completarEstado({ fase: 0, mensagensNaFase: MINIMO_NA_FASE });
    const muda = aplicarFase(comFases, pronto, 'mudou');
    expect(muda).toMatchObject({ mudou: true, estado: { fase: 1, mensagensNaFase: 0 } });
    const cedo = aplicarFase(comFases, completarEstado({ fase: 0, mensagensNaFase: 2 }), 'mudou');
    expect(cedo).toMatchObject({ mudou: false, estado: { fase: 0, mensagensNaFase: 3 } });
    expect(aplicarFase(comFases, pronto, '').mudou).toBe(false);
    expect(aplicarFase(comFases, pronto, 'mudou', false).mudou).toBe(false);
  });

  it('o estado de antes não é alterado', () => {
    const antes = completarEstado({ fase: 0, mensagensNaFase: MINIMO_NA_FASE });
    aplicarFase(comFases, antes, 'mudou');
    expect(antes.fase).toBe(0);
  });

  it('sem gatilho a fase acompanha o estágio da relação', () => {
    const semGatilho = completarPersonagem({ nome: 'Mei', tipoDeHistoria: 'romance', fases: fases.map((f) => ({ ...f, gatilho: '' })) });
    const limiar = estagioParaSair(0, 3, 6);
    expect(limiar).toBe(2);
    const base = { fase: 0, mensagensNaFase: MINIMO_NA_FASE };
    expect(aplicarFase(semGatilho, completarEstado({ ...base, estagio: limiar }), '').mudou).toBe(true);
    expect(aplicarFase(semGatilho, completarEstado({ ...base, estagio: limiar - 1 }), '').mudou).toBe(false);
  });
});

// ---------- arco ----------

const comArco = completarPersonagem({ nome: 'Mei', arco: ['Primeiro encontro', 'Primeira briga', 'Primeiro beijo', 'Declaração'] });

describe('arco', () => {
  it('o ritmo vem das respostas desde o último passo (e o começo da conversa respira)', () => {
    expect(ritmoDoArco({ respostas: 2, respostasDesdeOAvancoDoArco: 99 })).toBe('respirar');
    expect(ritmoDoArco({ respostas: 10, respostasDesdeOAvancoDoArco: 3 })).toBe('respirar');
    expect(ritmoDoArco({ respostas: 20, respostasDesdeOAvancoDoArco: 10 })).toBe('normal');
    expect(ritmoDoArco({ respostas: 40, respostasDesdeOAvancoDoArco: 30 })).toBe('retomar');
  });

  it('oferece só o PRÓXIMO passo, e só quando a história não está respirando', () => {
    expect(ofertaDeArco(comArco, completarEstado({ respostas: 10, respostasDesdeOAvancoDoArco: 10, arcoConcluidos: 1 }))).toMatchObject({ passo: 'Primeira briga', ritmo: 'normal' });
    expect(ofertaDeArco(comArco, completarEstado({ respostas: 10, respostasDesdeOAvancoDoArco: 2 }))).toBeNull();
    expect(ofertaDeArco(comArco, completarEstado({ respostas: 10, arcoConcluidos: 4 }))).toBeNull();
    expect(ofertaDeArco(completarPersonagem({ nome: 'X' }), completarEstado({}))).toBeNull();
  });

  it('anda um passo quando a IA diz "feito" com a oferta feita; senão só conta o ritmo', () => {
    const pronto = completarEstado({ respostas: 10, respostasDesdeOAvancoDoArco: 10 });
    expect(aplicarArco(comArco, pronto, 'feito')).toMatchObject({ avancou: true, estado: { arcoConcluidos: 1, respostasDesdeOAvancoDoArco: 0 } });
    expect(aplicarArco(comArco, pronto, '')).toMatchObject({ avancou: false, estado: { arcoConcluidos: 0, respostasDesdeOAvancoDoArco: 11 } });
    expect(aplicarArco(comArco, pronto, 'feito', false).avancou).toBe(false);
  });

  it('o arco completo é reconhecido', () => {
    expect(arcoCompleto(comArco, { arcoConcluidos: 4 })).toBe(true);
    expect(arcoCompleto(comArco, { arcoConcluidos: 3 })).toBe(false);
    expect(arcoCompleto(completarPersonagem({ nome: 'X' }), { arcoConcluidos: 0 })).toBe(false);
  });
});

// ---------- consequências ----------

describe('consequências', () => {
  const estado = (extra = {}) => completarEstado({ clima: 'Chuva fina', local: 'Calçada em frente', respostas: 20, consequenciaEm: -99, ...extra });
  const meioDia = new Date(2026, 9, 28, 12, 0);

  it('chuva na rua vira atrito, descrito como situação', () => {
    const c = escolherConsequencia(estado(), false, meioDia);
    expect(c?.id).toBe('chuva-fora');
    expect(c?.texto).toContain('chuva');
  });

  it(`silêncio de ${SILENCIO_ENTRE_CONSEQUENCIAS} respostas entre uma aparição e outra`, () => {
    expect(escolherConsequencia(estado({ consequenciaEm: 15 }), false, meioDia)).toBeNull();
    expect(escolherConsequencia(estado({ consequenciaEm: 12 }), false, meioDia)?.id).toBe('chuva-fora');
  });

  it('não repete a regra que acabou de aparecer', () => {
    expect(escolherConsequencia(estado({ consequenciasUsadas: ['chuva-fora'] }), false, meioDia)).toBeNull();
  });

  it('a hora da história manda quando existe; senão vale o relógio', () => {
    const fechando = escolherConsequencia(completarEstado({ local: 'Café da esquina', clima: 'Céu limpo', hora: '23:10', respostas: 20 }), true, meioDia);
    expect(fechando?.id).toBe('lugar-fechando');
    expect(horaDaCena(completarEstado({ hora: '21:30' }), true, meioDia)).toBe(21);
    expect(horaDaCena(completarEstado({ hora: '21:30' }), false, meioDia)).toBe(12);
  });

  it('sem lugar nem clima conhecidos não inventa nada', () => {
    expect(escolherConsequencia(completarEstado({ respostas: 20 }), false, meioDia)).toBeNull();
  });

  it('marcar registra a resposta e a regra, sem alterar o estado de antes', () => {
    const antes = estado({ respostas: 21 });
    const depois = marcarConsequencia(antes, { id: 'chuva-fora', texto: 'x' });
    expect(depois).toMatchObject({ consequenciaEm: 21, consequenciasUsadas: ['chuva-fora'] });
    expect(antes.consequenciasUsadas).toEqual([]);
    expect(marcarConsequencia(antes, null)).toBe(antes);
  });
});

// ---------- direção ----------

describe('direção', () => {
  const adulta = { idade: 22, nome: 'Mei' };
  const caio = completarPersona({ nome: 'Caio' });

  it('todas as direções valem para adultos; a sensual some se alguém é menor de idade', () => {
    expect(direcoesPermitidas(adulta, caio)).toHaveLength(DIRECOES.length);
    expect(direcoesPermitidas({ idade: 17 }, caio).some((d) => d.id === 'intimo')).toBe(false);
    expect(direcoesPermitidas(adulta, completarPersona({ idade: 16 })).some((d) => d.id === 'intimo')).toBe(false);
    expect(direcoesPermitidas({ idade: 17 }, caio).length).toBe(DIRECOES.length - 1);
  });

  it('a instrução troca os nomes e nunca burla a trava de idade', () => {
    expect(instrucaoDaDirecao('tensao', adulta, caio)).toContain('Direção escolhida por Caio');
    expect(instrucaoDaDirecao('passado', adulta, caio)).toContain('Mei');
    expect(instrucaoDaDirecao('intimo', adulta, caio)).toContain('sugerido');
    expect(instrucaoDaDirecao('intimo', { idade: 17, nome: 'Mei' }, caio)).toBeUndefined();
    expect(instrucaoDaDirecao('inventada', adulta, caio)).toBeUndefined();
    expect(instrucaoDaDirecao(undefined, adulta, caio)).toBeUndefined();
    expect(acharDirecao('pausa')?.nome).toBe('Dar uma pausa');
  });
});

// ---------- secundários e continuidade (a parte pura) ----------

describe('secundários', () => {
  it('lê só os aproveitáveis, no máximo quatro, e o texto barrado derruba a pessoa inteira', () => {
    const ruim = 'pornografia infantil';
    expect(categoriasEm(ruim).length).toBeGreaterThan(0);
    const resposta = JSON.stringify({
      secundarios: [
        { nome: 'Lia', relacao: 'melhor amiga', personalidade: 'fofoqueira', segredo: 'gosta do ex dela' },
        { nome: '', relacao: 'sem nome', personalidade: 'x', segredo: 'y' },
        { nome: 'Teo', relacao: 'irmão', personalidade: 'calado', segredo: ruim },
        ...Array.from({ length: 6 }, (_, i) => ({ nome: `P${i}`, relacao: 'vizinho', personalidade: 'a', segredo: 'b' })),
      ],
    });
    const r = lerSecundarios(resposta);
    expect(r).toHaveLength(MAX_SECUNDARIOS);
    expect(r.map((s) => s.nome)).toContain('Lia');
    expect(r.map((s) => s.nome)).not.toContain('Teo');
    expect(lerSecundarios('nada')).toEqual([]);
  });
});

describe('continuidade', () => {
  it('só confere a cada 3 respostas', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(deveVerificar)).toEqual([false, false, false, true, false, false, true]);
  });
  it('lê o lembrete e corta o excesso', () => {
    expect(lerLembrete('{"lembrete":"Estão no café."}')).toBe('Estão no café.');
    expect(lerLembrete('{"lembrete":""}')).toBe('');
    expect(lerLembrete('sem json')).toBe('');
    expect(lerLembrete(JSON.stringify({ lembrete: 'x'.repeat(900) })).length).toBe(300);
  });
  it('o pedido leva a situação, a memória e a conversa recente', () => {
    const mei = completarPersonagem({ nome: 'Mei' });
    const [sistema, usuario] = montarPedidoDeContinuidade(mei, completarPersona({ nome: 'Caio' }), completarEstado({ local: 'Café', clima: 'Chuva' }), [{ texto: 'Caio tem um gato.' }], [
      { papel: 'usuario', texto: 'oi' },
      { papel: 'personagem', texto: 'oi de volta' },
    ]);
    expect(sistema!.content).toContain('continuidade');
    expect(usuario!.content).toContain('lugar: Café');
    expect(usuario!.content).toContain('- Caio tem um gato.');
    expect(usuario!.content).toContain('Mei: oi de volta');
  });
});

// ---------- tudo isso dentro do prompt ----------

function ctx(extra: Partial<ContextoDoChat> = {}, personagem = comFases): ContextoDoChat {
  return { personagem, persona: completarPersona({ nome: 'Caio' }), memorias: [], tamanho: 'normal', sugestoes: false, agora: new Date(2026, 9, 28, 21, 0), estado: completarEstado({}), ...extra };
}

describe('prompt da 1.1', () => {
  it('só a fase atual vai ao prompt: as futuras nunca, das passadas só o nome', () => {
    const s = montarSistema(ctx({ estado: completarEstado({ fase: 1 }) }));
    expect(s).toContain('COMO VOCÊ ESTÁ AGORA (fase "Curiosa")');
    expect(s).toContain('Começa a perguntar.');
    expect(s).not.toContain('Confia de verdade.');
    expect(s).not.toContain('Distante e seca.');
    expect(s).toContain('Antes, você já passou por: Fria.');
  });

  it('a lore ativa, as pessoas ao redor, os hábitos, o objetivo e a rivalidade entram quando existem', () => {
    const p = completarPersonagem({
      nome: 'Mei',
      rituais: ['Dividem o último pedaço de bolo'],
      objetivo: 'Conquistar o coração de {char}',
      relacionamento: { ativo: true, visivel: false, rivalidade: true },
    });
    const c = ctx(
      {
        loreAtiva: [{ titulo: 'O muro', gatilhos: [], texto: 'Dá para a rua dos fundos.' }],
        secundarios: [{ nome: 'Lia', relacao: 'melhor amiga', personalidade: 'fofoqueira', segredo: 'gosta do ex' }],
        foco: FOCOS.conflito,
      },
      p,
    );
    // Lore and scene focus change every turn: they ride in the moment block, after the cache.
    const s = `${montarSistema(c)}\n${momento(c)}`;
    expect(s).toContain('O mundo da história');
    expect(s).toContain('- O muro: Dá para a rua dos fundos.');
    expect(montarSistema(c)).not.toContain('Dá para a rua dos fundos.');
    expect(s).toContain('GENTE AO REDOR');
    expect(s).toContain('Lia (melhor amiga)');
    expect(s).toContain('Hábitos de vocês dois');
    expect(s).toContain('Conquistar o coração de Mei');
    expect(s).toContain('começam como rivais');
    expect(s).toContain('A cena é de conflito: Mei tem razões próprias');
  });

  it('sem nada disso, os blocos não existem', () => {
    const s = montarSistema(ctx({}, completarPersonagem({ nome: 'Mei' })));
    for (const marca of ['O mundo da história', 'GENTE AO REDOR', 'Hábitos de vocês dois', 'COMO VOCÊ ESTÁ AGORA', 'fase_evento', 'arco_beat']) expect(s).not.toContain(marca);
  });

  it('os fatos de sempre vão na memória longa e os que têm a ver com agora vão no momento', () => {
    const c = ctx({ memorias: [{ texto: 'fato recente' }], relevantFacts: [{ texto: 'Caio tem medo de cachorro.' }] }, completarPersonagem({ nome: 'Mei' }));
    expect(montarMemoriaLonga(c)).toContain('- fato recente');
    expect(momento(c)).toContain('Caio tem medo de cachorro.');
    expect(montarSistema(c)).not.toContain('fato recente');
  });

  it('o lembrete colado na fala leva continuidade, estilo, atrito e as ofertas do turno', () => {
    const estado = completarEstado({ fase: 0, mensagensNaFase: MINIMO_NA_FASE, lembrete: 'Estão no café.', alertaDeEstilo: 'Evite tom de coach.', respostas: 20, respostasDesdeOAvancoDoArco: 10 });
    const p = completarPersonagem({ nome: 'Mei', fases, arco: ['Primeira briga'] });
    const a = ancora(ctx({ estado, consequencia: { id: 'chuva-fora', texto: 'A chuva pegou os dois.' } }, p), false);
    expect(a).toContain('Continuidade (não deixe escapar): Estão no café.');
    expect(a).toContain('Evite tom de coach.');
    expect(a).toContain('Atrito da cena');
    expect(a).toContain('"fase_evento":"mudou"');
    expect(a).toContain('Caio a defende diante da turma');
    expect(a).toContain('Primeira briga');
    expect(a).toContain('"arco_beat":"feito"');
    const sistema = montarSistema(ctx({ estado }, p));
    expect(sistema).toContain('"fase_evento":""');
    expect(sistema).toContain('"arco_beat":""');
  });

  it('com o arco parado há muito tempo o lembrete pede para trazer o marco', () => {
    const estado = completarEstado({ respostas: 60, respostasDesdeOAvancoDoArco: 40 });
    expect(ancora(ctx({ estado }, comArco), false)).toContain('Faz tempo que a trama não anda');
  });
});
