// The Web Worker where the local voice runs (6.6.0), so the screen never freezes while it speaks.
// It downloads Supertonic 3 into the Cache API once (with progress), loads it on the first request
// and answers each "speak" with raw audio (Float32Array, transferred, no copy).
import { SUPERTONIC_BASE, SUPERTONIC_FILES, SUPERTONIC_TOTAL_BYTES, VOICE_CACHE } from './catalog';
import { createSupertonic, voiceStyle, type Supertonic, type SupertonicConfig, type VoiceStyle, type VoiceStyleFile } from './supertonic';

export type VoiceRequest =
  | { type: 'status' }
  | { type: 'download' }
  | { type: 'delete' }
  | { type: 'speak'; id: number; text: string; voice: string; speed: number };

export type VoiceReply =
  | { type: 'status'; downloaded: boolean }
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'downloaded' }
  | { type: 'deleted' }
  | { type: 'loading'; stage: string }
  | { type: 'ready'; device: 'webgpu' | 'wasm' }
  | { type: 'audio'; id: number; pcm: Float32Array; sampleRate: number }
  | { type: 'error'; id?: number; message: string };

const post = (m: VoiceReply, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);
const url = (path: string) => `${SUPERTONIC_BASE}/${path}`;

async function downloaded(): Promise<boolean> {
  const cache = await caches.open(VOICE_CACHE);
  for (const f of SUPERTONIC_FILES) if (!(await cache.match(url(f.path)))) return false;
  return true;
}

async function download(): Promise<void> {
  const cache = await caches.open(VOICE_CACHE);
  let loaded = 0;
  for (const f of SUPERTONIC_FILES) {
    if (await cache.match(url(f.path))) {
      loaded += f.bytes;
      post({ type: 'progress', loaded, total: SUPERTONIC_TOTAL_BYTES });
      continue;
    }
    const res = await fetch(url(f.path));
    if (!res.ok || !res.body) throw new Error(`O download parou (${res.status}) em ${f.path}.`);
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let last = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      loaded += value.length;
      if (loaded - last > 2_000_000) {
        last = loaded;
        post({ type: 'progress', loaded, total: SUPERTONIC_TOTAL_BYTES });
      }
    }
    await cache.put(url(f.path), new Response(new Blob(parts as BlobPart[]), { headers: { 'content-type': 'application/octet-stream' } }));
  }
  post({ type: 'progress', loaded: SUPERTONIC_TOTAL_BYTES, total: SUPERTONIC_TOTAL_BYTES });
}

let tts: Supertonic | null = null;
let loading: Promise<Supertonic> | null = null;
const styles = new Map<string, VoiceStyle>();

async function read(path: string): Promise<Response> {
  const cache = await caches.open(VOICE_CACHE);
  const hit = await cache.match(url(path));
  if (!hit) throw new Error('A voz ainda não foi baixada neste aparelho.');
  return hit;
}

async function engine(): Promise<Supertonic> {
  if (tts) return tts;
  if (!loading) {
    loading = (async () => {
      post({ type: 'loading', stage: 'lendo os arquivos' });
      const bytes = async (p: string) => new Uint8Array(await (await read(p)).arrayBuffer());
      const files = {
        cfg: (await (await read('onnx/tts.json')).json()) as SupertonicConfig,
        indexer: (await (await read('onnx/unicode_indexer.json')).json()) as number[],
        dp: await bytes('onnx/duration_predictor.onnx'),
        textEncoder: await bytes('onnx/text_encoder.onnx'),
        vectorEstimator: await bytes('onnx/vector_estimator.onnx'),
        vocoder: await bytes('onnx/vocoder.onnx'),
      };
      post({ type: 'loading', stage: 'procurando a placa de vídeo' });
      const gpu = 'gpu' in navigator && !!(await (navigator as Navigator & { gpu: { requestAdapter(): Promise<unknown> } }).gpu.requestAdapter().catch(() => null));
      const made = await createSupertonic(files, gpu, (stage) => post({ type: 'loading', stage }));
      tts = made.tts;
      post({ type: 'ready', device: made.device });
      return made.tts;
    })();
    loading.catch(() => (loading = null));
  }
  return loading;
}

async function style(voice: string): Promise<VoiceStyle> {
  let s = styles.get(voice);
  if (!s) {
    s = voiceStyle((await (await read(`voice_styles/${voice}.json`)).json()) as VoiceStyleFile);
    styles.set(voice, s);
  }
  return s;
}

// One request at a time: the model is big, and two at once would only slow both down.
let queue: Promise<unknown> = Promise.resolve();

self.onmessage = (e: MessageEvent<VoiceRequest>) => {
  const m = e.data;
  queue = queue.then(async () => {
    try {
      if (m.type === 'status') post({ type: 'status', downloaded: await downloaded() });
      else if (m.type === 'download') {
        await download();
        post({ type: 'downloaded' });
      } else if (m.type === 'delete') {
        tts = null;
        loading = null;
        styles.clear();
        await caches.delete(VOICE_CACHE);
        post({ type: 'deleted' });
      } else if (m.type === 'speak') {
        const t = await engine();
        const pcm = await t.speak(m.text, await style(m.voice), 5, m.speed);
        post({ type: 'audio', id: m.id, pcm, sampleRate: t.sampleRate }, [pcm.buffer]);
      }
    } catch (err) {
      post({ type: 'error', id: m.type === 'speak' ? m.id : undefined, message: err instanceof Error ? err.message : String(err) });
    }
  });
};
