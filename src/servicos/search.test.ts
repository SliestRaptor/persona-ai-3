import { describe, expect, it } from 'vitest';
import type { Mensagem } from '../dados/tipos';
import { searchMessages } from './search';

const m = (id: number, texto: string, papel: 'usuario' | 'personagem' = 'personagem'): Mensagem => ({ id, conversaId: 1, papel, texto, criadoEm: id });

describe('busca no histórico', () => {
  const lista = [m(1, '*sorri* Você lembra do Café Lume?'), m(2, 'lembro sim, o cafe da esquina', 'usuario'), m(3, '[CELULAR]chego no café às 8[/CELULAR]'), m(4, 'nada a ver')];

  it('acha sem acento e sem maiúscula, todas as palavras, a mais nova primeiro', () => {
    expect(searchMessages(lista, 'cafe').map((h) => h.mensagem.id)).toEqual([3, 2, 1]);
    expect(searchMessages(lista, 'café lume').map((h) => h.mensagem.id)).toEqual([1]);
    expect(searchMessages(lista, 'x')).toEqual([]);
  });

  it('marca o trecho com o texto que a pessoa vê, sem os asteriscos nem a marca do celular', () => {
    const [hit] = searchMessages(lista, 'lume');
    expect(hit!.parts.map((p) => p.text).join('')).toBe('sorri Você lembra do Café Lume?');
    expect(hit!.parts.find((p) => p.match)!.text).toBe('Lume');
    expect(searchMessages(lista, 'chego')[0]!.parts.map((p) => p.text).join('')).toBe('chego no café às 8');
  });

  it('troca {char} e {user} antes de procurar', () => {
    const r = searchMessages([m(1, '{user} chegou')], 'caio', (t) => t.replace('{user}', 'Caio'));
    expect(r).toHaveLength(1);
  });
});
