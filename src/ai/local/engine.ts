// The AI on the device (6.0.0; the franco since 7.7.0): download, load, chat and delete.
//
// Two engines (see models.ts for the measurements):
// - in the desktop app, llama.cpp in the main process (electron/franco.mjs), reached through the
//   window bridge and an OpenAI-style stream on 127.0.0.1;
// - in the browser and on the phone, WebLLM in a Web Worker, with franco celular only. The library
//   (a few MB) is only fetched when the person uses it.
//
// Everything that touches an engine (load, generate, delete) goes through one queue: WebLLM has a
// single "interrupt" for whatever is running and a reload in the middle of a generation would cut it,
// and llama-server runs one answer at a time. One thing at a time, and a cancel only stops its own request.

import type { AppConfig, ChatCompletionMessageParam, InitProgressReport, WebWorkerMLCEngine } from '@mlc-ai/web-llm';
import { ErroIA, type MensagemIA, type RespostaIA } from '../tipos';
import { desktopApp, type FrancoBridge, type FrancoState } from '../../servicos/desktop';
import { findLocalModel, ggufBase, LOCAL_MODELS, OLD_WEBLLM_IDS, weightsBase, webllmModelUrl, type LocalEngineKind, type LocalModel, type LocalTier } from './models';

let engine: WebWorkerMLCEngine | null = null;
let loadedId: string | null = null;
let queue: Promise<unknown> = Promise.resolve();

const lib = () => import('@mlc-ai/web-llm');

/** The bridge to llama.cpp in the desktop app, or null in the browser. */
function bridge(): FrancoBridge | null {
  return desktopApp()?.franco ?? null;
}

/** Which engine runs the franco here. */
export function engineKind(): LocalEngineKind {
  return bridge() ? 'llama' : 'webllm';
}

/** Runs `job` after everything queued before it; a failure does not block the ones after. */
function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

export interface DownloadProgress {
  /** 0 to 1. */
  fraction: number;
  text: string;
}

// ------------------------------------------------------------------ WebLLM (browser and phone)

/** The franco's MLC package with the official Gemma 4 E2B model library (same architecture). */
async function appConfigFor(m: LocalModel): Promise<AppConfig> {
  const w = await lib();
  const base = w.prebuiltAppConfig.model_list.find((r) => r.model_id === m.webllm!.baseModelId);
  if (!base) throw new ErroIA('servidor', 'A biblioteca da IA do aparelho mudou e não tem mais a base do franco.', { tecnica: true });
  return {
    model_list: [
      {
        ...base,
        model: webllmModelUrl(weightsBase('webllm'), m),
        model_id: m.webllm!.id,
        overrides: { ...base.overrides, context_window_size: m.contextWindow },
      },
    ],
  };
}

const needsAddress = () => new ErroIA('sem-chave', 'No navegador o franco precisa de um endereço de onde baixar. Coloque nas Configurações, em "IA no aparelho", ou use o app de janela.');

/** Only from inside the queue. */
async function loadUnlocked(m: LocalModel, onProgress?: (p: DownloadProgress) => void): Promise<WebWorkerMLCEngine> {
  const id = m.webllm!.id;
  if (engine && loadedId === id) return engine;
  if (!weightsBase('webllm')) throw needsAddress();
  const report = (r: InitProgressReport) => onProgress?.({ fraction: r.progress, text: r.text });
  const appConfig = await appConfigFor(m);
  try {
    if (engine) {
      engine.setInitProgressCallback(report);
      engine.setAppConfig(appConfig);
      loadedId = null;
      await engine.reload(id);
    } else {
      const w = await lib();
      const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      engine = await w.CreateWebWorkerMLCEngine(worker, id, { initProgressCallback: report, appConfig });
    }
    loadedId = id;
    return engine;
  } catch (e) {
    loadedId = null;
    throw localError(e);
  }
}

// ------------------------------------------------------------------ both engines

/** The tiers this engine has downloaded. */
export async function downloadedTiers(): Promise<LocalTier[]> {
  const b = bridge();
  if (b) {
    const r = await b.estado();
    return r.ok ? r.baixados : [];
  }
  if (!weightsBase('webllm')) return [];
  const w = await lib().catch(() => null);
  if (!w) return [];
  const out: LocalTier[] = [];
  for (const m of LOCAL_MODELS) {
    if (!m.webllm) continue;
    try {
      if (await w.hasModelInCache(m.webllm.id, await appConfigFor(m))) out.push(m.tier);
    } catch {
      // No cache here: nothing downloaded.
    }
  }
  return out;
}

/**
 * Downloads the model (and, in the desktop app, llama.cpp) and gets it ready. In the browser this
 * also loads it on the GPU, which is where WebLLM checks that it fits.
 */
export function downloadModel(tier: LocalTier, onProgress?: (p: DownloadProgress) => void): Promise<void> {
  const m = findLocalModel(tier)!;
  const b = bridge();
  if (b) {
    return exclusive(async () => {
      if (!weightsBase('llama')) throw needsAddress();
      const off = b.aoProgresso((p) => {
        const name = p.etapa === 'llama' ? 'o llama.cpp (o motor)' : m.name;
        const mb = (n: number) => Math.round(n / 2 ** 20);
        onProgress?.({ fraction: p.total ? p.feito / p.total : 0, text: `Baixando ${name}: ${mb(p.feito)} de ${mb(p.total)} MB` });
      });
      try {
        const r = await b.baixar(tier, ggufBase(tier));
        if (!r.ok) throw new ErroIA('servidor', r.erro, { tecnica: true });
      } finally {
        off();
      }
    });
  }
  if (!m.webllm) return Promise.reject(new ErroIA('pedido', `O ${m.name} só roda no app de janela do P.AI 3.`));
  return exclusive(async () => {
    await loadUnlocked(m, onProgress);
  });
}

/** Stops a download in the desktop app (the browser one cannot be stopped halfway). */
export function cancelDownload(): void {
  void bridge()?.cancelar();
}

/** 7.9.2: the desktop app's franco state (null in the browser), for the PC folder part of the panel. */
export async function desktopFranco(): Promise<FrancoState | null> {
  const b = bridge();
  if (!b) return null;
  const r = await b.estado();
  return r.ok ? r : null;
}

/** 7.9.2: picks (system dialog) or clears the PC folder that already has the GGUF files. */
export function setFrancoFolder(pick: boolean): Promise<FrancoState | null> {
  const b = bridge();
  if (!b) return Promise.resolve(null);
  return exclusive(async () => {
    // The main process stops a running llama-server itself: the model's file may change.
    const r = await (pick ? b.escolherPasta() : b.tirarPasta());
    if (!r.ok) throw new ErroIA('servidor', r.erro, { tecnica: true });
    return r;
  });
}

/** Takes the model off the GPU and deletes its files. */
export function deleteModel(tier: LocalTier): Promise<void> {
  const m = findLocalModel(tier)!;
  const b = bridge();
  return exclusive(async () => {
    if (b) {
      await b.apagar(tier);
      return;
    }
    if (!m.webllm) return;
    if (engine && loadedId === m.webllm.id) {
      await engine.unload().catch(() => undefined);
      loadedId = null;
    }
    await (await lib()).deleteModelAllInfoInCache(m.webllm.id, await appConfigFor(m));
  });
}

/** The models from before 7.7.0 (Llama, Gemma, Qwen) still in this browser. */
export async function oldModelsHere(): Promise<string[]> {
  const w = await lib().catch(() => null);
  if (!w) return [];
  const out: string[] = [];
  for (const id of OLD_WEBLLM_IDS) if (await w.hasModelInCache(id).catch(() => false)) out.push(id);
  return out;
}

/** Deletes those old models (the person asked, on the settings screen). Only WebLLM's own entries. */
export function deleteOldModels(): Promise<void> {
  return exclusive(async () => {
    const w = await lib();
    if (engine && loadedId && OLD_WEBLLM_IDS.includes(loadedId)) {
      await engine.unload().catch(() => undefined);
      loadedId = null;
    }
    for (const id of OLD_WEBLLM_IDS) {
      if (await w.hasModelInCache(id).catch(() => false)) await w.deleteModelAllInfoInCache(id).catch(() => undefined);
    }
  });
}

/** Deletes every model this app ever offered, and llama.cpp (used by "Apagar todos os dados"). */
export function deleteAllModels(): Promise<void> {
  return exclusive(async () => {
    if (engine) {
      await engine.unload().catch(() => undefined);
      loadedId = null;
    }
    await bridge()?.apagarTudo().catch(() => undefined);
    const w = await lib();
    for (const id of OLD_WEBLLM_IDS) {
      if (await w.hasModelInCache(id).catch(() => false)) await w.deleteModelAllInfoInCache(id).catch(() => undefined);
    }
    for (const m of LOCAL_MODELS) {
      if (!m.webllm || !weightsBase('webllm')) continue;
      const cfg = await appConfigFor(m).catch(() => null);
      if (cfg && (await w.hasModelInCache(m.webllm.id, cfg).catch(() => false))) await w.deleteModelAllInfoInCache(m.webllm.id, cfg).catch(() => undefined);
    }
  });
}

/** WebGPU running out of memory, or the GPU being reset, read as "pick the smaller one". */
function localError(e: unknown): ErroIA {
  if (e instanceof ErroIA) return e;
  const text = e instanceof Error ? e.message : String(e);
  if (/device (was )?lost|out of memory|OOM|allocation|createBuffer/i.test(text)) {
    return new ErroIA('pedido', 'A IA do aparelho não coube na memória da placa de vídeo. Feche outros programas ou use o franco celular.');
  }
  if (/webgpu|navigator\.gpu|adapter/i.test(text)) {
    return new ErroIA('pedido', 'Este navegador não consegue rodar a IA no aparelho (falta WebGPU). Use o Chrome ou o Edge atualizados, ou uma chave de API.');
  }
  if (/Failed to fetch|NetworkError|404|403/i.test(text)) {
    return new ErroIA('servidor', 'Não consegui baixar o franco desse endereço. Confira o endereço dos pesos nas Configurações.', { tecnica: true });
  }
  return new ErroIA('servidor', `A IA do aparelho falhou: ${text}`, { tecnica: true });
}

/** About 3.2 letters per token in Portuguese. */
const LETTERS_PER_TOKEN = 3.2;

/**
 * Cuts a text that does not fit from the middle: the start (who the character is) and the end
 * (the rules and the format, where the safety rules and the JSON instructions live) stay.
 */
export function squeeze(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = Math.floor(max * 0.45);
  const tail = Math.max(0, max - head - 5);
  return `${text.slice(0, head)}\n...\n${text.slice(text.length - tail)}`;
}

/** A local model answers in a slice of its context: it never gets to use more than a quarter for the answer. */
export function localMaxTokens(maxTokens: number, contextWindow: number): number {
  return Math.max(256, Math.min(maxTokens, Math.floor(contextWindow / 4)));
}

/**
 * The app's messages in the shape the local models take: one system message first, the turns
 * alternating and starting with the person, and the oldest turns dropped until it all fits.
 */
export function localMessages(mensagens: MensagemIA[], contextWindow: number, maxTokens: number): ChatCompletionMessageParam[] {
  if (mensagens.some((m) => m.imagem)) {
    // gerar() already sends image requests to the reserve when there is one; this is the case without it.
    throw new ErroIA('pedido', 'A IA do aparelho não enxerga imagens. Para isso, use uma chave da Anthropic ou da OpenAI.');
  }
  const system = mensagens
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');
  const turns: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of mensagens) {
    if (m.role === 'system') continue;
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.content += `\n\n${m.content}`;
    else turns.push({ role, content: m.content });
  }
  // The answer and a little slack need room too.
  const budget = Math.max(1024, (contextWindow - maxTokens - 256) * LETTERS_PER_TOKEN);
  const sys = squeeze(system, Math.floor(budget * 0.6));
  let used = sys.length + turns.reduce((n, t) => n + t.content.length, 0);
  while (turns.length > 1 && used > budget) used -= turns.shift()!.content.length;
  // Even alone, the last turn may not fit (a long sheet sent for a rewrite): it is cut in the middle too.
  const last = turns[turns.length - 1];
  if (last && used > budget) last.content = squeeze(last.content, Math.max(512, budget - sys.length));
  if (turns[0]?.role === 'assistant') turns.unshift({ role: 'user', content: '(A conversa começa.)' });
  return [{ role: 'system', content: sys }, ...turns];
}

export interface LocalRequest {
  modelo: string;
  mensagens: MensagemIA[];
  maxTokens: number;
  onTexto?: (parcial: string) => void;
  signal?: AbortSignal;
}

const cancelled = () => new ErroIA('cancelado', 'Cancelado.');
const notDownloaded = () => new ErroIA('sem-chave', 'A IA do aparelho ainda não foi baixada. Baixe nas Configurações.');

/** Same sampling as the franco app (Google's recommendation for Gemma 4). */
const SAMPLING = { temperature: 1.0, top_p: 0.95 };

interface Collected {
  text: string;
  reason: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

/** One answer from llama-server (desktop app), read from its OpenAI-style stream. */
async function viaLlama(b: FrancoBridge, tier: LocalTier, messages: ChatCompletionMessageParam[], maxTokens: number, p: LocalRequest): Promise<Collected> {
  const st = await b.estado();
  if (!st.ok || !st.baixados.includes(tier)) throw notDownloaded();
  if (p.signal?.aborted) throw cancelled();
  const s = await b.iniciar(tier);
  if (!s.ok) throw new ErroIA('servidor', `A IA do aparelho não abriu: ${s.erro}`, { tecnica: true });
  if (p.signal?.aborted) throw cancelled();
  const res = await fetch(`http://127.0.0.1:${s.porta}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.chave}` },
    body: JSON.stringify({ messages, stream: true, stream_options: { include_usage: true }, max_tokens: maxTokens, top_k: 64, ...SAMPLING }),
    signal: p.signal,
  });
  if (!res.ok || !res.body) throw new ErroIA('servidor', `A IA do aparelho respondeu ${res.status}.`, { tecnica: true });
  const out: Collected = { text: '', reason: 'stop' };
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let nl: number;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      let chunk: { choices?: { delta?: { content?: string }; finish_reason?: string | null }[]; usage?: Collected['usage'] };
      try {
        chunk = JSON.parse(data);
      } catch {
        continue;
      }
      const c = chunk.choices?.[0];
      if (c?.finish_reason) out.reason = c.finish_reason;
      if (chunk.usage) out.usage = chunk.usage;
      const delta = c?.delta?.content ?? '';
      if (!delta) continue;
      out.text += delta;
      p.onTexto?.(visible(out.text));
    }
  }
  return out;
}

/** One answer from WebLLM (browser and phone). */
async function viaWebllm(m: LocalModel, messages: ChatCompletionMessageParam[], maxTokens: number, p: LocalRequest): Promise<Collected> {
  if (!m.webllm) throw new ErroIA('pedido', `O ${m.name} só roda no app de janela do P.AI 3. Aqui, use o franco celular.`);
  if (loadedId !== m.webllm.id && !(await downloadedTiers()).includes(m.tier)) throw notDownloaded();
  if (p.signal?.aborted) throw cancelled();
  const e = await loadUnlocked(m);
  if (p.signal?.aborted) throw cancelled();
  // From here on this request is the one running, so the engine-wide interrupt stops only it.
  const stop = () => e.interruptGenerate();
  p.signal?.addEventListener('abort', stop, { once: true });
  const out: Collected = { text: '', reason: 'stop' };
  try {
    const stream = await e.chat.completions.create({
      messages,
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: maxTokens,
      ...SAMPLING,
    });
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content ?? '';
      if (chunk.choices[0]?.finish_reason) out.reason = chunk.choices[0].finish_reason;
      if (chunk.usage) out.usage = chunk.usage;
      if (!delta) continue;
      out.text += delta;
      p.onTexto?.(visible(out.text));
    }
  } finally {
    p.signal?.removeEventListener('abort', stop);
  }
  return out;
}

/** One answer from the franco, streamed like the other houses. Thinking is always off. */
export async function chamarLocal(p: LocalRequest): Promise<RespostaIA> {
  const model = findLocalModel(p.modelo);
  if (!model) throw new ErroIA('sem-chave', 'Esse modelo do aparelho não existe mais. Baixe o franco nas Configurações.');
  const maxTokens = localMaxTokens(p.maxTokens, model.contextWindow);
  const messages = localMessages(p.mensagens, model.contextWindow, maxTokens);
  const b = bridge();
  return exclusive(async () => {
    // Cancelled while waiting in line: the engine is never touched.
    if (p.signal?.aborted) throw cancelled();
    let r: Collected;
    try {
      r = b ? await viaLlama(b, model.tier, messages, maxTokens, p) : await viaWebllm(model, messages, maxTokens, p);
    } catch (err) {
      if (p.signal?.aborted) throw cancelled();
      throw localError(err);
    }
    // An interrupted answer ends like a normal one: it is a cancel, never a success.
    if (p.signal?.aborted) throw cancelled();
    const out = visible(r.text);
    if (!out.trim()) throw new ErroIA('vazio', 'A IA do aparelho respondeu sem texto.', { tecnica: true });
    return {
      texto: out,
      motivo: r.reason === 'length' ? 'max_tokens' : 'end_turn',
      uso: r.usage ? { entrada: r.usage.prompt_tokens ?? 0, saida: r.usage.completion_tokens ?? 0 } : null,
    };
  });
}

/** A thinking block, if one ever comes through, never reaches the screen. */
function visible(text: string): string {
  return text
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, '')
    .replace(/<\|channel>thought[\s\S]*?(<channel\|>|$)/g, '')
    .replace(/^\s+/, '');
}
