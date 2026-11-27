import { describe, expect, it } from 'vitest';
import { completarEstado, completarPersona, completarPersonagem, type EstadoDaConversa } from '../dados/tipos';
import { apelidosDoEstagio, montarSistema, type ContextoDoChat } from './prompt';

const mei = completarPersonagem({ nome: 'Mei', tipoDeHistoria: 'romance', idade: 22 });

function ctx(persona: Partial<ReturnType<typeof completarPersona>>, estado?: Partial<EstadoDaConversa>): ContextoDoChat {
  return { personagem: mei, persona: completarPersona({ nome: 'Caio', ...persona }), memorias: [], tamanho: 'normal', sugestoes: false, agora: new Date(2026, 9, 28, 21, 0), estado: completarEstado(estado) };
}

describe('traços da persona no prompt', () => {
  it('entram quando existem, mandando a personagem reagir a eles sem listar', () => {
    const s = montarSistema(ctx({ tracos: ['Tímido', 'Brincalhão'] }));
    expect(s).toContain('Caio é: Tímido, Brincalhão.');
    expect(s).toContain('sem nunca listá-los');
  });
  it('sem traços a linha não existe', () => {
    expect(montarSistema(ctx({}))).not.toContain('Caio é:');
  });
});

describe('apelidos por estágio no prompt', () => {
  it('usa os apelidos do estágio em que a conversa está (romance, estágio 2 = Amigos)', () => {
    const s = montarSistema(ctx({ apelidos: { Amigos: ['Cai', 'Caiozinho'], Juntos: ['amor'] } }, { estagio: 2 }));
    expect(s).toContain('Neste estágio Mei chama Caio de Cai ou Caiozinho');
    expect(s).not.toContain('amor');
  });
  it('estágio sem apelido não gera a linha', () => {
    const s = montarSistema(ctx({ apelidos: { Juntos: ['amor'] } }, { estagio: 0 }));
    expect(s).not.toContain('Neste estágio');
  });
  it('apelidosDoEstagio limpa vazios e limita a 3', () => {
    const p = completarPersona({ apelidos: { X: [' a ', '', 'b', 'c', 'd'] } });
    expect(apelidosDoEstagio(p, 'X')).toEqual(['a', 'b', 'c']);
    expect(apelidosDoEstagio(p, 'Y')).toEqual([]);
  });
});
