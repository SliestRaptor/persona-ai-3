import { describe, expect, it } from 'vitest';
import { dividirEmPartes, extrairEstadoBruto, extrairSugestoes, semBlocosEscondidos, semSugestoes, textoParaGuardar } from './blocos';

describe('semSugestoes (texto parcial do streaming)', () => {
  it('corta o bloco inteiro', () => {
    expect(semSugestoes('Oi!\n[SUGESTOES]\n1) a\n[/SUGESTOES]')).toBe('Oi!');
  });
  it('corta o bloco ainda aberto', () => {
    expect(semSugestoes('Oi!\n[SUGESTOES]\n1) a')).toBe('Oi!');
  });
  it('esconde um começo de marcador que ainda nem terminou', () => {
    expect(semSugestoes('Oi!\n[SUGE')).toBe('Oi!');
    expect(semSugestoes('Oi! [')).toBe('Oi!');
  });
  it('não mexe em colchete que não é marcador', () => {
    expect(semSugestoes('Oi [rindo]')).toBe('Oi [rindo]');
  });
  it('aceita o marcador em minúsculas', () => {
    expect(semSugestoes('Oi\n[sugestoes]\n1) a')).toBe('Oi');
  });
});

describe('extrairSugestoes', () => {
  it('lê três sugestões numeradas e devolve o texto limpo', () => {
    const r = extrairSugestoes('Você demorou.\n[SUGESTOES]\n1) Desculpa, me atrasei\n2) Senti sua falta\n3) "Quase? Então ia mandar mesmo"\n[/SUGESTOES]');
    expect(r.texto).toBe('Você demorou.');
    expect(r.sugestoes).toEqual(['Desculpa, me atrasei', 'Senti sua falta', 'Quase? Então ia mandar mesmo']);
  });
  it('aceita marcadores com traço e bloco sem fechamento', () => {
    const r = extrairSugestoes('Oi\n[SUGESTOES]\n- a\n- b');
    expect(r.sugestoes).toEqual(['a', 'b']);
  });
  it('limita a 3, tira repetidas e descarta as longas demais', () => {
    const longa = 'x'.repeat(120);
    const r = extrairSugestoes(`Oi\n[SUGESTOES]\n1) a\n2) A\n3) ${longa}\n4) b\n5) c\n6) d\n[/SUGESTOES]`);
    expect(r.sugestoes).toEqual(['a', 'b', 'c']);
  });
  it('sem bloco: nenhuma sugestão e texto igual', () => {
    expect(extrairSugestoes('Só uma fala.')).toEqual({ texto: 'Só uma fala.', sugestoes: [] });
  });
});

describe('dividirEmPartes', () => {
  it('separa fala e mensagem de celular', () => {
    expect(dividirEmPartes('Oi.\n[CELULAR]tá vivo?[/CELULAR]\nTchau.')).toEqual([
      { tipo: 'fala', texto: 'Oi.' },
      { tipo: 'celular', texto: 'tá vivo?' },
      { tipo: 'fala', texto: 'Tchau.' },
    ]);
  });
  it('celular ainda aberto já aparece como celular', () => {
    expect(dividirEmPartes('Oi.\n[CELULAR]tá vi')).toEqual([
      { tipo: 'fala', texto: 'Oi.' },
      { tipo: 'celular', texto: 'tá vi' },
    ]);
  });
  it('esconde marcador de celular só começado e o bloco de sugestões', () => {
    expect(dividirEmPartes('Oi.\n[CELU')).toEqual([{ tipo: 'fala', texto: 'Oi.' }]);
    expect(dividirEmPartes('Oi.\n[SUGESTOES]\n1) a')).toEqual([{ tipo: 'fala', texto: 'Oi.' }]);
  });
  it('texto sem marcação vira uma fala só', () => {
    expect(dividirEmPartes('Só isso.')).toEqual([{ tipo: 'fala', texto: 'Só isso.' }]);
  });
  it('texto vazio não vira parte nenhuma', () => {
    expect(dividirEmPartes('')).toEqual([]);
  });
});

describe('bloco [ESTADO]', () => {
  const estado = '[ESTADO]{"local":"café","relacao":"igual"}[/ESTADO]';

  it('some do texto parcial: inteiro, aberto ou só começado', () => {
    expect(semBlocosEscondidos(`Oi!\n${estado}\n[SUGESTOES]\n1) a\n[/SUGESTOES]`)).toBe('Oi!');
    expect(semBlocosEscondidos('Oi!\n[ESTADO]{"local":"ca')).toBe('Oi!');
    expect(semBlocosEscondidos('Oi!\n[ESTA')).toBe('Oi!');
    expect(semBlocosEscondidos('Oi [rindo] e tchau')).toBe('Oi [rindo] e tchau');
  });

  it('corta no primeiro dos dois blocos, em qualquer ordem', () => {
    expect(semBlocosEscondidos('Oi\n[SUGESTOES]\n1) a\n[/SUGESTOES]\n[ESTADO]{}[/ESTADO]')).toBe('Oi');
  });

  it('o balão nunca mostra o estado, nem enquanto chega', () => {
    expect(dividirEmPartes('*sorri* Oi\n[ESTADO]{"clima":"chuva"')).toEqual([{ tipo: 'fala', texto: '*sorri* Oi' }]);
  });

  it('extrai o miolo do bloco, mesmo cortado ou antes das sugestões', () => {
    expect(extrairEstadoBruto(`Oi\n${estado}`)).toBe('{"local":"café","relacao":"igual"}');
    expect(extrairEstadoBruto('Oi\n[ESTADO]{"local":"café"')).toBe('{"local":"café"');
    expect(extrairEstadoBruto('Oi\n[ESTADO]{"a":1}\n[SUGESTOES]\n1) x')).toBe('{"a":1}');
    expect(extrairEstadoBruto('Oi sem bloco')).toBeNull();
  });

  it('sugestões param onde o estado começa', () => {
    const r = extrairSugestoes('Oi\n[SUGESTOES]\n1) a\n2) b\n[ESTADO]{"x":1}[/ESTADO]');
    expect(r.sugestoes).toEqual(['a', 'b']);
    expect(r.texto).toBe('Oi');
  });

  it('textoParaGuardar devolve texto limpo, sugestões e estado', () => {
    const r = textoParaGuardar(`Oi *sorri*\n${estado}\n[SUGESTOES]\n1) a\n2) b\n3) c\n[/SUGESTOES]`);
    expect(r.texto).toBe('Oi *sorri*');
    expect(r.sugestoes).toEqual(['a', 'b', 'c']);
    expect(r.estadoBruto).toBe('{"local":"café","relacao":"igual"}');
  });
});