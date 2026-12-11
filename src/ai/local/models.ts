// The AI that runs on the device (7.7.0): the franco, in two sizes. Before 7.7.0 there were four
// tiers of stock models (Llama 3.2 1B and 3B, Gemma 4 E2B, Qwen3 8B); they left, and whoever still
// has them in the browser gets the offer to delete them (OLD_WEBLLM_IDS).
//
// Two engines, picked by where the app runs (measured on 09/12/2026, RTX 5070):
// - the desktop app (Electron) runs the GGUF files with llama.cpp (Vulkan build, a hidden
//   llama-server): franco celular at 178 tokens/s, franco PC at 101;
// - the browser and the phone run franco celular with WebLLM (WebGPU), at 38 tokens/s. WebLLM 0.2.89
//   only has the Gemma 4 E2B model library, so franco PC (E4B) does not exist there.
//
// Where the weights come from is an address (config.francoUrl, or VITE_FRANCO_URL when the app is
// built). 7.9.1: with no address, the desktop app downloads the GGUF files from the public release on
// GitHub (FRANCO_RELEASE_ROOT plus each model's release tag, since 7.9.3), split into parts under GitHub's
// 2 GiB limit and joined on the way. The
// browser cannot use it (GitHub's download redirect has no CORS header), so there an address is still
// needed.

/**
 * 7.9.1: the public releases with the franco's GGUF files (desktop app only). 7.9.3: each model says
 * which release has it (`gguf.release`): franco PC 1.1.0 (the role-play LoRA) is in v1.1.0, franco
 * celular did not change and stays in v1.0.0.
 */
export const FRANCO_RELEASE_ROOT = 'https://github.com/SliestRaptor/franco-modelos/releases/download';
/** The release address of franco PC, shown as the field's example. */
export const FRANCO_RELEASE_BASE = `${FRANCO_RELEASE_ROOT}/v1.1.0`;

/** How the app names a local model: "local:" plus the tier. */
export const LOCAL_PREFIX = 'local:';

export type LocalTier = 'pc' | 'celular';
export type LocalEngineKind = 'llama' | 'webllm';

export interface LocalModel {
  tier: LocalTier;
  name: string;
  /**
   * The GGUF the desktop app downloads and runs with llama.cpp; `parts` is how many pieces the release
   * has, `release` the tag of the public release that has it.
   */
  gguf: { file: string; bytes: number; sha256: string; parts: number; release: string };
  /** The MLC package for WebLLM (browser and phone), or null where it cannot run there. */
  webllm: { id: string; folder: string; bytes: number; vramMb: number; baseModelId: string } | null;
  /** Tokens of conversation it holds at once. */
  contextWindow: number;
  about: string;
  license: string;
  licenseUrl: string;
}

export const LOCAL_MODELS: LocalModel[] = [
  {
    tier: 'pc',
    name: 'franco PC',
    gguf: { file: 'franco-pc-Q5_K_M.gguf', bytes: 5723996576, sha256: '502302604861f4d6f5efb11ff0512495f19c6afc899974e8b68df24995bdd12b', parts: 3, release: 'v1.1.0' },
    webllm: null,
    contextWindow: 8192,
    about: 'Para computador com placa de vídeo. O mais forte dos dois: escreve melhor e segue mais a história. Só no app de janela do P.AI 3.',
    license: 'Apache 2.0 (Gemma 4, versão sem trava do llmfan46)',
    licenseUrl: 'https://ai.google.dev/gemma/docs/gemma_4_license',
  },
  {
    tier: 'celular',
    name: 'franco celular',
    gguf: { file: 'franco-celular-Q5_K_M.gguf', bytes: 3627301312, sha256: '53d9725a751b53aafa7bc5909c9338cbac25283213978e7f3f3f8d45db9b8881', parts: 2, release: 'v1.0.0' },
    webllm: {
      id: 'franco-celular-q4f16_1-MLC',
      folder: 'franco-celular-q4f16_1-MLC',
      bytes: 2830256952,
      vramMb: 3387,
      // The model library (WebGPU code) is the official one of this model, the same architecture.
      baseModelId: 'gemma-4-E2B-it-q4f16_1-MLC',
    },
    contextWindow: 8192,
    about: 'Para celular e computador sem placa de vídeo forte. Mais leve e mais simples que o franco PC.',
    license: 'Apache 2.0 (Gemma 4, versão sem trava do llmfan46)',
    licenseUrl: 'https://ai.google.dev/gemma/docs/gemma_4_license',
  },
];

/** The WebLLM ids of the models before 7.7.0, to offer deleting them from the browser. */
export const OLD_WEBLLM_IDS = [
  'Llama-3.2-1B-Instruct-q4f16_1-MLC',
  'Llama-3.2-1B-Instruct-q4f32_1-MLC',
  'Llama-3.2-3B-Instruct-q4f16_1-MLC',
  'Llama-3.2-3B-Instruct-q4f32_1-MLC',
  'gemma-4-E2B-it-q4f16_1-MLC',
  'gemma-4-E2B-it-q4f32_1-MLC',
  'Qwen3-8B-q4f16_1-MLC',
  'Qwen3-8B-q4f32_1-MLC',
];

/** The models this engine can run. */
export function modelsFor(engine: LocalEngineKind): LocalModel[] {
  return engine === 'llama' ? LOCAL_MODELS : LOCAL_MODELS.filter((m) => m.webllm);
}

export interface Hardware {
  webgpu: boolean;
  f16: boolean;
  /** Largest storage buffer the GPU takes, in MB (0 when unknown). */
  maxBufferMb: number;
  mobile: boolean;
  /** navigator.deviceMemory (Chromium only, capped at 8), in GB. */
  memoryGb: number | null;
  vendor: string;
  architecture: string;
}

interface GpuAdapterLike {
  features: { has(f: string): boolean };
  limits: { maxStorageBufferBindingSize?: number; maxBufferSize?: number };
  info?: { vendor?: string; architecture?: string; isFallbackAdapter?: boolean };
  isFallbackAdapter?: boolean;
}

/** What the browser says about this device. No browser tells the video memory, so this is a guess. */
export async function detectHardware(): Promise<Hardware> {
  const nav = (typeof navigator === 'undefined' ? {} : navigator) as Navigator & {
    gpu?: { requestAdapter(o?: unknown): Promise<GpuAdapterLike | null> };
    deviceMemory?: number;
    userAgentData?: { mobile?: boolean };
  };
  const mobile = nav.userAgentData?.mobile ?? /Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? '');
  const memoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const none: Hardware = { webgpu: false, f16: false, maxBufferMb: 0, mobile, memoryGb, vendor: '', architecture: '' };
  if (!nav.gpu) return none;
  let adapter: GpuAdapterLike | null = null;
  try {
    adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
  } catch {
    return none;
  }
  if (!adapter || adapter.isFallbackAdapter || adapter.info?.isFallbackAdapter) return none;
  const max = adapter.limits.maxStorageBufferBindingSize ?? adapter.limits.maxBufferSize ?? 0;
  return {
    webgpu: true,
    f16: adapter.features.has('shader-f16'),
    maxBufferMb: Math.round(max / 2 ** 20),
    mobile,
    memoryGb,
    vendor: (adapter.info?.vendor ?? '').toLowerCase(),
    architecture: (adapter.info?.architecture ?? '').toLowerCase(),
  };
}

export const discreteGpu = (h: Pick<Hardware, 'vendor' | 'architecture'>) =>
  h.vendor.includes('nvidia') || h.vendor.includes('amd') || h.vendor.includes('ati') || /xe-hpg|xe-2hpg|xe2|alchemist|battlemage|arc/.test(h.architecture);

/** Why this browser cannot run the franco, or null when it can. */
export function webllmBlocker(h: Hardware): string | null {
  if (!h.webgpu) return 'Este navegador não consegue rodar IA no aparelho (falta WebGPU). Use o Chrome, o Edge ou o Safari atualizados.';
  if (!h.f16) return 'A placa de vídeo deste aparelho não tem o recurso de precisão curta (shader-f16) que o franco precisa no navegador.';
  if (h.memoryGb !== null && h.memoryGb < 4) return 'Este aparelho tem pouca memória para o franco (ele precisa de uns 3,5 GB livres).';
  return null;
}

/**
 * The tier that should fit. In the desktop app (llama.cpp), a dedicated card gets franco PC and the
 * rest franco celular (llama.cpp falls back to the processor when the card is small). In the browser
 * there is only franco celular, or nothing.
 */
export function recommendTier(h: Hardware, engine: LocalEngineKind): LocalTier | null {
  if (engine === 'llama') return h.webgpu && discreteGpu(h) && !h.mobile ? 'pc' : 'celular';
  return webllmBlocker(h) ? null : 'celular';
}

export function localIdOf(tier: LocalTier): string {
  return LOCAL_PREFIX + tier;
}

export function isLocalModel(id: string): boolean {
  return id.startsWith(LOCAL_PREFIX);
}

/** The catalog entry of a "local:<tier>" model; an id from before 7.7.0 gives undefined. */
export function findLocalModel(id: string): LocalModel | undefined {
  const raw = id.startsWith(LOCAL_PREFIX) ? id.slice(LOCAL_PREFIX.length) : id;
  return LOCAL_MODELS.find((m) => m.tier === raw);
}

/** The weights address without the trailing slash, or '' when there is none. */
export function cleanBase(url: string): string {
  const t = url.trim().replace(/\/+$/, '');
  return /^https?:\/\/\S+$/i.test(t) ? t : '';
}

/** Where WebLLM finds the MLC package (it adds "resolve/main/" itself unless the address has it). */
export function webllmModelUrl(base: string, m: LocalModel): string {
  return `${cleanBase(base)}/${m.webllm!.folder}`;
}

export function ggufUrl(base: string, m: LocalModel): string {
  return `${cleanBase(base)}/${m.gguf.file}`;
}

let baseGetter: () => string = () => '';

/** Where the weights come from: set once by the settings (config.francoUrl, or the build's default). */
export function setWeightsBase(get: () => string): void {
  baseGetter = get;
}

/**
 * The weights address in use now, clean. The one the person (or the build) set wins; without it the
 * desktop app uses the public release, and the browser has none ('').
 */
export function weightsBase(engine: LocalEngineKind): string {
  return cleanBase(baseGetter()) || (engine === 'llama' ? FRANCO_RELEASE_BASE : '');
}

/** 7.9.3: where the desktop app downloads this model's GGUF: the person's address, or its own release. */
export function ggufBase(tier: LocalTier): string {
  const own = cleanBase(baseGetter());
  if (own) return own;
  const m = findLocalModel(tier);
  return m ? `${FRANCO_RELEASE_ROOT}/${m.gguf.release}` : FRANCO_RELEASE_BASE;
}
