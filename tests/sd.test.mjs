// electron/sd.mjs against a fake ComfyUI (no GPU, no network).
import { describe, expect, it } from 'vitest';
import { ANIMAGINE, buildGraph, createSd, normalizeBase, readRefusal } from '../electron/sd.mjs';

function fakeComfy({ promptStatus = 200, promptBody = { prompt_id: 'p1' }, historyAfter = 1, fail = false } = {}) {
  const calls = [];
  let polls = 0;
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body });
    if (fail) throw new TypeError('fetch failed');
    const u = new URL(url);
    if (u.pathname === '/prompt') return new Response(JSON.stringify(promptBody), { status: promptStatus });
    if (u.pathname === '/history/p1') {
      polls++;
      const done = polls >= historyAfter;
      return new Response(JSON.stringify(done ? { p1: { status: { completed: true, status_str: 'success' }, outputs: { 7: { images: [{ filename: 'a.png', subfolder: '', type: 'temp' }] } } } } : {}));
    }
    if (u.pathname === '/view') return new Response(new Uint8Array([137, 80, 78, 71]));
    if (u.pathname === '/free') return new Response('{}');
    if (u.pathname === '/object_info/CheckpointLoaderSimple') return new Response(JSON.stringify({ CheckpointLoaderSimple: { input: { required: { ckpt_name: [[ANIMAGINE.checkpoint, 'x.safetensors']] } } } }));
    return new Response('', { status: 404 });
  };
  return { fetchImpl, calls };
}

const sleep = async () => {};

describe('sd.mjs', () => {
  it('endereço: só http(s), sem caminho, com o padrão quando vazio', () => {
    expect(normalizeBase('')).toBe('http://127.0.0.1:8188');
    expect(normalizeBase('http://192.168.1.5:8188/qualquer')).toBe('http://192.168.1.5:8188');
    expect(() => normalizeBase('file:///c:/x')).toThrow();
    expect(() => normalizeBase('não é url')).toThrow();
  });

  it('o grafo usa o Animagine com a receita dele e a imagem só de prévia', () => {
    const g = buildGraph({ positive: 'p', negative: 'n', seed: 7 });
    expect(g[1].inputs.ckpt_name).toBe('animagine-xl-4.0.safetensors');
    expect(g[5].inputs).toMatchObject({ steps: 28, cfg: 5, sampler_name: 'euler_ancestral', seed: 7 });
    expect(g[7].class_type).toBe('PreviewImage');
  });

  it('gera, busca a imagem e solta a placa de vídeo no fim', async () => {
    const c = fakeComfy({ historyAfter: 2 });
    const sd = createSd({ fetchImpl: c.fetchImpl, sleep });
    const r = await sd.generate({ base: '', positive: '1girl, safe', negative: 'nsfw' });
    expect(r.imagem).toBe('data:image/png;base64,iVBORw==');
    const body = JSON.parse(c.calls.find((x) => x.url.endsWith('/prompt')).body);
    expect(body.prompt[2].inputs.text).toBe('1girl, safe');
    expect(c.calls.at(-1).url).toBe('http://127.0.0.1:8188/free');
  });

  it('403 do filtro vira recusa, com o motivo', async () => {
    const c = fakeComfy({ promptStatus: 403, promptBody: { error: { type: 'vigia', message: 'termo bloqueado' } } });
    const sd = createSd({ fetchImpl: c.fetchImpl, sleep });
    await expect(sd.generate({ base: '', positive: 'x', negative: '' })).rejects.toMatchObject({ kind: 'recusado', message: expect.stringContaining('termo bloqueado') });
  });

  it('modelo que falta e ComfyUI fechado dão mensagens próprias', async () => {
    expect(readRefusal(400, { node_errors: { 1: { errors: [{ details: `ckpt_name: '${ANIMAGINE.checkpoint}' not in ['outro.safetensors']` }] } } }, ANIMAGINE.checkpoint).kind).toBe('sem-modelo');
    expect(readRefusal(400, `Value not in list: ckpt_name: 'x.safetensors' not in ['${ANIMAGINE.checkpoint}']`, ANIMAGINE.checkpoint).kind).toBe('comfyui');
    const sd = createSd({ fetchImpl: fakeComfy({ fail: true }).fetchImpl, sleep });
    await expect(sd.generate({ base: '', positive: 'x', negative: '' })).rejects.toMatchObject({ kind: 'offline' });
  });

  it('checar diz se o modelo está lá', async () => {
    const sd = createSd({ fetchImpl: fakeComfy().fetchImpl, sleep });
    expect(await sd.check('')).toEqual({ base: 'http://127.0.0.1:8188', temModelo: true });
  });
});
