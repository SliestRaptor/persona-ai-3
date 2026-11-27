// The free AI that runs on the device (6.0.0): which models are offered, and which one fits this
// hardware. The models run in the browser with WebLLM (WebGPU); ids and memory figures come from
// the WebLLM 0.2.89 prebuilt list (checked on 27/11/2026).

/** How the app names a local model: "local:" plus the WebLLM id. */
export const LOCAL_PREFIX = 'local:';

export type LocalTier = 'leve' | 'pequena' | 'media' | 'grande';

export interface LocalModel {
  tier: LocalTier;
  name: string;
  /** WebLLM ids: the "f16" one is smaller and faster but needs the shader-f16 GPU feature. */
  ids: { f16: string; f32: string };
  /** Approximate download, in GB (the f16 one; the f32 one is a bit bigger). */
  downloadGb: number;
  /** Video memory the f16 model needs, in MB (WebLLM's own figure, at its default context). */
  vramMb: number;
  /** Tokens of conversation it holds at once (the short local prompt takes about 1,500; WebLLM's default is 4,096). */
  contextWindow: number;
  about: string;
  license: string;
  licenseUrl: string;
  /** Qwen3 thinks before answering unless told not to; chat replies do not need it. */
  thinkingOff?: boolean;
}

export const TIER_NAMES: Record<LocalTier, string> = {
  leve: 'Leve',
  pequena: 'Pequena',
  media: 'Média',
  grande: 'Grande',
};

const APACHE = 'https://www.apache.org/licenses/LICENSE-2.0';

export const LOCAL_MODELS: LocalModel[] = [
  {
    tier: 'leve',
    name: 'Llama 3.2 1B',
    ids: { f16: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', f32: 'Llama-3.2-1B-Instruct-q4f32_1-MLC' },
    downloadGb: 0.7,
    vramMb: 880,
    contextWindow: 8192,
    about: 'Para celular e placa de vídeo fraca. Rápida, mas simples: escreve mais curto, erra mais e segue menos as regras da história.',
    license: 'Llama 3.2 Community License (Built with Llama)',
    licenseUrl: 'https://www.llama.com/llama3_2/license/',
  },
  {
    tier: 'pequena',
    name: 'Llama 3.2 3B',
    ids: { f16: 'Llama-3.2-3B-Instruct-q4f16_1-MLC', f32: 'Llama-3.2-3B-Instruct-q4f32_1-MLC' },
    downloadGb: 1.8,
    vramMb: 2264,
    contextWindow: 8192,
    about: 'Para celular bom e computador sem placa de vídeo dedicada. Conversa razoável em português.',
    license: 'Llama 3.2 Community License (Built with Llama)',
    licenseUrl: 'https://www.llama.com/llama3_2/license/',
  },
  {
    tier: 'media',
    name: 'Gemma 4 E2B',
    ids: { f16: 'gemma-4-E2B-it-q4f16_1-MLC', f32: 'gemma-4-E2B-it-q4f32_1-MLC' },
    downloadGb: 2.8,
    vramMb: 3387,
    contextWindow: 8192,
    about: 'Para computador com placa de vídeo de entrada ou Mac. Bom equilíbrio entre qualidade e velocidade.',
    license: 'Apache 2.0',
    licenseUrl: APACHE,
  },
  {
    tier: 'grande',
    name: 'Qwen3 8B',
    ids: { f16: 'Qwen3-8B-q4f16_1-MLC', f32: 'Qwen3-8B-q4f32_1-MLC' },
    downloadGb: 4.6,
    vramMb: 5696,
    contextWindow: 8192,
    about: 'Para computador com placa de vídeo dedicada de 8 GB ou mais. A melhor das quatro, e a mais pesada.',
    license: 'Apache 2.0',
    licenseUrl: APACHE,
    thinkingOff: true,
  },
];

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

const ORDER: LocalTier[] = ['leve', 'pequena', 'media', 'grande'];

const discrete = (h: Hardware) => h.vendor.includes('nvidia') || h.vendor.includes('amd') || h.vendor.includes('ati') || /xe-hpg|xe-2hpg|xe2|alchemist|battlemage|arc/.test(h.architecture);

/**
 * The tier that should fit, or null when this browser cannot run a local model. No browser says how
 * much video memory there is, so a dedicated card gets the middle tier: the big one needs 8 GB or
 * more, which only the person knows (see `bigNeedsCheck`).
 */
export function recommendTier(h: Hardware): LocalTier | null {
  if (!h.webgpu) return null;
  let tier: LocalTier;
  if (h.maxBufferMb > 0 && h.maxBufferMb < 1024) tier = 'leve';
  else if (h.mobile) tier = (h.memoryGb ?? 4) >= 8 ? 'pequena' : 'leve';
  else if (h.vendor.includes('apple')) tier = 'media';
  else if (discrete(h)) tier = 'media';
  else tier = 'pequena';
  // Little memory in the whole machine caps the tier, whatever the GPU says.
  if (h.memoryGb !== null && h.memoryGb <= 4 && ORDER.indexOf(tier) > 1) tier = 'pequena';
  return tier;
}

/** On a dedicated card the big model may fit: it depends on the card having 8 GB or more. */
export function bigNeedsCheck(h: Hardware): boolean {
  return h.webgpu && !h.mobile && discrete(h) && !(h.memoryGb !== null && h.memoryGb <= 4);
}

export function tierFits(tier: LocalTier, recommended: LocalTier | null): boolean {
  return recommended !== null && ORDER.indexOf(tier) <= ORDER.indexOf(recommended);
}

/** The WebLLM id to use on this hardware (the f32 build when the GPU has no shader-f16). */
export function webllmId(m: LocalModel, h: Pick<Hardware, 'f16'>): string {
  return h.f16 ? m.ids.f16 : m.ids.f32;
}

export function isLocalModel(id: string): boolean {
  return id.startsWith(LOCAL_PREFIX);
}

/** The catalog entry of a "local:<webllm id>" model, whatever build (f16 or f32) it is. */
export function findLocalModel(id: string): LocalModel | undefined {
  const raw = id.startsWith(LOCAL_PREFIX) ? id.slice(LOCAL_PREFIX.length) : id;
  return LOCAL_MODELS.find((m) => m.ids.f16 === raw || m.ids.f32 === raw);
}

export function allLocalIds(): string[] {
  return LOCAL_MODELS.flatMap((m) => [m.ids.f16, m.ids.f32]);
}
