import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { claudeOk, fetchFalso } from '../testes/ajudantes';
import { CATALOGO } from '../personagens/catalogo';
import { montarPedidoDoPacote, packageProgress, summaryWords, SUMMARY_MAX_WORDS, SUMMARY_MIN_WORDS, type PackageProgress } from './criacao';
import { fichaDoPersonagem, fichaVazia } from './ficha';
import { salvarFicha } from './salvar';
import { completarPersonagem } from '../dados/tipos';

const ia = { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'k', openai: '' } };

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('resumo maior e do tamanho da ficha (4.8.0)', () => {
  it('uma ficha do catálogo pede uns 2 a 3 vezes o resumo antigo (220 palavras)', () => {
    for (const e of CATALOGO) {
      const n = summaryWords(fichaDoPersonagem(completarPersonagem({ ...e.ficha, id: 1, origem: 'catalogo', criadoEm: 1 })));
      expect(n, e.chave).toBeGreaterThanOrEqual(440);
      expect(n, e.chave).toBeLessThanOrEqual(660);
    }
  });

  it('acompanha a ficha: pequena pede pouco, enorme para no teto', () => {
    const small = { ...fichaVazia(), nome: 'Lia', descricao: 'Barista.' };
    expect(summaryWords(small)).toBe(SUMMARY_MIN_WORDS);
    const huge = { ...fichaVazia(), nome: 'Lia', lore: 'palavra '.repeat(5000) };
    expect(summaryWords(huge)).toBe(SUMMARY_MAX_WORDS);
    const mid = { ...fichaVazia(), nome: 'Lia', descricao: 'palavra '.repeat(800) };
    expect(summaryWords(mid)).toBe(600);
  });

  it('o pedido diz o tamanho e que a outra IA lê só o resumo', () => {
    const f = { ...fichaVazia(), nome: 'Lia', descricao: 'palavra '.repeat(800) };
    const [, user] = montarPedidoDoPacote(f, { cartao: true, lore: false, rituais: false, arco: false });
    expect(user!.content).toContain('cerca de 600 palavras (entre 480 e 600)');
    expect(user!.content).toContain('vai ler SÓ este resumo');
    expect(user!.content).toContain('não invente nada');
  });
});

describe('progresso do resumo (4.8.0)', () => {
  const asked = { cartao: true, lore: false, rituais: true, arco: false };

  it('cresce enquanto o resumo chega e mostra as últimas palavras', () => {
    const a = packageProgress('{"cartao": "{char} é barista', asked, 400);
    const b = packageProgress(`{"cartao": "{char} é barista. ${'palavra '.repeat(200)}e guarda o último pão de queijo`, asked, 400);
    expect(a.stage).toBe('cartao');
    expect(b.fraction).toBeGreaterThan(a.fraction);
    expect(b.tail.endsWith('guarda o último pão de queijo')).toBe(true);
    expect(b.tail.length).toBeLessThanOrEqual(110);
  });

  it('passa para a parte seguinte e nunca chega a 100% antes do fim', () => {
    const p = packageProgress(`{"cartao": "${'x '.repeat(5000)}", "rituais": ["um`, asked, 400);
    expect(p.stage).toBe('rituais');
    expect(p.fraction).toBeGreaterThan(0.8);
    expect(p.fraction).toBeLessThanOrEqual(0.97);
    expect(packageProgress('', asked, 400).fraction).toBe(0);
  });
});

describe('a caixa "Criar o resumo" (4.8.0)', () => {
  const PACOTE = JSON.stringify({ cartao: 'Lia é barista.', rituais: [] });
  const ficha = () => ({ ...fichaVazia(), nome: 'Lia', descricao: 'Barista.', tipoDeHistoria: 'ficcao' as const });

  it('desmarcada: cria sem resumo e nem chama a IA', async () => {
    const { impl, chamadas } = fetchFalso({ claude: () => new Response(claudeOk(PACOTE), { status: 200 }) });
    const r = await salvarFicha({ ficha: ficha(), id: null, original: null, ia, fetchImpl: impl, resumo: false });
    expect(r.personagem.cartao).toBe('');
    expect(chamadas).toHaveLength(0);
    expect(r.faltou).toEqual([]);
  });

  it('marcada na edição: refaz o resumo mesmo sem mudança na ficha, mostrando o progresso', async () => {
    const { impl } = fetchFalso({ claude: () => new Response(claudeOk(PACOTE), { status: 200 }) });
    const first = await salvarFicha({ ficha: { ...ficha(), cartao: 'Resumo velho.' }, id: null, original: null, ia, fetchImpl: impl });
    const saved = fichaDoPersonagem(first.personagem);
    const seen: PackageProgress[] = [];
    const again = await salvarFicha({ ficha: saved, id: first.personagem.id!, original: saved, ia, fetchImpl: impl, resumo: true, onProgress: (p) => seen.push(p) });
    expect(again.personagem.cartao).toBe('Lia é barista.');
    expect(seen.length).toBeGreaterThan(0);
  });
});
