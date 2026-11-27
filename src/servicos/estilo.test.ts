import { describe, expect, it } from 'vitest';
import { buildCanonRequest } from './canon';
import { montarPedidoDeCampo } from './campos';
import { fichaVazia } from './ficha';
import { detectarDefeitos, lembreteDeEstilo } from './qualidade';
import { SOUNDS, soundForReply } from './sounds';

describe('escrita casual, sem poesia (4.4.0)', () => {
  it('o detector pega a frase poética que ele pediu para cortar', () => {
    const ruins = [
      'O tempo parece parar quando você sorri.',
      'A luz dourada banha o seu rosto.',
      'O vento sussurra o seu nome.',
      'O silêncio pesa entre nós dois.',
      'As sombras dançam na parede.',
      'Seus olhos feito o mar me prendem.',
      'Meu coração dança só de te ver.',
    ];
    for (const r of ruins) expect(detectarDefeitos(r), r).toContain('poetico');
    expect(lembreteDeEstilo('O silêncio pesa no quarto.', [])).toContain('como alguém conversando');
  });

  it('conversa normal não é marcada (errar pra cá custa mais que deixar passar)', () => {
    const boas = [
      'Tá ficando tarde, hein. Bora?',
      'Sei lá, o tempo passou rápido hoje.',
      'Liga a luz aí, não tô vendo nada.',
      'Que vento, quase levou meu boné.',
      'Fiquei em silêncio porque não sabia o que dizer.',
      '*encosto na janela* E aí, vai ficar parado aí?',
    ];
    for (const b of boas) expect(detectarDefeitos(b), b).not.toContain('poetico');
  });

  it('a regra casual está no prompt dos geradores e do personagem que já existe', () => {
    const [sys] = montarPedidoDeCampo('descricao', fichaVazia(), 'gerar');
    expect(sys!.content).toContain('Escreva simples e casual');
    const [canonSys] = buildCanonRequest({ who: 'Makima', twist: '', relationship: 'romance' });
    expect(canonSys!.content).toContain('Nada poético');
    const [, user] = montarPedidoDeCampo('primeiraMensagem', fichaVazia(), 'gerar');
    expect(user!.content).toContain('linguagem simples');
  });
});

describe('efeitos sonoros (4.4.0)', () => {
  it('cada som é curto, baixo e com frequência audível', () => {
    for (const [id, notes] of Object.entries(SOUNDS)) {
      expect(notes.length, id).toBeGreaterThan(0);
      const end = Math.max(...notes.map((n) => n.at + n.dur));
      expect(end, id).toBeLessThan(0.5);
      for (const n of notes) {
        expect(n.gain, id).toBeLessThanOrEqual(0.5);
        expect(n.freq, id).toBeGreaterThan(100);
        expect(n.freq, id).toBeLessThan(4000);
      }
    }
  });

  it('mensagem de celular vibra; o resto toca o som de resposta', () => {
    expect(soundForReply('[CELULAR]chego às 8[/CELULAR]')).toBe('phone');
    expect(soundForReply('*sorrio* Oi!')).toBe('receive');
  });
});
