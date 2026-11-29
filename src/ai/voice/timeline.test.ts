import { afterEach, describe, expect, it } from 'vitest';
import { completarEstado, completarPersona, completarPersonagem } from '../../dados/tipos';
import { stripAudioTags } from '../formato';
import { ancora, montarSistema, type ContextoDoChat } from '../prompt';
import { ELEVENLABS_SFX_MODEL, elevenSoundEffect, SFX_SECONDS } from './elevenlabs';
import { pauseFor, speechOf, voiceTimeline } from './timeline';

const reply = 'Oi, você veio. Achei que não vinha.\n*abro a mochila e procuro o caderno [sfx: backpack zipper opening]*\n[whispers] Olha o que eu achei.';

describe('fala em partes, com pausa nas ações (7.1.0)', () => {
  it('a ação entre duas falas vira uma pausa, e cada fala sai separada', () => {
    const steps = voiceTimeline('Bla bla bla. *cruzo os braços e olho pra janela* Bla bla bla.', { keepTags: false, sfx: false });
    expect(steps).toEqual([
      { kind: 'speech', text: 'Bla bla bla.' },
      { kind: 'pause', seconds: pauseFor('acao', 'cruzo os braços e olho pra janela') },
      { kind: 'speech', text: 'Bla bla bla.' },
    ]);
  });

  it('a pausa tem o tamanho da ação: gesto curto é breve, gesto longo um pouco mais', () => {
    expect(pauseFor('acao', 'rio')).toBe(0.5);
    expect(pauseFor('acao', 'levanto, vou até a janela e fico olhando a chuva cair lá fora')).toBeGreaterThan(pauseFor('acao', 'rio'));
    expect(pauseFor('acao', 'x '.repeat(100))).toBe(1.2);
    expect(pauseFor('pensamento', 'será?')).toBeLessThan(pauseFor('acao', 'será?') + 0.01);
  });

  it('ação no começo ou no fim não vira silêncio à toa', () => {
    const steps = voiceTimeline('*sorrio* Oi. *aceno*', { keepTags: false, sfx: false });
    expect(steps).toEqual([{ kind: 'speech', text: 'Oi.' }]);
  });

  it('com a ElevenLabs, o som marcado na ação toca na pausa, e a fala guarda as marcações de voz', () => {
    const steps = voiceTimeline(reply, { keepTags: true, sfx: true });
    expect(steps.map((s) => s.kind)).toEqual(['speech', 'pause', 'sfx', 'pause', 'speech']);
    expect(steps[2]).toEqual({ kind: 'sfx', prompt: 'backpack zipper opening' });
    expect(steps[4]).toEqual({ kind: 'speech', text: '[whispers] Olha o que eu achei.' });
  });

  it('sem os efeitos, a marcação do som some e fica só a pausa; as outras vozes nem veem as marcações', () => {
    const steps = voiceTimeline(reply, { keepTags: false, sfx: false });
    expect(steps.map((s) => s.kind)).toEqual(['speech', 'pause', 'speech']);
    expect(speechOf(steps)).toBe('Oi, você veio. Achei que não vinha. Olha o que eu achei.');
  });

  it('mensagem de celular e {recado} não são lidos', () => {
    const steps = voiceTimeline('Tá. {cena calma}\n[CELULAR]chego em 5[/CELULAR]', { keepTags: false, sfx: true });
    expect(speechOf(steps)).toBe('Tá.');
  });

  it('a tela esconde a marcação do som', () => {
    expect(stripAudioTags('*abro a mochila [sfx: backpack zipper opening]* Achei.')).toBe('*abro a mochila* Achei.');
  });
});

describe('efeito sonoro da ElevenLabs (7.1.0)', () => {
  const realCaches = (globalThis as { caches?: CacheStorage }).caches;
  afterEach(() => {
    (globalThis as { caches?: CacheStorage }).caches = realCaches;
  });

  function fakeCaches() {
    const store = new Map<string, Response>();
    const cache = {
      match: async (k: string) => store.get(k)?.clone(),
      put: async (k: string, r: Response) => void store.set(k, r),
    };
    (globalThis as { caches?: unknown }).caches = { open: async () => cache };
    return store;
  }

  it('pede o som curto, no modelo novo, e guarda para não pagar de novo', async () => {
    const store = fakeCaches();
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    }) as unknown as typeof fetch;

    const first = await elevenSoundEffect('Backpack zipper opening', 'sk_x', fetchImpl);
    expect(first.byteLength).toBe(3);
    expect(calls[0]!.url).toBe('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128');
    expect(calls[0]!.body).toMatchObject({ text: 'Backpack zipper opening', model_id: ELEVENLABS_SFX_MODEL, duration_seconds: SFX_SECONDS });
    expect(store.size).toBe(1);

    // Same sound again (another case): from the cache, no new request.
    const again = await elevenSoundEffect('backpack zipper opening', 'sk_x', fetchImpl);
    expect(again.byteLength).toBe(3);
    expect(calls).toHaveLength(1);
  });

  it('erro da ElevenLabs vira aviso em português e nada é guardado', async () => {
    const store = fakeCaches();
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ detail: { status: 'quota_exceeded', message: 'quota' } }), { status: 401 })) as unknown as typeof fetch;
    await expect(elevenSoundEffect('door creak', 'sk_x', fetchImpl)).rejects.toThrow('sem créditos');
    expect(store.size).toBe(0);
  });

  it('o prompt só pede a marcação de som quando os efeitos estão ligados', () => {
    const p = completarPersonagem({ nome: 'Lyra', idade: 22, avatar: null, origem: 'teste', criadoEm: 0 });
    const ctx = (soundEffects: boolean): ContextoDoChat => ({
      personagem: p,
      persona: completarPersona({ nome: 'Caio' }),
      memorias: [],
      tamanho: 'normal',
      sugestoes: false,
      agora: new Date(2026, 10, 29, 21, 0),
      estado: completarEstado({}),
      audioTags: true,
      soundEffects,
    });
    expect(montarSistema(ctx(true))).toContain('[sfx: backpack zipper opening]');
    expect(ancora(ctx(true), false)).toContain('[sfx:');
    expect(montarSistema(ctx(false))).not.toContain('[sfx:');
    expect(ancora(ctx(false), false)).not.toContain('[sfx:');
  });
});
