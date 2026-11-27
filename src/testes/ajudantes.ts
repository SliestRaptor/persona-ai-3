// Ajudantes só dos testes: respostas de rede falsas no formato de cada casa.

export function sse(eventos: unknown[]): string {
  return eventos.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
}

export function resposta(corpo: string, status = 200, pedacos = 1): Response {
  const bytes = new TextEncoder().encode(corpo);
  const tam = Math.max(1, Math.ceil(bytes.length / pedacos));
  const fluxo = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += tam) c.enqueue(bytes.slice(i, i + tam));
      c.close();
    },
  });
  return new Response(fluxo, { status, headers: { 'content-type': status === 200 ? 'text/event-stream' : 'application/json' } });
}

export function json(corpo: unknown, status: number): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
}

export const claudeOk = (texto: string, motivo = 'end_turn') =>
  sse([
    { type: 'message_start', message: { usage: { input_tokens: 100, output_tokens: 1 } } },
    { type: 'content_block_delta', delta: { type: 'text_delta', text: texto } },
    { type: 'message_delta', delta: { stop_reason: motivo }, usage: { output_tokens: 20 } },
  ]);

export const openaiOk = (texto: string) =>
  sse([{ choices: [{ delta: { content: texto } }] }, { choices: [{ delta: {}, finish_reason: 'stop' }] }, { usage: { prompt_tokens: 90, completion_tokens: 15 } }]) +
  'data: [DONE]\n\n';

export interface Chamada {
  url: string;
  corpo: Record<string, unknown>;
}

type Rota = (c: Chamada) => Response | Promise<Response>;

/** fetch falso: `claude` e `openai` decidem a resposta de cada casa (recebem o pedido). */
export function fetchFalso(rotas: { claude?: Rota; openai?: Rota }) {
  const chamadas: Chamada[] = [];
  const impl = (async (url: string, init?: RequestInit) => {
    const chamada: Chamada = { url, corpo: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> };
    chamadas.push(chamada);
    const rota = url.includes('anthropic') ? rotas.claude : rotas.openai;
    if (!rota) throw new TypeError('sem rota no teste');
    return rota(chamada);
  }) as unknown as typeof fetch;
  return { impl, chamadas };
}

/** The Claude request's system prompt as one text (from 3.0.0 it can be a list of cached blocks). */
export function sistemaDe(corpo: { system?: unknown }): string {
  const s = corpo.system;
  if (Array.isArray(s)) return s.map((b) => (b as { text?: string }).text ?? '').join('\n\n');
  return String(s ?? '');
}
