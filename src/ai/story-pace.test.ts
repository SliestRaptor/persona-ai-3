import { describe, expect, it } from 'vitest';
import { completarEstado, completarPersona, completarPersonagem } from '../dados/tipos';
import { montarPedidoDoPacote } from '../servicos/criacao';
import { fichaVazia } from '../servicos/ficha';
import { ancora, EARLY_REPLIES, montarSistema, montarSistemaCompacto, storyIsEarly, type ContextoDoChat } from './prompt';

// The bug (6.8.1): a character who is cold to {user} at the start and treats {user} well later was
// already treating {user} well on the second message. The sheet and the summary tell the whole road.
const cold = completarPersonagem({
  nome: 'Riven',
  papel: 'mercenário',
  tipoDeHistoria: 'romance',
  cartao: 'No começo {char} é frio e grosso com {user}, mal responde. Depois de ganhar a confiança dele, começa a tratar {user} bem e a se apaixonar.',
  exemplosDeFala: '*sorrio* Você ficou, né? Que bom.',
  idade: 25,
  avatar: null,
  origem: 'teste',
  criadoEm: 0,
});
const persona = completarPersona({ nome: 'Caio' });

function ctx(estado = completarEstado({}), extra: Partial<ContextoDoChat> = {}): ContextoDoChat {
  return { personagem: cold, persona, memorias: [], tamanho: 'normal', sugestoes: false, agora: new Date(2026, 10, 28, 21, 0), estado, ...extra };
}

describe('onde a história está (6.8.1)', () => {
  it('no começo, o prompt diz que a ficha é o caminho e que vocês estão no começo', () => {
    const s = montarSistema(ctx());
    expect(s).toContain('ONDE A HISTÓRIA ESTÁ');
    expect(s).toContain('Isso é o caminho possível, não onde vocês estão');
    expect(s).toContain('Vocês estão no COMEÇO da história');
    // The examples show later moods; they say so.
    expect(s).toContain('deles vem só o jeito de falar, nunca o quanto Riven gosta de Caio agora');
    // The romance rule no longer invents a hidden feeling when the sheet says there is none.
    expect(s).toContain('Se no começo não há sentimento, não invente sinal nenhum');
  });

  it('o lembrete perto da resposta repete que ainda é o começo', () => {
    expect(ancora(ctx(), false)).toContain('Ainda é o começo da história');
  });

  it('depois que a história andou, o "começo" sai, mas a regra do caminho fica', () => {
    const later = completarEstado({ respostas: EARLY_REPLIES, estagio: 0 });
    const moved = completarEstado({ respostas: 5, estagio: 1 });
    for (const est of [later, moved]) {
      expect(storyIsEarly(cold, est)).toBe(false);
      const s = montarSistema(ctx(est));
      expect(s).not.toContain('Vocês estão no COMEÇO da história');
      expect(s).toContain('Isso é o caminho possível, não onde vocês estão');
      expect(ancora(ctx(est), false)).not.toContain('Ainda é o começo');
    }
  });

  it('o prompt enxuto da IA do aparelho também leva o ponto da história', () => {
    expect(montarSistemaCompacto(ctx())).toContain('Vocês estão no COMEÇO da história');
  });

  it('o resumo novo separa o começo do que vem mais tarde', () => {
    const f = { ...fichaVazia(), nome: 'Riven', descricao: 'Mercenário frio.' };
    const pedido = montarPedidoDoPacote(f, { cartao: true, falas: false, lore: false, rituais: false, arco: false });
    const text = pedido.map((m) => (typeof m.content === 'string' ? m.content : '')).join(' ');
    expect(text).toContain('como trata {user} no começo da história');
    expect(text).toContain('deixa claro que é só mais tarde');
  });
});
