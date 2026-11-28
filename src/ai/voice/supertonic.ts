// Supertonic 3 inference (6.6.0): text in, 44.1 kHz mono audio out, all on the device.
// Ported from the official browser example (github.com/supertone-inc/supertonic, web/helper.js,
// MIT License, Copyright (c) 2025 Supertone Inc.), with the same text cleanup, chunking and
// denoising loop, but on flat typed arrays and for one voice at a time.
// The model weights are under the OpenRAIL-M license (see docs/pesquisa-tts.md).
import * as ort from 'onnxruntime-web/webgpu';

// The app is not cross-origin isolated (no SharedArrayBuffer), so the WASM backend runs on one
// thread, inside this worker; asking for more threads or a proxy worker only gets in the way.
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
// Its warnings ("some nodes were not assigned to the preferred execution providers") are normal and noisy.
ort.env.logLevel = 'error';

export interface SupertonicConfig {
  ae: { sample_rate: number; base_chunk_size: number };
  ttl: { chunk_compress_factor: number; latent_dim: number };
}

/** A voice style file (voice_styles/F1.json and friends). */
export interface VoiceStyleFile {
  style_ttl: { dims: number[]; data: unknown };
  style_dp: { dims: number[]; data: unknown };
}

export interface VoiceStyle {
  ttl: ort.Tensor;
  dp: ort.Tensor;
}

const EMOJI =
  /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]+/gu;

const SYMBOLS: [string, string][] = [
  ['–', '-'],
  ['‑', '-'],
  ['—', '-'],
  ['_', ' '],
  ['“', '"'],
  ['”', '"'],
  ['‘', "'"],
  ['’', "'"],
  ['´', "'"],
  ['`', "'"],
  ['[', ' '],
  [']', ' '],
  ['|', ' '],
  ['/', ' '],
  ['#', ' '],
  ['→', ' '],
  ['←', ' '],
];

/** The same cleanup as the official example, then the language tags the model expects. */
export function preprocessText(input: string, lang = 'pt'): string {
  let text = input.normalize('NFKD').replace(EMOJI, '');
  for (const [k, v] of SYMBOLS) text = text.replaceAll(k, v);
  text = text.replace(/[♥☆♡©\\]/g, '').replaceAll('@', ' arroba ');
  text = text
    .replace(/ ,/g, ',')
    .replace(/ \./g, '.')
    .replace(/ !/g, '!')
    .replace(/ \?/g, '?')
    .replace(/ ;/g, ';')
    .replace(/ :/g, ':')
    .replace(/ '/g, "'");
  while (text.includes('""')) text = text.replace('""', '"');
  while (text.includes("''")) text = text.replace("''", "'");
  text = text.replace(/\s+/g, ' ').trim();
  if (!/[.!?;:,'")\]}…。」』】〉》›»]$/.test(text)) text += '.';
  return `<${lang}>${text}</${lang}>`;
}

/** Splits a long text by paragraphs and sentences, each piece at most `maxLen` characters. */
export function chunkText(text: string, maxLen = 300): string[] {
  const chunks: string[] = [];
  for (const raw of text.trim().split(/\n\s*\n+/)) {
    const paragraph = raw.trim();
    if (!paragraph) continue;
    const sentences = paragraph.split(/(?<=[.!?…])\s+/);
    let current = '';
    for (const sentence of sentences) {
      if (current.length + sentence.length + 1 <= maxLen) current += (current ? ' ' : '') + sentence;
      else {
        if (current) chunks.push(current.trim());
        current = sentence;
      }
    }
    if (current) chunks.push(current.trim());
  }
  return chunks;
}

/** Normal noise with the Box-Muller transform, like the official example. */
function gaussian(): number {
  const u1 = Math.max(0.0001, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function voiceStyle(file: VoiceStyleFile): VoiceStyle {
  const flat = (v: unknown) => new Float32Array((v as number[]).flat(Infinity) as number[]);
  return {
    ttl: new ort.Tensor('float32', flat(file.style_ttl.data), file.style_ttl.dims),
    dp: new ort.Tensor('float32', flat(file.style_dp.data), file.style_dp.dims),
  };
}

export class Supertonic {
  readonly sampleRate: number;

  constructor(
    private readonly cfg: SupertonicConfig,
    private readonly indexer: number[],
    private readonly dp: ort.InferenceSession,
    private readonly textEncoder: ort.InferenceSession,
    private readonly vectorEstimator: ort.InferenceSession,
    private readonly vocoder: ort.InferenceSession,
  ) {
    this.sampleRate = cfg.ae.sample_rate;
  }

  private async inferChunk(text: string, style: VoiceStyle, steps: number, speed: number): Promise<Float32Array> {
    const processed = preprocessText(text);
    const ids = new BigInt64Array(processed.length);
    for (let j = 0; j < processed.length; j++) {
      const cp = processed.codePointAt(j) ?? 0;
      ids[j] = BigInt(cp < this.indexer.length ? this.indexer[cp] : -1);
    }
    const len = processed.length;
    const textIds = new ort.Tensor('int64', ids, [1, len]);
    const textMask = new ort.Tensor('float32', new Float32Array(len).fill(1), [1, 1, len]);

    const dpOut = await this.dp.run({ text_ids: textIds, style_dp: style.dp, text_mask: textMask });
    const duration = (dpOut.duration.data as Float32Array)[0] / speed;

    const encOut = await this.textEncoder.run({ text_ids: textIds, style_ttl: style.ttl, text_mask: textMask });
    const textEmb = encOut.text_emb;

    const wavLen = Math.floor(duration * this.sampleRate);
    const chunkSize = this.cfg.ae.base_chunk_size * this.cfg.ttl.chunk_compress_factor;
    const latentLen = Math.max(1, Math.floor((wavLen + chunkSize - 1) / chunkSize));
    const latentDim = this.cfg.ttl.latent_dim * this.cfg.ttl.chunk_compress_factor;
    let xt = new Float32Array(latentDim * latentLen);
    for (let i = 0; i < xt.length; i++) xt[i] = gaussian();
    const latentMask = new ort.Tensor('float32', new Float32Array(latentLen).fill(1), [1, 1, latentLen]);
    const totalStep = new ort.Tensor('float32', new Float32Array([steps]), [1]);

    for (let step = 0; step < steps; step++) {
      const out = await this.vectorEstimator.run({
        noisy_latent: new ort.Tensor('float32', xt, [1, latentDim, latentLen]),
        text_emb: textEmb,
        style_ttl: style.ttl,
        latent_mask: latentMask,
        text_mask: textMask,
        current_step: new ort.Tensor('float32', new Float32Array([step]), [1]),
        total_step: totalStep,
      });
      xt = new Float32Array(out.denoised_latent.data as Float32Array);
    }

    const voc = await this.vocoder.run({ latent: new ort.Tensor('float32', xt, [1, latentDim, latentLen]) });
    return new Float32Array(voc.wav_tts.data as Float32Array);
  }

  /** The whole text, chunked, with a short silence between the pieces. */
  async speak(text: string, style: VoiceStyle, steps = 5, speed = 1.05, silence = 0.3): Promise<Float32Array> {
    const pieces: Float32Array[] = [];
    const gap = new Float32Array(Math.floor(silence * this.sampleRate));
    for (const chunk of chunkText(text)) {
      if (pieces.length) pieces.push(gap);
      pieces.push(await this.inferChunk(chunk, style, steps, speed));
    }
    const out = new Float32Array(pieces.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of pieces) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }
}

export async function createSupertonic(
  files: { cfg: SupertonicConfig; indexer: number[]; dp: Uint8Array; textEncoder: Uint8Array; vectorEstimator: Uint8Array; vocoder: Uint8Array },
  useGpu: boolean,
  report: (stage: string) => void = () => {},
): Promise<{ tts: Supertonic; device: 'webgpu' | 'wasm' }> {
  // One session at a time: the WebGPU backend refuses to build two at once ("another WebGPU EP
  // inference session is being created"). If one fails, the ones already built are released.
  const tryCreate = async (providers: string[]) => {
    const opts: ort.InferenceSession.SessionOptions = { executionProviders: providers, graphOptimizationLevel: 'all', logSeverityLevel: 3 };
    const made: ort.InferenceSession[] = [];
    try {
      for (const model of [files.dp, files.textEncoder, files.vectorEstimator, files.vocoder]) made.push(await ort.InferenceSession.create(model, opts));
      return made;
    } catch (e) {
      await Promise.all(made.map((s) => s.release().catch(() => {})));
      throw e;
    }
  };
  let device: 'webgpu' | 'wasm' = 'wasm';
  let sessions: ort.InferenceSession[] | null = null;
  if (useGpu) {
    try {
      report('montando na placa de vídeo');
      sessions = await tryCreate(['webgpu']);
      device = 'webgpu';
    } catch (e) {
      console.warn('[voz] WebGPU não deu, indo pela CPU:', e);
      report(`a placa de vídeo não deu (${e instanceof Error ? e.message : e}), indo pelo processador`);
    }
  }
  if (!sessions) {
    report('montando no processador');
    sessions = await tryCreate(['wasm']);
  }
  const [dp, enc, vec, voc] = sessions;
  return { tts: new Supertonic(files.cfg, files.indexer, dp, enc, vec, voc), device };
}
