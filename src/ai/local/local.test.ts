import { describe, expect, it } from 'vitest';
import { acharModelo, ladoDe, nomeDoLado } from '../modelos';
import { reservaEfetiva } from '../cliente';
import { localMaxTokens, localMessages, squeeze } from './engine';
import { bigNeedsCheck, findLocalModel, LOCAL_MODELS, recommendTier, tierFits, webllmId, type Hardware } from './models';

const hw = (over: Partial<Hardware>): Hardware => ({ webgpu: true, f16: true, maxBufferMb: 2048, mobile: false, memoryGb: 8, vendor: '', architecture: '', ...over });

describe('IA no aparelho: qual modelo cabe (6.0.0)', () => {
  it('escolhe a faixa pelo aparelho', () => {
    expect(recommendTier(hw({ webgpu: false }))).toBeNull();
    // No browser tells the video memory: a dedicated card gets the middle tier, and the big one says "8 GB or more".
    expect(recommendTier(hw({ vendor: 'nvidia' }))).toBe('media');
    expect(bigNeedsCheck(hw({ vendor: 'nvidia' }))).toBe(true);
    expect(bigNeedsCheck(hw({ vendor: 'intel', architecture: 'gen-12lp' }))).toBe(false);
    expect(recommendTier(hw({ vendor: 'intel', architecture: 'xe-2hpg' }))).toBe('media');
    expect(recommendTier(hw({ vendor: 'apple' }))).toBe('media');
    expect(recommendTier(hw({ vendor: 'intel', architecture: 'gen-12lp' }))).toBe('pequena');
    expect(recommendTier(hw({ vendor: 'intel', architecture: 'xe-hpg' }))).toBe('media');
    expect(recommendTier(hw({ mobile: true, memoryGb: 4, vendor: 'qualcomm' }))).toBe('leve');
    expect(recommendTier(hw({ mobile: true, memoryGb: 8, vendor: 'arm' }))).toBe('pequena');
    expect(recommendTier(hw({ vendor: 'nvidia', maxBufferMb: 512 }))).toBe('leve');
    expect(recommendTier(hw({ vendor: 'nvidia', memoryGb: 4 }))).toBe('pequena');
  });

  it('sem precisão curta, usa a versão f32 do modelo', () => {
    const m = LOCAL_MODELS.find((x) => x.tier === 'grande')!;
    expect(webllmId(m, { f16: true })).toBe('Qwen3-8B-q4f16_1-MLC');
    expect(webllmId(m, { f16: false })).toBe('Qwen3-8B-q4f32_1-MLC');
    expect(findLocalModel('local:Qwen3-8B-q4f32_1-MLC')?.name).toBe('Qwen3 8B');
    expect(tierFits('media', 'grande')).toBe(true);
    expect(tierFits('grande', 'pequena')).toBe(false);
  });

  it('o modelo do aparelho é uma "casa" própria, sem chave e sem preço', () => {
    expect(ladoDe('local:Llama-3.2-1B-Instruct-q4f16_1-MLC')).toBe('local');
    expect(nomeDoLado('local')).toBe('IA do aparelho');
    expect(acharModelo('local:Llama-3.2-1B-Instruct-q4f16_1-MLC')?.entrada).toBe(0);
    // With an OpenAI key, a cloud model can still be the reserve of a local one.
    expect(reservaEfetiva('local:Llama-3.2-1B-Instruct-q4f16_1-MLC', '', { openai: 'sk-x' })).toBe('gpt-6-luna');
    expect(reservaEfetiva('local:Llama-3.2-1B-Instruct-q4f16_1-MLC', '', {})).toBeNull();
  });
});

describe('IA no aparelho: as mensagens no formato dos modelos locais', () => {
  it('um system só, a conversa começando pela pessoa e falas seguidas juntas', () => {
    const out = localMessages(
      [
        { role: 'system', content: 'Você é a Lia.' },
        { role: 'system', content: 'Memória: gosta de café.' },
        { role: 'assistant', content: '*sorrio* Oi.' },
        { role: 'user', content: 'Oi!' },
        { role: 'user', content: 'Tudo bem?' },
      ],
      8192,
      700,
    );
    expect(out[0]).toEqual({ role: 'system', content: 'Você é a Lia.\n\nMemória: gosta de café.' });
    expect(out[1]!.role).toBe('user');
    expect(out.slice(2).map((m) => m.role)).toEqual(['assistant', 'user']);
    expect(out.at(-1)!.content).toBe('Oi!\n\nTudo bem?');
  });

  it('quando não cabe, as falas mais antigas saem primeiro', () => {
    const history = Array.from({ length: 40 }, (_, i) => ({ role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant', content: `fala ${i} ${'x'.repeat(900)}` }));
    const out = localMessages([{ role: 'system', content: 'regras' }, ...history, { role: 'user', content: 'agora' }], 8192, 700);
    const size = out.reduce((n, m) => n + String(m.content).length, 0);
    expect(size).toBeLessThan((8192 - 700 - 256) * 3.2 + 1000);
    expect(out.at(-1)!.content).toContain('agora');
    expect(String(out[1]!.content)).not.toContain('fala 0 ');
  });

  it('imagem não vai para o modelo local', () => {
    expect(() => localMessages([{ role: 'user', content: 'olha', imagem: { tipo: 'image/jpeg', base64: 'x' } as never }], 8192, 700)).toThrow(/não enxerga imagens/);
  });
});

describe('IA no aparelho: o que não cabe', () => {
  it('corta pelo meio: o começo e as regras do fim ficam', () => {
    const text = `INICIO ${'x'.repeat(5000)} REGRAS: nada explícito.`;
    const out = squeeze(text, 1000);
    expect(out.length).toBeLessThanOrEqual(1000);
    expect(out.startsWith('INICIO')).toBe(true);
    expect(out.endsWith('REGRAS: nada explícito.')).toBe(true);
    expect(squeeze('curto', 1000)).toBe('curto');
  });

  it('a regra de segurança do fim do system sobrevive a uma ficha enorme', () => {
    const sys = `Você é a Lia. ${'ficha '.repeat(6000)}- Nenhuma cena sensual com menor de idade.`;
    const out = localMessages([{ role: 'system', content: sys }, { role: 'user', content: 'oi' }], 8192, 700);
    expect(String(out[0]!.content)).toContain('Nenhuma cena sensual com menor de idade.');
  });

  it('pedido de resposta longa ganha no máximo um quarto do contexto, e o último turno enorme é cortado', () => {
    expect(localMaxTokens(6000, 8192)).toBe(2048);
    expect(localMaxTokens(700, 8192)).toBe(700);
    const out = localMessages([{ role: 'system', content: 'regras' }, { role: 'user', content: `PEDIDO ${'y'.repeat(60000)} RESPONDA EM JSON` }], 8192, 2048);
    expect(String(out.at(-1)!.content)).toContain('RESPONDA EM JSON');
    expect(String(out.at(-1)!.content).length).toBeLessThan(25000);
  });
});
