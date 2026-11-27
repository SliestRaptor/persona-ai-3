import { describe, expect, it } from 'vitest';
import { ancora, montarMensagens, montarSistema, temForaDaHistoria, type ContextoDoChat } from './prompt';
import { segmentos } from './formato';
import { completarEstado, completarPersona, completarPersonagem } from '../dados/tipos';
import { fichaDeObjeto } from '../servicos/arquivo';
import { phoneAllowed } from '../servicos/genres';
import type { GenreId } from '../servicos/genres';

const ctx = (genres: GenreId[], phoneMessages?: boolean): ContextoDoChat => ({
  personagem: { ...completarPersonagem({ nome: 'Ines', origem: 'teste', genres }), ...(phoneMessages === undefined ? {} : { phoneMessages }) },
  persona: completarPersona({ nome: 'Caio' }),
  memorias: [],
  tamanho: 'normal',
  sugestoes: false,
  agora: new Date(2026, 10, 7, 21, 0),
  estado: completarEstado({}),
});

describe('phone messages toggle', () => {
  it('starts off in worlds without phones and on everywhere else', () => {
    expect(phoneAllowed({ genres: ['fantasy'] })).toBe(false);
    expect(phoneAllowed({ genres: ['historical', 'comedy'] })).toBe(false);
    expect(phoneAllowed({ genres: ['postapoc'] })).toBe(false);
    expect(phoneAllowed({ genres: ['slice'] })).toBe(true);
    expect(phoneAllowed({ genres: [] })).toBe(true);
  });

  it('the sheet choice wins over the genre', () => {
    expect(phoneAllowed({ genres: ['fantasy'], phoneMessages: true })).toBe(true);
    expect(phoneAllowed({ genres: ['slice'], phoneMessages: false })).toBe(false);
  });

  it('off: the prompt has no [CELULAR] and says there are no phones', () => {
    const off = montarSistema(ctx(['fantasy']));
    expect(off).not.toContain('[CELULAR]');
    expect(off).toContain('não existe celular');
    const on = montarSistema(ctx(['slice']));
    expect(on).toContain('[CELULAR]');
    expect(montarSistema(ctx(['fantasy'], true))).toContain('[CELULAR]');
  });

  it('survives export and import, and stays automatic when missing', () => {
    expect(fichaDeObjeto({ nome: 'A', phoneMessages: false }).phoneMessages).toBe(false);
    expect('phoneMessages' in fichaDeObjeto({ nome: 'A' })).toBe(false);
    expect('phoneMessages' in fichaDeObjeto({ nome: 'A', phoneMessages: 'sim' })).toBe(false);
  });
});

describe('*action*, (thought) and {outside the story}', () => {
  it('the system prompt explains the three marks with examples', () => {
    const s = montarSistema(ctx([]));
    expect(s).toContain('*pego o copo de água na mesa e bebo*');
    expect(s).toContain('(será que já percebeu o meu segredo?)');
    expect(s).toContain('Nunca use chaves se Caio não usou antes');
    expect(s).toContain('Caio: {fala em inglês} Ines: {ok, now I will speak in English}');
  });

  it('the reminder asks for thoughts every turn and opens braces only when the user did', () => {
    const plain = montarMensagens(ctx([]), [{ papel: 'usuario', texto: 'oi' }]).at(-1)!.content;
    expect(plain).toContain('(pensamentos) de Ines');
    expect(plain).toContain('Nada de {chaves}');
    const ooc = montarMensagens(ctx([]), [{ papel: 'usuario', texto: '{fala em inglês} oi' }]).at(-1)!.content;
    expect(ooc).toContain('responda essa parte entre {chaves}');
    expect(ancora(ctx([]), false)).toContain('Nada de {chaves}');
  });

  it('names in braces are not talk outside the story', () => {
    expect(temForaDaHistoria('oi {user}, tudo bem {char}?')).toBe(false);
    expect(temForaDaHistoria('{pode falar em inglês?}')).toBe(true);
  });

  it('braces are drawn as their own segment', () => {
    expect(segmentos('{ok, now I will speak in English} *sorrio* (enfim)')).toEqual([
      { tipo: 'fora', texto: '{ok, now I will speak in English}' },
      { tipo: 'fala', texto: ' ' },
      { tipo: 'acao', texto: 'sorrio' },
      { tipo: 'fala', texto: ' ' },
      { tipo: 'pensamento', texto: '(enfim)' },
    ]);
  });
});

describe('romance heat', () => {
  const romance = (estagio: number, idade: number | null = 24) =>
    ({ ...ctx([]), personagem: { ...completarPersonagem({ nome: 'Ines', origem: 'teste', tipoDeHistoria: 'romance', idade }) }, estado: completarEstado({ estagio }) }) as ContextoDoChat;

  it('shows in the body: the wall and the almost-kiss come before the open desire', () => {
    const rising = montarSistema(romance(2));
    expect(rising).toContain('contra a parede');
    expect(rising).toContain('quase beijo');
    expect(montarSistema(romance(5))).toContain('prende Caio contra a parede e beija');
    expect(montarSistema(romance(0))).toContain('falar baixinho perto do ouvido');
  });

  it('always stops when the user says no, and the reminder asks for a gesture every turn', () => {
    expect(montarSistema(romance(5))).toContain('Se Caio recua ou diz não, Ines para na hora');
    expect(ancora(romance(2), false)).toContain('malícia em pelo menos um gesto');
  });

  it('nothing of it with a minor or outside romance', () => {
    const minor = romance(5, 16);
    expect(montarSistema(minor)).not.toContain('contra a parede');
    expect(ancora(minor, false)).not.toContain('malícia');
    const friends = { ...ctx([]), personagem: completarPersonagem({ nome: 'Ines', origem: 'teste', tipoDeHistoria: 'ficcao' }) };
    expect(ancora(friends, false)).not.toContain('Romance (');
    expect(montarSistema(friends)).not.toContain('contra a parede');
  });
});
