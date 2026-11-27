// The local model itself (6.0.0): download, load, chat and delete, with WebLLM in a Web Worker.
// The library (a few MB) is only fetched when the person uses the local AI.
//
// Everything that touches the engine (load, generate, delete) goes through one queue: the
// engine has a single "interrupt" for whatever is running, and a reload in the middle of a
// generation would cut it, so one thing at a time, and a cancel only ever stops its own request.

import type { ChatCompletionMessageParam, InitProgressReport, WebWorkerMLCEngine } from '@mlc-ai/web-llm';
import { ErroIA, type MensagemIA, type RespostaIA } from '../tipos';
import { allLocalIds, findLocalModel, LOCAL_PREFIX } from './models';

let engine: WebWorkerMLCEngine | null = null;
let loadedId: string | null = null;
let queue: Promise<unknown> = Promise.resolve();

const lib = () => import('@mlc-ai/web-llm');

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

export async function isDownloaded(webllmId: string): Promise<boolean> {
  try {
    return await (await lib()).hasModelInCache(webllmId);
  } catch {
    return false;
  }
}

function chatOptions(webllmId: string) {
  const m = findLocalModel(webllmId);
  return m ? { context_window_size: m.contextWindow } : {};
}

/** Only from inside the queue. */
async function loadUnlocked(webllmId: string, onProgress?: (p: DownloadProgress) => void): Promise<WebWorkerMLCEngine> {
  if (engine && loadedId === webllmId) return engine;
  const report = (r: InitProgressReport) => onProgress?.({ fraction: r.progress, text: r.text });
  try {
    if (engine) {
      engine.setInitProgressCallback(report);
      loadedId = null;
      await engine.reload(webllmId, chatOptions(webllmId));
    } else {
      const w = await lib();
      const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      engine = await w.CreateWebWorkerMLCEngine(worker, webllmId, { initProgressCallback: report }, chatOptions(webllmId));
    }
    loadedId = webllmId;
    return engine;
  } catch (e) {
    loadedId = null;
    throw localError(e);
  }
}

/** Downloads the model if needed and loads it on the GPU. Calling again with the same id is free. */
export function loadModel(webllmId: string, onProgress?: (p: DownloadProgress) => void): Promise<WebWorkerMLCEngine> {
  return exclusive(() => loadUnlocked(webllmId, onProgress));
}

/** Takes the model off the GPU and deletes its files from the browser. */
export function deleteModel(webllmId: string): Promise<void> {
  return exclusive(async () => {
    if (engine && loadedId === webllmId) {
      await engine.unload().catch(() => undefined);
      loadedId = null;
    }
    await (await lib()).deleteModelAllInfoInCache(webllmId);
  });
}

/** Deletes every model this app offers (used by "Apagar todos os dados"). */
export function deleteAllModels(): Promise<void> {
  return exclusive(async () => {
    if (engine) {
      await engine.unload().catch(() => undefined);
      loadedId = null;
    }
    const w = await lib();
    for (const id of allLocalIds()) {
      if (await w.hasModelInCache(id).catch(() => false)) await w.deleteModelAllInfoInCache(id).catch(() => undefined);
    }
  });
}

/** WebGPU running out of memory, or the GPU being reset, read as "pick a smaller model". */
function localError(e: unknown): ErroIA {
  if (e instanceof ErroIA) return e;
  const text = e instanceof Error ? e.message : String(e);
  if (/device (was )?lost|out of memory|OOM|allocation|createBuffer/i.test(text)) {
    return new ErroIA('pedido', 'A IA do aparelho não coube na memória da placa de vídeo. Escolha um modelo menor nas Configurações.');
  }
  if (/webgpu|navigator\.gpu|adapter/i.test(text)) {
    return new ErroIA('pedido', 'Este navegador não consegue rodar a IA no aparelho (falta WebGPU). Use o Chrome ou o Edge atualizados, ou uma chave de API.');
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

/** One answer from the local model, streamed like the other houses. */
export async function chamarLocal(p: LocalRequest): Promise<RespostaIA> {
  const webllmId = p.modelo.slice(LOCAL_PREFIX.length);
  const model = findLocalModel(webllmId);
  if (!model) throw new ErroIA('sem-chave', 'Esse modelo do aparelho não existe mais. Escolha outro nas Configurações.');
  const maxTokens = localMaxTokens(p.maxTokens, model.contextWindow);
  const messages = localMessages(p.mensagens, model.contextWindow, maxTokens);
  if (loadedId !== webllmId && !(await isDownloaded(webllmId))) {
    throw new ErroIA('sem-chave', 'A IA do aparelho ainda não foi baixada. Baixe nas Configurações.');
  }
  return exclusive(async () => {
    // Cancelled while waiting in line or while the model loaded: the engine is never touched.
    if (p.signal?.aborted) throw cancelled();
    const e = await loadUnlocked(webllmId);
    if (p.signal?.aborted) throw cancelled();
    // From here on this request is the one running, so the engine-wide interrupt stops only it.
    const stop = () => e.interruptGenerate();
    p.signal?.addEventListener('abort', stop, { once: true });
    let text = '';
    let reason = 'stop';
    let usage: { prompt_tokens?: number; completion_tokens?: number } | undefined;
    try {
      const stream = await e.chat.completions.create({
        messages,
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: maxTokens,
        temperature: 0.8,
        ...(model.thinkingOff ? { extra_body: { enable_thinking: false } } : {}),
      });
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content ?? '';
        if (chunk.choices[0]?.finish_reason) reason = chunk.choices[0].finish_reason;
        if (chunk.usage) usage = chunk.usage;
        if (!delta) continue;
        text += delta;
        p.onTexto?.(visible(text));
      }
    } catch (err) {
      if (p.signal?.aborted) throw cancelled();
      throw localError(err);
    } finally {
      p.signal?.removeEventListener('abort', stop);
    }
    // An interrupted answer ends like a normal one: it is a cancel, never a success.
    if (p.signal?.aborted) throw cancelled();
    const out = visible(text);
    if (!out.trim()) throw new ErroIA('vazio', 'A IA do aparelho respondeu sem texto.', { tecnica: true });
    return {
      texto: out,
      motivo: reason === 'length' ? 'max_tokens' : 'end_turn',
      uso: usage ? { entrada: usage.prompt_tokens ?? 0, saida: usage.completion_tokens ?? 0 } : null,
    };
  });
}

/** Thinking models may still open a <think> block; the person never sees it. */
function visible(text: string): string {
  return text.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/^\s+/, '');
}
