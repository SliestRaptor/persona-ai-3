import { describe, expect, it } from 'vitest';
import { buildCanonRequest } from './canon';
import { montarPedidoDeCampo } from './campos';
import { fichaVazia } from './ficha';
import { detectarDefeitos, lembreteDeEstilo } from './qualidade';
import { SOUNDS, soundForReply, storySound } from './sounds';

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
      // The thunder rolls a little longer on purpose (6.8.0); everything else stays under half a second.
      expect(end, id).toBeLessThan(id === 'thunder' ? 1.6 : 0.5);
      for (const n of notes) {
        // Filtered noise keeps only a slice of its energy, so it gets more gain (measured: still quiet).
        expect(n.gain, id).toBeLessThanOrEqual(n.noise ? 3 : 0.5);
        expect(n.freq, id).toBeGreaterThan(100);
        expect(n.freq, id).toBeLessThan(4000);
      }
    }
  });

  it('mensagem de celular vibra; o resto toca o som de resposta', () => {
    expect(soundForReply('[CELULAR]chego às 8[/CELULAR]')).toBe('phone');
    expect(soundForReply('*sorrio* Oi!')).toBe('receive');
  });

  it('6.8.0: iniciativa bate antes; a história que anda tem o próprio som', () => {
    expect(soundForReply('Sumiu?', true)).toBe('initiative');
    expect(soundForReply('[CELULAR]sumiu?[/CELULAR]', true)).toBe('phone');
    expect(storySound(1, '', '')).toBe('closer');
    expect(storySound(-1, '', '')).toBe('distant');
    expect(storySound(0, 'chuva', 'tempestade')).toBe('thunder');
    expect(storySound(0, 'tempestade', 'tempestade')).toBeNull();
    expect(storySound(0, '', 'chuva')).toBeNull();
    // Getting closer in the middle of a storm: the relationship wins, one sound only.
    expect(storySound(1, '', 'tempestade')).toBe('closer');
  });

  it('6.8.0: os sons novos existem e os de ruído usam um filtro de verdade', () => {
    for (const id of ['initiative', 'closer', 'distant', 'delete', 'version', 'created', 'thunder'] as const) {
      expect(SOUNDS[id].length, id).toBeGreaterThan(0);
    }
    for (const n of [...SOUNDS.delete, ...SOUNDS.thunder]) {
      if (n.noise) expect(['lowpass', 'highpass', 'bandpass']).toContain(n.noise);
    }
    expect(SOUNDS.thunder.some((n) => n.noise === 'lowpass')).toBe(true);
  });
});
