// The Web Worker where the device listens (7.3.0): Whisper large-v3-turbo through transformers.js, on the
// graphics card when it can. It downloads the model once (transformers.js keeps it in the Cache API,
// "transformers-cache"), and answers each "transcribe" with the text. Research: docs/pesquisa-stt.md.
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';

export const WHISPER_MODEL = 'onnx-community/whisper-large-v3-turbo';
/** Pinned revision: the weights never change under the app. */
export const WHISPER_REVISION = '360ebcde2559d60bb474678be3c1de9ef347d01a';

export type ListenRequest = { type: 'load' } | { type: 'transcribe'; id: number; pcm: Float32Array };

export type ListenReply =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready'; device: 'webgpu' | 'wasm' }
  | { type: 'text'; id: number; text: string }
  | { type: 'error'; id?: number; message: string };

// The app's own server answers any path with the page, so a "local model" lookup would read HTML.
env.allowLocalModels = false;

const post = (m: ListenReply) => (self as unknown as Worker).postMessage(m);

let loading: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

async function gpuWithF16(): Promise<{ gpu: boolean; f16: boolean }> {
  const nav = navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } };
  if (!nav.gpu) return { gpu: false, f16: false };
  try {
    const adapter = await nav.gpu.requestAdapter();
    return { gpu: !!adapter, f16: !!adapter?.features.has('shader-f16') };
  } catch {
    return { gpu: false, f16: false };
  }
}

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  if (loading) return loading;
  loading = (async () => {
    const { gpu, f16 } = await gpuWithF16();
    const device = gpu ? 'webgpu' : 'wasm';
    // Half precision on a card that has it (about 565 MB); plain 4-bit otherwise.
    const kind = gpu && f16 ? 'q4f16' : 'q4';
    const files = new Map<string, { loaded: number; total: number }>();
    const asr = (await pipeline('automatic-speech-recognition', WHISPER_MODEL, {
      device,
      dtype: { encoder_model: kind, decoder_model_merged: kind },
      revision: WHISPER_REVISION,
      progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status !== 'progress' || !p.file) return;
        files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
        let loaded = 0;
        let total = 0;
        for (const f of files.values()) {
          loaded += f.loaded;
          total += f.total;
        }
        post({ type: 'progress', loaded, total });
      },
    })) as AutomaticSpeechRecognitionPipeline;
    post({ type: 'ready', device });
    return asr;
  })();
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

self.onmessage = async (e: MessageEvent<ListenRequest>) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      await load();
      return;
    }
    const asr = await load();
    const out = (await asr(m.pcm, { language: 'portuguese', task: 'transcribe' })) as { text?: string } | { text?: string }[];
    const text = (Array.isArray(out) ? out[0]?.text : out.text) ?? '';
    post({ type: 'text', id: m.id, text: text.trim() });
  } catch (err) {
    post({ type: 'error', id: m.type === 'transcribe' ? m.id : undefined, message: err instanceof Error ? err.message : String(err) });
  }
};
