// 7.9.0: Stable Diffusion through a ComfyUI the person already runs (port 8188 by default).
// It lives in the main process on purpose: a request from here carries no Origin, so ComfyUI takes it as a
// local program. A ComfyUI may have guards that refuse web pages or some prompts; they stay as they are:
// a 403 from them is shown as a refusal, never worked around.
// The image comes from PreviewImage (ComfyUI's temp folder, nothing kept in output/) and the model is let go
// of the graphics card right after, so it does not sit in VRAM while games run.

import crypto from 'node:crypto';

export const SD_DEFAULT_BASE = 'http://127.0.0.1:8188';

// Animagine XL 4.0's own recipe (28 steps, about 27 s on a desktop graphics card).
export const ANIMAGINE = {
  checkpoint: 'animagine-xl-4.0.safetensors',
  sampler: 'euler_ancestral',
  scheduler: 'normal',
  steps: 28,
  cfg: 5,
  width: 1024,
  height: 1024,
};

const POLL_MS = 600;
const TIMEOUT_MS = 6 * 60 * 1000;

class SdError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

/** Only http(s) addresses, without a path: the person types the ComfyUI address, nothing else. */
export function normalizeBase(raw) {
  const text = String(raw ?? '').trim() || SD_DEFAULT_BASE;
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new SdError('endereco', 'Esse endereço do ComfyUI não é válido.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new SdError('endereco', 'O endereço do ComfyUI precisa começar com http:// ou https://.');
  return `${url.protocol}//${url.host}`;
}

/** The text-to-image graph, in ComfyUI's API format. */
export function buildGraph({ positive, negative, seed, recipe = ANIMAGINE }) {
  return {
    1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: recipe.checkpoint } },
    2: { class_type: 'CLIPTextEncode', inputs: { text: positive, clip: ['1', 1] } },
    3: { class_type: 'CLIPTextEncode', inputs: { text: negative, clip: ['1', 1] } },
    4: { class_type: 'EmptyLatentImage', inputs: { width: recipe.width, height: recipe.height, batch_size: 1 } },
    5: {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0],
        seed,
        steps: recipe.steps,
        cfg: recipe.cfg,
        sampler_name: recipe.sampler,
        scheduler: recipe.scheduler,
        positive: ['2', 0],
        negative: ['3', 0],
        latent_image: ['4', 0],
        denoise: 1,
      },
    },
    6: { class_type: 'VAEDecode', inputs: { samples: ['5', 0], vae: ['1', 2] } },
    7: { class_type: 'PreviewImage', inputs: { images: ['6', 0] } },
  };
}

/** What went wrong, from ComfyUI's answer to POST /prompt. */
export function readRefusal(status, body, checkpoint) {
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? {});
  if (status === 403) {
    let reason = '';
    try {
      reason = JSON.parse(text)?.error?.message ?? '';
    } catch { /* plain text */ }
    return new SdError('recusado', reason ? `O filtro do Stable Diffusion recusou o pedido: ${reason}` : 'O filtro do Stable Diffusion recusou o pedido.');
  }
  // ComfyUI: "Value not in list: ckpt_name: 'x.safetensors' not in [...]" (the list names every model it has).
  if (text.includes(`'${checkpoint}' not in`)) return new SdError('sem-modelo', `O ComfyUI não tem o modelo ${checkpoint} (a pasta models/checkpoints dele).`);
  return new SdError('comfyui', `O ComfyUI recusou o pedido (${status}).`);
}

export function createSd({ fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now } = {}) {
  let busy = false;

  async function call(base, pathname, init = {}, timeoutMs = 20000) {
    try {
      return await fetchImpl(base + pathname, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      throw new SdError('offline', `O ComfyUI não respondeu em ${base}. Abra o ComfyUI e tente de novo.`);
    }
  }

  async function json(base, pathname, init) {
    const r = await call(base, pathname, init);
    if (!r.ok) throw new SdError('comfyui', `O ComfyUI respondeu ${r.status}.`);
    return r.json();
  }

  async function release(base) {
    try {
      await call(base, '/free', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ unload_models: true, free_memory: true }) }, 10000);
    } catch { /* the image is already here; freeing is a courtesy */ }
  }

  /** Is ComfyUI answering at this address, and does it have the checkpoint? */
  async function check(rawBase) {
    const base = normalizeBase(rawBase);
    const info = await json(base, '/object_info/CheckpointLoaderSimple');
    const list = info?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0];
    return { base, temModelo: Array.isArray(list) && list.includes(ANIMAGINE.checkpoint) };
  }

  /** One image. Returns it as a PNG data URL. */
  async function generate({ base: rawBase, positive, negative }) {
    const pos = String(positive ?? '').trim().slice(0, 4000);
    const neg = String(negative ?? '').trim().slice(0, 2000);
    if (!pos) throw new SdError('vazio', 'O prompt do Stable Diffusion veio vazio.');
    if (busy) throw new SdError('ocupado', 'Já tem uma imagem sendo feita. Espere ela terminar.');
    const base = normalizeBase(rawBase);
    busy = true;
    try {
      const seed = crypto.randomInt(0, 2 ** 31);
      const r = await call(base, '/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: buildGraph({ positive: pos, negative: neg, seed }), client_id: crypto.randomUUID() }),
      });
      if (!r.ok) throw readRefusal(r.status, await r.text(), ANIMAGINE.checkpoint);
      const { prompt_id: id } = await r.json();
      const start = now();
      let entry = null;
      while (!entry) {
        if (now() - start > TIMEOUT_MS) throw new SdError('tempo', 'O Stable Diffusion passou de 6 minutos e eu desisti. A placa de vídeo pode estar ocupada (um jogo aberto, por exemplo).');
        await sleep(POLL_MS);
        const h = (await json(base, `/history/${encodeURIComponent(id)}`))?.[id];
        if (h?.status?.status_str === 'error') throw new SdError('comfyui', 'O ComfyUI deu erro ao gerar a imagem.');
        if (h?.status?.completed) entry = h;
      }
      const img = Object.values(entry.outputs ?? {}).flatMap((o) => o.images ?? [])[0];
      if (!img) throw new SdError('comfyui', 'O ComfyUI terminou sem devolver imagem.');
      const q = new URLSearchParams({ filename: img.filename, subfolder: img.subfolder ?? '', type: img.type ?? 'temp' });
      const v = await call(base, `/view?${q}`, {}, 60000);
      if (!v.ok) throw new SdError('comfyui', `O ComfyUI não entregou a imagem (${v.status}).`);
      const bytes = Buffer.from(await v.arrayBuffer());
      return { imagem: `data:image/png;base64,${bytes.toString('base64')}`, semente: seed };
    } finally {
      busy = false;
      await release(base);
    }
  }

  return { check, generate };
}

export { SdError };
