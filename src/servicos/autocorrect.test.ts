import { describe, expect, it } from 'vitest';
import { CORRECTIONS, finishText, fixSpaceBeforePunctuation, fixWordBefore, isBoundary } from './autocorrect';

/** Types `text` one character at a time, the way the screen sees it, and returns the final text. */
function type(text: string, capitalize = true): string {
  let out = '';
  for (const ch of text) {
    out += ch;
    if (!isBoundary(ch)) continue;
    const w = fixWordBefore(out, out.length, 1, new Set(), capitalize);
    if (w) out = w.text;
    const p = fixSpaceBeforePunctuation(out, out.length);
    if (p) out = p.text;
  }
  return out;
}

describe('corretor automático (6.5.0)', () => {
  it('troca abreviação e acento que faltou, ao terminar a palavra', () => {
    expect(type('oi, vc ta bem? ')).toBe('Oi, você tá bem? ');
    expect(type('eu nao sei q fazer hj ')).toBe('Eu não sei que fazer hoje ');
    expect(type('ja falei com a mae dele ')).toBe('Já falei com a mãe dele ');
    expect(type('to com fome, tbm ')).toBe('Tô com fome, também ');
  });

  it('mantém maiúscula e caixa alta de quem digitou', () => {
    expect(type('Vc ')).toBe('Você ');
    expect(type('oi VC ')).toBe('Oi VOCÊ ');
  });

  it('põe maiúscula no começo da frase e depois de . ! ? e de quebra de linha', () => {
    expect(type('oi. tudo bem? sim! e ai ')).toBe('Oi. Tudo bem? Sim! E ai ');
    expect(type('linha um\nlinha dois ')).toBe('Linha um\nLinha dois ');
  });

  it('não mexe na caixa logo depois de *ação*, (pensamento) e {recado}, nem em risada', () => {
    expect(type('*sorrio* oi ')).toBe('*sorrio* oi ');
    expect(type('(sera que ela viu) ')).toBe('(será que ela viu) ');
    expect(type('{deixa a cena mais calma} ')).toBe('{deixa a cena mais calma} ');
    expect(type('kkkk ')).toBe('kkkk ');
    expect(type('haha ')).toBe('haha ');
  });

  it('nunca troca o que pode estar certo, nem pedaço de palavra, número, link ou {user}', () => {
    expect(type('ela esta aqui e e isso ')).toBe('Ela esta aqui e e isso ');
    expect(type('pq vc foi? ')).toBe('Pq você foi? ');
    expect(type('vou ve-la amanha ')).toBe('Vou ve-la amanhã ');
    expect(type('olha {user} ')).toBe('Olha {user} ');
    expect(type('site.com/vc ')).toBe('Site.com/vc ');
    expect(type('as 3vc ')).toBe('As 3vc ');
  });

  it('tira o espaço antes da vírgula e da interrogação', () => {
    expect(type('oi , tudo bem ? ')).toBe('Oi, tudo bem? ');
  });

  it('no campo em minúsculas de propósito (o Papel) corrige sem pôr maiúscula', () => {
    expect(type('estudante de musica ', false)).toBe('estudante de música ');
  });

  it('a palavra que a pessoa desfez fica como ela escreveu', () => {
    expect(fixWordBefore('vc ', 3, 1, new Set(['vc']), false)).toBeNull();
  });

  it('a última palavra também é corrigida ao enviar, mesmo sem espaço depois', () => {
    expect(finishText('tudo bem com vc')).toBe('tudo bem com você');
    expect(finishText('tudo bem com vc?')).toBe('tudo bem com você?');
    expect(finishText('oi')).toBe('Oi');
    expect(finishText('')).toBe('');
  });

  it('a lista só tem trocas de verdade, em minúsculas e sem travessão', () => {
    for (const [wrong, right] of Object.entries(CORRECTIONS)) {
      expect(wrong).toBe(wrong.toLowerCase());
      expect(right, wrong).not.toBe(wrong);
      expect(right).not.toMatch(/[—–]/);
    }
    // the ambiguous ones stay out on purpose
    for (const w of ['esta', 'e', 'pq', 'obg', 'medico', 'manha', 'pais', 'nos']) expect(CORRECTIONS[w], w).toBeUndefined();
  });
});
