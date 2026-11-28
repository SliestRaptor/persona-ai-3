import { describe, expect, it } from 'vitest';
import { GUIA_DE_CAMPO, montarPedidoDeCampo, startOfStory } from './campos';
import { fichaVazia } from './ficha';

// 6.2.2: the opening is the first chapter. A character who starts out feeling nothing for {user}
// and falls in love later used to open the story already in love.

function coldThenInLove() {
  const f = fichaVazia();
  f.nome = 'Ilse';
  f.tipoDeHistoria = 'romance';
  f.descricao = 'No começo {char} não sente nada por {user} e nem repara nele. Com o tempo se apaixona.';
  f.fases = [
    { nome: 'Indiferente', texto: 'Trata {user} como mais um colega, sem interesse nenhum.', expressao: 'Responde curto e olha para o celular.', exemplos: '', gatilho: 'quando {user} a ajuda sem pedir nada' },
    { nome: 'Curiosa', texto: 'Começa a reparar em {user}.', expressao: 'Faz perguntas.', exemplos: '', gatilho: 'quando os dois passam uma noite conversando' },
    { nome: 'Apaixonada', texto: 'Está apaixonada por {user}.', expressao: 'Cora e procura desculpas para ficar perto.', exemplos: '', gatilho: '' },
  ];
  return f;
}

describe('abertura respeita o começo da história (6.2.2)', () => {
  it('a instrução não obriga mais um sinal de paixão e manda deixar o depois de fora', () => {
    const i = GUIA_DE_CAMPO.primeiraMensagem.instrucao;
    expect(i).not.toMatch(/corar|encarar um segundo a mais/);
    expect(i).toContain('A cena é o COMEÇO da história');
    expect(i).toContain('sem nenhum sinal de interesse');
    expect(i).toContain('não aparece na abertura');
  });

  it('o pedido diz como o personagem está no começo e que as fases seguintes ficam para depois', () => {
    for (const modo of ['gerar', 'aprimorar', 'acrescentar', 'alterar'] as const) {
      const f = coldThenInLove();
      if (modo !== 'gerar') f.primeiraMensagem = '*Na sala de aula, {char} senta do lado de {user}.* Oi.';
      const user = montarPedidoDeCampo('primeiraMensagem', f, modo, modo === 'alterar' ? 'mudar para a biblioteca' : '')[1].content;
      expect(user, modo).toContain('ONDE A HISTÓRIA COMEÇA');
      expect(user, modo).toContain('primeira fase de personalidade, "Indiferente"');
      expect(user, modo).toContain('sem interesse nenhum');
      expect(user, modo).toContain('As fases seguintes ("Curiosa", "Apaixonada") só chegam mais tarde');
    }
  });

  it('sem fases, ainda avisa onde a história começa; os outros campos não recebem esse bloco', () => {
    const f = coldThenInLove();
    f.fases = [];
    expect(startOfStory(f)).toContain('ONDE A HISTÓRIA COMEÇA');
    expect(startOfStory(f)).not.toContain('primeira fase');
    expect(montarPedidoDeCampo('descricao', coldThenInLove(), 'gerar')[1].content).not.toContain('ONDE A HISTÓRIA COMEÇA');
  });
});
