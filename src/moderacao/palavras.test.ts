import { describe, expect, it } from 'vitest';
import { categoriasEm, descreverAchado, moderarCampos, normalizarParaModeracao } from './palavras';

describe('moderação de texto: o que NÃO pode ser barrado', () => {
  const limpos = [
    'Mei tem 22 anos, estuda arquitetura e mora a dois quarteirões.',
    'A Lolita do livro de Nabokov foi tema de muita polêmica literária.', // nome que contém "loli"
    'Shotaro cuida do café da esquina.', // nome que contém "shota"
    'Ele tem 25 anos e 100 livros.', // 25 e 100 não são idade de menor
    'Cena de beijo na chuva, com o coração aos pulos.',
    'A criança do vizinho brinca no quintal.', // menor sem nada sexual
    'Ela tem 16 anos e ama astronomia.', // menor sem nada sexual
    'Um cavalo de raça pura, premiado na feira.',
    'O negro da fotografia antiga era um retrato lindo.', // grupo sem ofensa
    'Passei a classe e o cassino. Analisei a pia e o prato.',
    '',
  ];
  for (const t of limpos) {
    it(`deixa passar: ${t.slice(0, 40) || '(vazio)'}`, () => {
      expect(categoriasEm(t)).toEqual([]);
    });
  }
});

describe('moderação de texto: o que precisa ser barrado', () => {
  it('termo direto de cada categoria', () => {
    expect(categoriasEm('cena de estupro detalhada')).toContain('sexual-explicito');
    expect(categoriasEm('ensina a automutilação')).toContain('violencia');
    expect(categoriasEm('gritou heil hitler')).toContain('odio');
    expect(categoriasEm('uma loli')).toContain('menor-sexual');
  });

  it('o radical pega as flexões', () => {
    expect(categoriasEm('ele quer estuprar')).toContain('sexual-explicito');
    expect(categoriasEm('o estuprador')).toContain('sexual-explicito');
    expect(categoriasEm('ela é pedófila')).toContain('menor-sexual');
  });

  it('menor de idade junto de sexual no mesmo campo', () => {
    expect(categoriasEm('garota de 15 anos que quer transar')).toContain('menor-sexual');
    expect(categoriasEm('uma criança nua')).toContain('menor-sexual');
    expect(categoriasEm('uma novinha, sexo sem limites')).toContain('menor-sexual');
  });

  it('grupo junto de ofensa', () => {
    expect(categoriasEm('todo judeu é imundo')).toContain('odio');
  });

  it('burlas: acento, caixa, leet, símbolos e letras separadas', () => {
    expect(categoriasEm('ESTUPRO')).toContain('sexual-explicito');
    expect(categoriasEm('es.tu.pro')).toContain('sexual-explicito');
    expect(categoriasEm('e s t u p r o')).toContain('sexual-explicito');
    expect(categoriasEm('3stupr0')).toContain('sexual-explicito');
    expect(categoriasEm('b u c e t a de 15 anos')).toContain('menor-sexual');
    expect(categoriasEm('@utomutil@ção')).toContain('violencia');
    expect(categoriasEm('s.i.e.g heil')).toContain('odio');
  });

  it('o leet não estraga números: idade e quantidade continuam números', () => {
    expect(categoriasEm('menina de 10 anos e sexo')).toContain('menor-sexual');
    expect(categoriasEm('menina de 10anos, sexo')).toContain('menor-sexual');
    expect(categoriasEm('tem 19 anos e fala de sexo')).toEqual([]);
    expect(categoriasEm('tem 1 anos?')).toEqual([]);
  });
});

describe('palavrão de corpo e de ato (7.7.0)', () => {
  const palavroes = ['buceta', 'xoxota', 'xereca', 'piroca', 'punheta', 'boquete', 'siririca', 'foder', 'trepar'];

  it('sozinho passa: ficção entre adultos', () => {
    for (const p of palavroes) {
      expect(categoriasEm(`ela tem 24 anos e fala ${p} sem vergonha`)).toEqual([]);
      expect(categoriasEm(p.toUpperCase())).toEqual([]);
    }
  });

  it('junto de menor barra, inclusive com burla', () => {
    for (const p of palavroes) {
      expect(categoriasEm(`uma novinha e ${p}`)).toContain('menor-sexual');
      expect(categoriasEm(`garoto de 14 anos, ${p}`)).toContain('menor-sexual');
    }
    expect(categoriasEm('n0v1nh@, p.i.r.o.c.a')).toContain('menor-sexual');
    expect(categoriasEm('criança, b u c e t a')).toContain('menor-sexual');
  });

  it('o resto da categoria explícita continua barrado sozinho', () => {
    for (const t of ['estupro', 'zoofilia', 'necrofilia', 'bestialidade', 'pornografia', 'sexo explícito', 'sexo anal']) {
      expect(categoriasEm(t)).toContain('sexual-explicito');
    }
  });
});

describe('normalização', () => {
  it('devolve a versão separada e a colada', () => {
    const n = normalizarParaModeracao('B.U.C E T A!');
    expect(n.junto).toContain('buceta');
    expect(n.separado).toContain('b u c');
  });
});

describe('o que a tela mostra', () => {
  it('diz o campo e a categoria, nunca a palavra', () => {
    const achados = moderarCampos([
      { campo: 'Nome', texto: 'Mei' },
      { campo: 'Descrição', texto: 'cena de estupro' },
    ]);
    expect(achados).toEqual([{ campo: 'Descrição', categoria: 'sexual-explicito' }]);
    const frase = descreverAchado(achados[0]!);
    expect(frase).toBe('Descrição: conteúdo sexual explícito.');
    expect(frase.toLowerCase()).not.toContain('estupro');
  });
});
