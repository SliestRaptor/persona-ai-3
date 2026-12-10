import { beforeEach, describe, expect, it, vi } from 'vitest';

// A small localStorage for the Node test environment.
const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  },
});

/** The settings module as it loads with this saved config. */
async function load(saved?: object) {
  store.clear();
  if (saved) store.set('pai3_config', JSON.stringify(saved));
  vi.resetModules();
  return import('./config.svelte');
}

beforeEach(() => store.clear());

describe('o interruptor API ou franco (7.7.0)', () => {
  it('no modo API responde o modelo da chave; no local, o franco escolhido', async () => {
    const c = await load({ localBaixados: ['celular'], localTier: 'celular' });
    expect(c.opcoesDeIA().modelo).toBe('claude-haiku-5-5');
    expect(c.iaPronta()).toBe(false);
    c.config.iaModo = 'local';
    expect(c.opcoesDeIA().modelo).toBe('local:celular');
    expect(c.iaPronta()).toBe(true);
    // Back to the key: the Claude model chosen before is still there.
    c.config.iaModo = 'api';
    c.config.anthropic = 'sk-ant-x';
    expect(c.opcoesDeIA().modelo).toBe('claude-haiku-5-5');
    expect(c.iaPronta()).toBe(true);
  });

  it('a troca na recusa manda para o franco baixado', async () => {
    const c = await load({ anthropic: 'sk-ant-x', localBaixados: ['pc', 'celular'], localTroca: true });
    expect(c.opcoesDeIA().localTroca).toBe('local:pc');
    c.config.localModeloTroca = 'celular';
    expect(c.opcoesDeIA().localTroca).toBe('local:celular');
    c.config.localBaixados = [];
    expect(c.opcoesDeIA().localTroca).toBeNull();
  });

  it('quem usava um dos modelos antigos cai no modo do aparelho, sem modelo escolhido', async () => {
    const c = await load({
      modelo: 'local:Qwen3-8B-q4f16_1-MLC',
      reserva: 'local:Llama-3.2-1B-Instruct-q4f16_1-MLC',
      localBaixados: ['Qwen3-8B-q4f16_1-MLC'],
      localModeloTroca: 'Qwen3-8B-q4f16_1-MLC',
    });
    expect(c.config.iaModo).toBe('local');
    expect(c.config.modelo).toBe('claude-haiku-5-5');
    expect(c.config.reserva).toBe('');
    expect(c.config.localBaixados).toEqual([]);
    expect(c.config.localModeloTroca).toBe('');
    expect(c.iaPronta()).toBe(false);
  });
});
