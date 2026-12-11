import { describe, expect, it } from 'vitest';
import { acharModelo, ladoDe, nomeDoLado } from '../modelos';
import { reservaEfetiva } from '../cliente';
import { localMaxTokens, localMessages, squeeze } from './engine';
import { cleanBase, FRANCO_RELEASE_BASE, FRANCO_RELEASE_ROOT, ggufBase, setWeightsBase, weightsBase, findLocalModel, ggufUrl, localIdOf, LOCAL_MODELS, modelsFor, OLD_WEBLLM_IDS, recommendTier, webllmBlocker, webllmModelUrl, type Hardware } from './models';

const hw = (over: Partial<Hardware>): Hardware => ({ webgpu: true, f16: true, maxBufferMb: 2048, mobile: false, memoryGb: 8, vendor: '', architecture: '', ...over });

describe('IA no aparelho: o franco (7.7.0)', () => {
  it('só dois modelos, e no navegador só o franco celular', () => {
    expect(LOCAL_MODELS.map((m) => m.tier)).toEqual(['pc', 'celular']);
    expect(modelsFor('llama').map((m) => m.tier)).toEqual(['pc', 'celular']);
    expect(modelsFor('webllm').map((m) => m.tier)).toEqual(['celular']);
    // The four stock models from before are not offered anymore, only listed to be deleted.
    expect(OLD_WEBLLM_IDS).toContain('Qwen3-8B-q4f16_1-MLC');
    expect(findLocalModel('local:Qwen3-8B-q4f16_1-MLC')).toBeUndefined();
    expect(findLocalModel(localIdOf('pc'))?.name).toBe('franco PC');
  });

  it('a faixa recomendada sai do aparelho', () => {
    // App de janela (llama.cpp): placa dedicada leva o PC; o resto, o celular.
    expect(recommendTier(hw({ vendor: 'nvidia' }), 'llama')).toBe('pc');
    expect(recommendTier(hw({ vendor: 'intel', architecture: 'xe-2hpg' }), 'llama')).toBe('pc');
    expect(recommendTier(hw({ vendor: 'intel', architecture: 'gen-12lp' }), 'llama')).toBe('celular');
    expect(recommendTier(hw({ webgpu: false }), 'llama')).toBe('celular');
    // Navegador e celular (WebLLM): o franco celular, quando o aparelho aguenta.
    expect(recommendTier(hw({ vendor: 'nvidia' }), 'webllm')).toBe('celular');
    expect(recommendTier(hw({ mobile: true, vendor: 'apple' }), 'webllm')).toBe('celular');
    expect(recommendTier(hw({ webgpu: false }), 'webllm')).toBeNull();
    expect(recommendTier(hw({ f16: false }), 'webllm')).toBeNull();
    expect(webllmBlocker(hw({ mobile: true, memoryGb: 2 }))).toMatch(/pouca memória/);
  });

  it('o endereço dos pesos é configurável e vira os endereços dos arquivos', () => {
    expect(cleanBase('')).toBe('');
    expect(cleanBase('nada')).toBe('');
    expect(cleanBase(' http://127.0.0.1:8793/ ')).toBe('http://127.0.0.1:8793');
    const cel = findLocalModel('celular')!;
    expect(webllmModelUrl('http://127.0.0.1:8793/', cel)).toBe('http://127.0.0.1:8793/franco-celular-q4f16_1-MLC');
    expect(ggufUrl('https://huggingface.co/x/franco/resolve/main', findLocalModel('pc')!)).toBe('https://huggingface.co/x/franco/resolve/main/franco-pc-Q5_K_M.gguf');
    for (const m of LOCAL_MODELS) expect(m.gguf.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('o modelo do aparelho é uma "casa" própria, sem chave e sem preço', () => {
    expect(ladoDe('local:celular')).toBe('local');
    expect(nomeDoLado('local')).toBe('IA do aparelho');
    expect(acharModelo('local:pc')?.entrada).toBe(0);
    // With an OpenAI key, a cloud model can still be the reserve of a local one.
    expect(reservaEfetiva('local:pc', '', { openai: 'sk-x' })).toBe('gpt-6-luna');
    expect(reservaEfetiva('local:pc', '', {})).toBeNull();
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

describe('de onde vêm os pesos (7.9.1)', () => {
  it('sem endereço, o app de janela usa a release pública e o navegador fica sem', () => {
    setWeightsBase(() => '');
    expect(weightsBase('llama')).toBe(FRANCO_RELEASE_BASE);
    expect(weightsBase('webllm')).toBe('');
  });
  it('o endereço da pessoa vale para os dois', () => {
    setWeightsBase(() => ' http://127.0.0.1:8793/ ');
    expect(weightsBase('llama')).toBe('http://127.0.0.1:8793');
    expect(weightsBase('webllm')).toBe('http://127.0.0.1:8793');
    setWeightsBase(() => '');
  });
  it('cada modelo vem da release dele (7.9.3): PC na v1.1.0, celular na v1.0.0', () => {
    setWeightsBase(() => '');
    expect(ggufBase('pc')).toBe(`${FRANCO_RELEASE_ROOT}/v1.1.0`);
    expect(ggufBase('celular')).toBe(`${FRANCO_RELEASE_ROOT}/v1.0.0`);
    setWeightsBase(() => 'http://127.0.0.1:8793/');
    expect(ggufBase('pc')).toBe('http://127.0.0.1:8793');
    setWeightsBase(() => '');
  });
});
