import { describe, expect, it } from 'vitest';
import { completarPersona } from '../dados/tipos';
import { regraDeGenero } from './prompt';

describe('gênero de quem conversa (4.3.0)', () => {
  it('cada escolha vira uma regra clara; sem escolha, a IA não presume', () => {
    expect(regraDeGenero(completarPersona({ nome: 'Ana', genero: 'feminino' }), 'Ana')).toContain('Ana é mulher');
    expect(regraDeGenero(completarPersona({ genero: 'masculino' }), 'você')).toContain('é homem');
    expect(regraDeGenero(completarPersona({ genero: 'neutro' }), 'Sam')).toContain('evite adjetivos, artigos e pronomes com gênero');
    expect(regraDeGenero(completarPersona(undefined), 'você')).toContain('não presuma');
  });

  it('perfil antigo (sem o campo) e valor estranho viram "não dito"', () => {
    expect(completarPersona({ nome: 'x' }).genero).toBe('');
    expect(completarPersona({ nome: 'x', genero: 'outro' as never }).genero).toBe('');
  });
});
