import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ancora, montarSistema, type ContextoDoChat } from '../ai/prompt';
import { db } from '../dados/db';
import { completarEstado, completarPersona, completarPersonagem } from '../dados/tipos';
import { CATALOGO, semearCatalogo } from '../personagens/catalogo';
import { importarArquivo, exportarPersonagem } from './arquivo';
import { lerEstadoDaIA, aplicarEstadoDaIA } from './estado';
import { cleanGenres, GENRES, MAX_GENRES } from './genres';

const base = completarPersonagem({ nome: 'Ines', descricao: '{char} mora perto de {user}.', origem: 'teste' });
const ctx = (genres: string[]): ContextoDoChat => ({
  personagem: { ...base, genres: cleanGenres(genres) },
  persona: completarPersona({ nome: 'Caio' }),
  memorias: [],
  tamanho: 'normal',
  sugestoes: false,
  agora: new Date(2026, 10, 6, 21, 0),
  estado: completarEstado({}),
});

describe('genres', () => {
  it('each genre has a strong rule and a short reminder, without raw names left over', () => {
    for (const g of GENRES) {
      const s = montarSistema(ctx([g.id]));
      expect(s, g.id).toContain('O GÊNERO DA HISTÓRIA');
      expect(s, g.id).toContain(g.directive.split('.')[0]!);
      expect(s, g.id).not.toMatch(/\{(char|user)\}/);
      expect(ancora(ctx([g.id]), false), g.id).toContain(g.reminder.replace(/\{user\}/g, 'Caio').slice(0, 20));
    }
  });

  it('comedy never goes grim and horror never jokes, whatever the sheet says', () => {
    const comedy = montarSistema(ctx(['comedy']));
    expect(comedy).toContain('Nada medonho, triste ou pesado');
    const horror = montarSistema(ctx(['horror']));
    expect(horror).toContain('não faz piada');
    expect(horror).toContain('dar medo em Caio');
    expect(ancora(ctx(['horror']), false)).toContain('sem piada nenhuma');
  });

  it('without genres nothing changes in the prompt', () => {
    expect(montarSistema(ctx([]))).not.toContain('O GÊNERO DA HISTÓRIA');
  });

  it('mixing genres says how to mix them', () => {
    expect(montarSistema(ctx(['horror', 'comedy']))).toContain('Os gêneros se misturam');
  });

  it('cleanGenres drops unknown ids, repeats and anything past the limit', () => {
    expect(cleanGenres(['horror', 'horror', 'nope', 'comedy', 'drama', 'slice'])).toEqual(['horror', 'comedy', 'drama']);
    expect(cleanGenres('horror')).toEqual([]);
    expect(MAX_GENRES).toBe(3);
  });

  it('genres survive export and import', () => {
    const p = { ...base, genres: cleanGenres(['mystery', 'fantasy']) };
    const r = importarArquivo('ines.pai3.json', new TextEncoder().encode(exportarPersonagem(p)));
    expect(r.ficha.genres).toEqual(['mystery', 'fantasy']);
  });
});

describe('catalog genres', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('every catalog character has one to three known genres', () => {
    for (const { chave, ficha } of CATALOGO) {
      expect(ficha.genres.length, chave).toBeGreaterThanOrEqual(1);
      expect(cleanGenres(ficha.genres), chave).toEqual(ficha.genres);
    }
  });

  it('a catalog character from before 1.6.0 gets its genres, and genres the person chose stay', async () => {
    const [nerys, elowen] = CATALOGO;
    const a = (await db.personagens.add({ ...nerys!.ficha, genres: [], avatar: null, origem: 'catalogo', criadoEm: 1 })) as number;
    const b = (await db.personagens.add({ ...elowen!.ficha, genres: ['comedy'], avatar: null, origem: 'catalogo', criadoEm: 2 })) as number;
    await db.ajustes.put({ chave: 'catalogo-semeado', valor: CATALOGO.map((e) => e.chave) });
    await db.ajustes.put({ chave: 'catalogo-fotos', valor: CATALOGO.map((e) => e.chave) });
    await semearCatalogo();
    expect((await db.personagens.get(a))!.genres).toEqual(nerys!.ficha.genres);
    expect((await db.personagens.get(b))!.genres).toEqual(['comedy']);
  });
});

describe('scene tags in the hidden block', () => {
  const p = completarPersonagem({ nome: 'Ines' });

  it('reads the four tags, with or without accents, and ignores anything off the list', () => {
    const lido = lerEstadoDaIA('{"local":"Taverna","clima":"Chuva","ambiente":"quente","luz":"Noite","tom":"romântico","efeito":"vaga-lumes"}');
    expect(lido!.scene).toEqual({ ambient: 'quente', light: 'noite', mood: 'romantico', effect: 'vagalumes' });
    expect(lerEstadoDaIA('{"ambiente":"lava","luz":"meio-dia"}')!.scene).toEqual({ ambient: '', light: '', mood: '', effect: '' });
  });

  it('an empty tag keeps the previous one, so the background never flickers back', () => {
    const first = aplicarEstadoDaIA(completarEstado({}), p, lerEstadoDaIA('{"ambiente":"neve","luz":"dia","tom":"triste","efeito":"neve"}')).estado;
    const next = aplicarEstadoDaIA(first, p, lerEstadoDaIA('{"local":"Rua"}')).estado;
    expect([next.sceneAmbient, next.sceneLight, next.sceneMood, next.sceneEffect]).toEqual(['neve', 'dia', 'triste', 'neve']);
  });

  it('the prompt asks for the four tags with their lists', () => {
    const s = montarSistema(ctx([]));
    expect(s).toContain('"ambiente":"","luz":"","tom":"","efeito":""');
    expect(s).toContain('quente|frio|natureza');
    expect(s).toContain('nenhum|chuva|tempestade');
  });
});
