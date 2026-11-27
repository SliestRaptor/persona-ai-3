import { describe, expect, it } from 'vitest';
import { listaDeTextos, lerObjetoJson, texto } from './json';

describe('lerObjetoJson', () => {
  it('lê objeto limpo e com texto em volta', () => {
    expect(lerObjetoJson('{"a": 1}')).toEqual({ a: 1 });
    expect(lerObjetoJson('Claro! Aqui: {"a": "x"} pronto.')).toEqual({ a: 'x' });
  });
  it('aceita cerca de código e vírgula sobrando', () => {
    expect(lerObjetoJson('```json\n{"a": [1, 2,], "b": "x",}\n```')).toEqual({ a: [1, 2], b: 'x' });
  });
  it('lê bloco cortado no meio, descartando o fragmento incompleto', () => {
    expect(lerObjetoJson('{"local": "praça", "clima": "chuv')).toEqual({ local: 'praça', clima: 'chuv' });
    expect(lerObjetoJson('{"local": "praça", "clima":')).toEqual({ local: 'praça' });
    expect(lerObjetoJson('{"lista": ["a", "b", "c')).toEqual({ lista: ['a', 'b', 'c'] });
  });
  it('sem objeto nenhum, null', () => {
    expect(lerObjetoJson('nada aqui')).toBeNull();
    expect(lerObjetoJson('[1,2]')).toBeNull();
    expect(lerObjetoJson('')).toBeNull();
  });
});

describe('ajudantes', () => {
  it('texto corta e ignora o que não é string', () => {
    expect(texto('  oi  ')).toBe('oi');
    expect(texto(5)).toBe('');
    expect(texto('abcdef', 3)).toBe('abc');
  });
  it('listaDeTextos limpa, limita e descarta o que não é texto', () => {
    expect(listaDeTextos(['a', ' b ', 3, '', 'c'], 2)).toEqual(['a', 'b']);
    expect(listaDeTextos('x', 3)).toEqual([]);
  });
});
