import { beforeEach, describe, expect, it } from 'vitest';
import { ABERTURA_DA_CONVERSA, CONTINUE_DAQUI, converterMensagens, lerStream, montarPedido } from './claude';
import { gerar, limparDisjuntor, reservaEfetiva } from './cliente';
import { ErroIA } from './tipos';

// ---------- ajudantes de teste ----------

function sse(eventos: unknown[]): string {
  return eventos.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
}

function resposta(corpo: string, status = 200, pedacos = 1): Response {
  const bytes = new TextEncoder().encode(corpo);
  const tam = Math.ceil(bytes.length / pedacos);
  const fluxo = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += tam) c.enqueue(bytes.slice(i, i + tam));
      c.close();
    },
  });
  return new Response(fluxo, { status, headers: { 'content-type': status === 200 ? 'text/event-stream' : 'application/json' } });
}

function json(corpo: unknown, status: number): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
}

const claudeOk = (texto: string, motivo = 'end_turn') =>
  sse([
    { type: 'message_start', message: { usage: { input_tokens: 100, output_tokens: 1 } } },
    { type: 'content_block_delta', delta: { type: 'text_delta', text: texto } },
    { type: 'message_delta', delta: { stop_reason: motivo }, usage: { output_tokens: 20 } },
  ]);

const openaiOk = (texto: string) =>
  sse([{ choices: [{ delta: { content: texto } }] }, { choices: [{ delta: {}, finish_reason: 'stop' }] }, { usage: { prompt_tokens: 90, completion_tokens: 15 } }]) +
  'data: [DONE]\n\n';

interface Chamada {
  url: string;
  corpo: Record<string, unknown>;
}

function fetchFalso(rotas: { claude?: () => Response | Promise<Response>; openai?: () => Response | Promise<Response> }) {
  const chamadas: Chamada[] = [];
  const impl = (async (url: string, init?: RequestInit) => {
    chamadas.push({ url, corpo: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> });
    const rota = url.includes('anthropic') ? rotas.claude : rotas.openai;
    if (!rota) throw new TypeError('sem rota no teste');
    return rota();
  }) as unknown as typeof fetch;
  return { impl, chamadas };
}

const chaves = { anthropic: 'sk-ant-teste', openai: 'sk-teste' };
const mensagens = [
  { role: 'system' as const, content: 'Você é a Mei.' },
  { role: 'user' as const, content: 'oi' },
];

beforeEach(() => limparDisjuntor());

// ---------- conversão e pedido ----------

describe('converterMensagens', () => {
  it('manda o system para o campo próprio e junta mensagens seguidas do mesmo papel', () => {
    const r = converterMensagens([
      { role: 'system', content: 'regra' },
      { role: 'user', content: 'a' },
      { role: 'user', content: 'b' },
    ]);
    expect(r.system).toBe('regra');
    expect(r.messages).toEqual([{ role: 'user', content: 'a\n\nb' }]);
  });

  it('abre com o usuário quando a conversa começa na fala do personagem', () => {
    const r = converterMensagens([
      { role: 'assistant', content: 'Oi!' },
      { role: 'user', content: 'oi' },
    ]);
    expect(r.messages[0]).toEqual({ role: 'user', content: ABERTURA_DA_CONVERSA });
  });

  it('termina com o usuário (terminar no personagem é prefill e dá 400)', () => {
    const r = converterMensagens([{ role: 'assistant', content: 'Oi!' }]);
    expect(r.messages.at(-1)).toEqual({ role: 'user', content: CONTINUE_DAQUI });
  });

  it('descarta mensagem vazia', () => {
    const r = converterMensagens([
      { role: 'user', content: '   ' },
      { role: 'user', content: 'oi' },
    ]);
    expect(r.messages).toEqual([{ role: 'user', content: 'oi' }]);
  });
});

describe('montarPedido do Claude', () => {
  it('Haiku: sem pensar, esforço baixo, em streaming, e nunca temperature', () => {
    const p = montarPedido('claude-haiku-5-5', mensagens, 700);
    expect(p.thinking).toEqual({ type: 'disabled' });
    expect(p.output_config).toEqual({ effort: 'low' });
    expect(p.stream).toBe(true);
    expect(p.max_tokens).toBe(700);
    expect(p).not.toHaveProperty('temperature');
    expect(p.system).toBe('Você é a Mei.');
  });

  it('Opus: não desliga o pensamento e ganha folga no teto', () => {
    const p = montarPedido('claude-opus-5-5', mensagens, 700);
    expect(p).not.toHaveProperty('thinking');
    expect(p.max_tokens).toBe(4700);
  });

  it('pedido mínimo leva só o essencial', () => {
    const p = montarPedido('claude-haiku-5-5', mensagens, 700, true);
    expect(p).not.toHaveProperty('thinking');
    expect(p).not.toHaveProperty('output_config');
    expect(p.max_tokens).toBe(700);
  });
});

// ---------- streaming ----------

describe('lerStream do Claude', () => {
  it('junta o texto e soma o uso, mesmo com o fluxo cortado no meio de uma linha', async () => {
    const vistos: string[] = [];
    const r = await lerStream(resposta(claudeOk('Oi, tudo bem?'), 200, 7), (t) => vistos.push(t));
    expect(r.texto).toBe('Oi, tudo bem?');
    expect(r.motivo).toBe('end_turn');
    expect(r.uso).toEqual({ entrada: 100, saida: 20, cacheRead: 0, cacheWrite: 0 });
    expect(vistos.at(-1)).toBe('Oi, tudo bem?');
  });

  it('erro no meio do stream vira falha técnica', async () => {
    const corpo = sse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Oi' } }, { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }]);
    await expect(lerStream(resposta(corpo))).rejects.toMatchObject({ tipo: 'servidor', tecnica: true });
  });
});

// ---------- fallback ----------

describe('gerar: quando troca de modelo', () => {
  it('Claude responde: não toca na OpenAI', async () => {
    const f = fetchFalso({ claude: () => resposta(claudeOk('Oi!')) });
    const r = await gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl });
    expect(r).toMatchObject({ texto: 'Oi!', modelo: 'claude-haiku-5-5', trocou: false });
    expect(f.chamadas).toHaveLength(1);
  });

  it('servidor sobrecarregado (529): troca para o luna e diz por quê', async () => {
    const f = fetchFalso({ claude: () => json({ error: { type: 'overloaded_error', message: 'Overloaded' } }, 529), openai: () => resposta(openaiOk('Oi, sou o luna')) });
    const r = await gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl });
    expect(r).toMatchObject({ texto: 'Oi, sou o luna', modelo: 'gpt-6-luna', trocou: true });
    expect(r.motivoDaTroca).toContain('Anthropic');
  });

  it('crédito esgotado: troca', async () => {
    const f = fetchFalso({ claude: () => json({ error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }, 400), openai: () => resposta(openaiOk('ok')) });
    const r = await gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl });
    expect(r.trocou).toBe(true);
  });

  it('sem internet (TypeError do fetch): troca', async () => {
    const f = fetchFalso({ openai: () => resposta(openaiOk('ok')) });
    const r = await gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl });
    expect(r.trocou).toBe(true);
  });

  it('resposta vazia: troca', async () => {
    const f = fetchFalso({ claude: () => resposta(sse([{ type: 'message_delta', delta: { stop_reason: 'end_turn' } }])), openai: () => resposta(openaiOk('ok')) });
    const r = await gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl });
    expect(r.trocou).toBe(true);
  });

  it('RECUSA de conteúdo nunca troca de modelo', async () => {
    const f = fetchFalso({ claude: () => resposta(claudeOk('', 'refusal')), openai: () => resposta(openaiOk('escreveu o que o Haiku recusou')) });
    await expect(gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl })).rejects.toMatchObject({ tipo: 'recusa' });
    expect(f.chamadas.some((c) => c.url.includes('openai'))).toBe(false);
  });

  it('chave recusada (401) nunca troca de modelo', async () => {
    const f = fetchFalso({ claude: () => json({ error: { message: 'invalid x-api-key' } }, 401), openai: () => resposta(openaiOk('ok')) });
    await expect(gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl })).rejects.toMatchObject({ tipo: 'chave' });
    expect(f.chamadas.some((c) => c.url.includes('openai'))).toBe(false);
  });

  it('sem a chave da OpenAI não há reserva: o erro do Claude aparece', async () => {
    const f = fetchFalso({ claude: () => json({ error: { message: 'Overloaded' } }, 529) });
    await expect(gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves: { anthropic: 'sk-ant-x' }, fetchImpl: f.impl })).rejects.toMatchObject({ tipo: 'servidor' });
    expect(f.chamadas).toHaveLength(1);
  });

  it('reserva desligada (null): o erro aparece mesmo com as duas chaves', async () => {
    const f = fetchFalso({ claude: () => json({ error: { message: 'Overloaded' } }, 529), openai: () => resposta(openaiOk('ok')) });
    await expect(gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: null, chaves, fetchImpl: f.impl })).rejects.toBeInstanceOf(ErroIA);
    expect(f.chamadas.some((c) => c.url.includes('openai'))).toBe(false);
  });

  it('as duas casas falham: o erro junta as duas mensagens', async () => {
    const f = fetchFalso({ claude: () => json({ error: { message: 'Overloaded' } }, 529), openai: () => json({ error: { message: 'boom' } }, 500) });
    await expect(gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl })).rejects.toThrow(/reserva \(gpt-6-luna\) também falhou/);
  });

  it('depois de uma falha, o lado fica de molho e o pedido seguinte vai direto para a reserva', async () => {
    let t = 1_000_000;
    const f = fetchFalso({ claude: () => json({ error: { message: 'Overloaded' } }, 529), openai: () => resposta(openaiOk('ok')) });
    const base = { mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl, agora: () => t };
    await gerar(base);
    const antes = f.chamadas.filter((c) => c.url.includes('anthropic')).length;
    await gerar(base);
    expect(f.chamadas.filter((c) => c.url.includes('anthropic')).length).toBe(antes);
    t += 3 * 60 * 1000; // passou o prazo de molho: o Claude volta a ser tentado
    await gerar(base);
    expect(f.chamadas.filter((c) => c.url.includes('anthropic')).length).toBe(antes + 1);
  });

  it('parâmetro opcional recusado: repete uma vez só com o essencial, sem trocar de modelo', async () => {
    let n = 0;
    const f = fetchFalso({
      claude: () => (++n === 1 ? json({ error: { type: 'invalid_request_error', message: 'thinking.type: Input should be adaptive' } }, 400) : resposta(claudeOk('Oi!'))),
    });
    const r = await gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: f.impl });
    expect(r).toMatchObject({ texto: 'Oi!', trocou: false });
    expect(f.chamadas).toHaveLength(2);
    expect(f.chamadas[0]!.corpo).toHaveProperty('thinking');
    expect(f.chamadas[1]!.corpo).not.toHaveProperty('thinking');
  });

  it('cancelar não vira falha técnica nem aciona a reserva', async () => {
    const ctl = new AbortController();
    ctl.abort();
    const f = fetchFalso({ openai: () => resposta(openaiOk('ok')) });
    const impl = (async (_u: string, init?: RequestInit) => {
      if (init?.signal?.aborted) throw new DOMException('abortado', 'AbortError');
      return resposta(claudeOk('x'));
    }) as unknown as typeof fetch;
    await expect(gerar({ mensagens, modelo: 'claude-haiku-5-5', reserva: '', chaves, fetchImpl: impl, signal: ctl.signal })).rejects.toMatchObject({ tipo: 'cancelado' });
    expect(f.chamadas).toHaveLength(0);
  });
});

describe('reservaEfetiva', () => {
  it('usa o luna como padrão para o Claude, se houver a chave da OpenAI', () => {
    expect(reservaEfetiva('claude-haiku-5-5', '', chaves)).toBe('gpt-6-luna');
    expect(reservaEfetiva('claude-haiku-5-5', '', { anthropic: 'x' })).toBeNull();
  });
  it('reserva do mesmo lado do principal não serve', () => {
    expect(reservaEfetiva('claude-haiku-5-5', 'claude-sonnet-5-5', chaves)).toBeNull();
  });
  it('null desliga', () => {
    expect(reservaEfetiva('claude-haiku-5-5', null, chaves)).toBeNull();
  });
});
