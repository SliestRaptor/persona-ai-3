import { describe, expect, it } from 'vitest';
import { completarEstado, completarPersona, completarPersonagem, type Personagem } from '../dados/tipos';
import { ancora, montarSistema, montarSistemaCompacto, romanceHeat, storyIsEarly, type ContextoDoChat } from '../ai/prompt';
import { fichaDeObjeto } from './arquivo';
import { fichaComoDados, startOfStory } from './campos';
import { aplicarEstadoDaIA, lerEstadoDaIA, MIN_REPLIES_PER_STAGE } from './estado';
import { fichaVazia } from './ficha';
import { conjuntoDe, ehCasal, estagioAtual, estagioInicial, estagiosDe, indiceDoEstagio, INICIO_DO_CASAL, statusDoCasal } from './relacionamento';

const married = completarPersonagem({ nome: 'Aria', idade: 27, tipoDeHistoria: 'romance', relacionamento: { ativo: true, visivel: true, rivalidade: false, comeco: 'casados' }, avatar: null, origem: 'teste', criadoEm: 0 });
const fresh = completarPersonagem({ nome: 'Lyra', idade: 24, tipoDeHistoria: 'romance', avatar: null, origem: 'teste', criadoEm: 0 });

function ctx(p: Personagem, estado = completarEstado({})): ContextoDoChat {
  return { personagem: p, persona: completarPersona({ nome: 'Caio' }), memorias: [], tamanho: 'normal', sugestoes: false, agora: new Date(2026, 10, 29, 22, 0), estado };
}

describe('personagem que já começa num relacionamento (7.4.0)', () => {
  it('casal tem a própria lista de estágios e começa em "Apaixonados"', () => {
    expect(ehCasal(married)).toBe(true);
    expect(statusDoCasal(married)).toBe('casados');
    expect(conjuntoDe(married)).toBe('casal');
    expect(estagiosDe(married).map((s) => s.nome)).toEqual(['Em crise', 'Distantes', 'Na rotina', 'Apaixonados', 'Inseparáveis']);
    expect(estagioInicial(married)).toBe(INICIO_DO_CASAL);
    // A new conversation (no stage noted yet) is at the couple's start.
    expect(estagioAtual(married, completarEstado({})).nome).toBe('Apaixonados');
  });

  it('do zero, nada muda', () => {
    expect(ehCasal(fresh)).toBe(false);
    expect(statusDoCasal(fresh)).toBeNull();
    expect(estagioAtual(fresh, completarEstado({})).nome).toBe('Desconhecidos');
  });

  it('casal só vale em romance; amizade e aventura segue com a lista dela', () => {
    const friends = { ...married, tipoDeHistoria: 'ficcao' as const };
    expect(ehCasal(friends)).toBe(false);
    expect(conjuntoDe(friends)).toBe('ficcao');
  });

  it('conversa antiga de um personagem que virou casal não cai em "Em crise": volta ao começo do casal', () => {
    const oldState = completarEstado({ estagio: 0 }); // saved before, on the romance list (no list noted)
    expect(indiceDoEstagio(married, oldState)).toBe(INICIO_DO_CASAL);
    const notedRomance = completarEstado({ estagio: 4, estagioConjunto: 'romance' });
    expect(indiceDoEstagio(married, notedRomance)).toBe(INICIO_DO_CASAL);
    // And back: a couple story switched to "from scratch" starts at the first romance stage.
    expect(indiceDoEstagio(fresh, completarEstado({ estagio: 3, estagioConjunto: 'casal' }))).toBe(0);
    // Old romance conversations (no list noted) keep their stage as always.
    expect(indiceDoEstagio(fresh, completarEstado({ estagio: 2 }))).toBe(2);
  });

  it('a relação do casal anda na lista do casal, e a lista fica anotada na conversa', () => {
    const start = completarEstado({ respostas: MIN_REPLIES_PER_STAGE });
    const down = aplicarEstadoDaIA(start, married, lerEstadoDaIA('{"relacao":"desceu","motivo":"brigaram feio"}'));
    expect(down.passo).toBe(-1);
    expect(estagioAtual(married, down.estado).nome).toBe('Na rotina');
    expect(down.estado.estagioConjunto).toBe('casal');
    const up = aplicarEstadoDaIA(completarEstado({ respostas: MIN_REPLIES_PER_STAGE }), married, lerEstadoDaIA('{"relacao":"subiu"}'));
    expect(estagioAtual(married, up.estado).nome).toBe('Inseparáveis');
    // An "igual" reply also notes the list, so the stage never drifts.
    const same = aplicarEstadoDaIA(completarEstado({}), married, lerEstadoDaIA('{"relacao":"igual"}'));
    expect(same.estado.estagio).toBe(INICIO_DO_CASAL);
    expect(same.estado.estagioConjunto).toBe('casal');
  });

  it('o prompt diz que já são casados desde antes, sem regra de começo de relação', () => {
    const s = montarSistema(ctx(married));
    expect(s).toContain('já são casados desde antes de a história começar');
    expect(s).toContain('Nada de se conhecer');
    expect(s).toContain('o que muda ao longo da história é o momento do casal');
    expect(s).not.toContain('Vocês estão no COMEÇO da história');
    expect(s).toContain('Estágio da relação: Apaixonados');
    expect(montarSistemaCompacto(ctx(married))).toContain('já são casados');
    expect(ancora(ctx(married), false)).not.toContain('Ainda é o começo da história');
    // From scratch it stays as it was.
    expect(montarSistema(ctx(fresh))).toContain('Vocês estão no COMEÇO da história');
    expect(storyIsEarly(fresh, completarEstado({}))).toBe(true);
  });

  it('a malícia de casal já é a de quem vive junto; em crise, contida', () => {
    expect(romanceHeat(married, 'Aria', 'Caio', null, completarEstado({}))).toContain('Desejo assumido');
    expect(romanceHeat(married, 'Aria', 'Caio', null, completarEstado({ estagio: 0, estagioConjunto: 'casal' }))).toContain('Malícia de começo');
  });

  it('a primeira mensagem é um momento da vida dos dois, nunca o dia em que se conheceram', () => {
    const f = { ...fichaVazia(), nome: 'Aria', tipoDeHistoria: 'romance' as const, relacionamento: { ativo: true, visivel: false, rivalidade: false, comeco: 'casados' as const } };
    expect(startOfStory(f)).toContain('já são casados há um tempo');
    expect(startOfStory(f)).toContain('nunca o dia em que se conheceram');
    expect(fichaComoDados(f)).toContain('já são casados quando a história começa');
    const zero = { ...f, relacionamento: { ...f.relacionamento, comeco: undefined } };
    expect(startOfStory(zero)).toContain('está no começo');
  });

  it('o arquivo exportado e importado guarda como os dois começam (e só valores conhecidos)', () => {
    expect(fichaDeObjeto({ nome: 'Aria', relacionamento: { ativo: true, comeco: 'noivos' } }).relacionamento.comeco).toBe('noivos');
    expect(fichaDeObjeto({ nome: 'Aria', relacionamento: { ativo: true, comeco: 'amantes' } }).relacionamento.comeco).toBeUndefined();
  });
});
