// Cliente da API de Mensagens da Anthropic (Claude).
// Traduzido do `anthropic.js` do P.AI 1 e simplificado: aqui só existe conversa de texto.

import { ErroIA, type MensagemIA, type RespostaIA, type Uso } from './tipos';
import { parametrosClaude, parametrosMinimosClaude } from './modelos';
import { erroDeHttp, erroDeLeitura, erroDeRecusa, erroNoStream, erroVazio, fetchComPrazo, lerCorpoDeErro } from './erros';

export const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
export const ANTHROPIC_VERSAO = '2023-06-01';

// Textos que só existem para a API aceitar o formato.
export const ABERTURA_DA_CONVERSA = '[A conversa começa aqui.]';
export const CONTINUE_DAQUI = '[Continue a partir daqui.]';

export function cabecalhos(chave: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-api-key': chave,
    'anthropic-version': ANTHROPIC_VERSAO,
    // Sem este cabeçalho a Anthropic recusa pedidos vindos de página web.
    'anthropic-dangerous-direct-browser-access': 'true',
  };
}

type CacheControl = { type: 'ephemeral' };
type BlocoClaude =
  | { type: 'text'; text: string; cache_control?: CacheControl }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string }; cache_control?: CacheControl };
type BlocoDeSistema = { type: 'text'; text: string; cache_control?: CacheControl };

/** Prompt cache point, 5-minute life: a chat reply usually comes well within that, and each read renews it. */
const CACHE: CacheControl = { type: 'ephemeral' };

interface MensagemClaude {
  role: 'user' | 'assistant';
  content: string | BlocoClaude[];
}

/**
 * O formato do app (o da OpenAI) vira o do Claude:
 * - mensagens `system` vão para o campo `system`;
 * - vazias somem, e duas seguidas do mesmo papel viram uma;
 * - conversa que começa pela fala do personagem ganha uma abertura do usuário;
 * - conversa que termina na fala do personagem ganha um "continue" (terminar no
 *   assistente é o prefill, que o Claude atual recusa com 400);
 * - mensagem marcada com `cache` vira blocos, com o ponto de cache no último (3.0.0); sem
 *   nenhuma marca, o system continua um texto só, como antes.
 */
export function converterMensagens(mensagens: MensagemIA[]): { system: string | BlocoDeSistema[]; messages: MensagemClaude[] } {
  const sistemas: BlocoDeSistema[] = [];
  const saida: MensagemClaude[] = [];
  for (const m of mensagens) {
    if (m.role === 'system') {
      if (m.content.trim()) sistemas.push({ type: 'text', text: m.content, ...(m.cache ? { cache_control: CACHE } : {}) });
      continue;
    }
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    if (!m.content.trim() && !m.imagem) continue;
    const anterior = saida[saida.length - 1];
    // Blocks only where needed (image, cache point, or merging into a block list): the rest stays plain text.
    if (m.imagem || m.cache || (anterior && anterior.role === role && typeof anterior.content !== 'string')) {
      const blocos: BlocoClaude[] = [];
      if (m.imagem) blocos.push({ type: 'image', source: { type: 'base64', media_type: m.imagem.tipo, data: m.imagem.base64 } });
      if (m.content.trim()) blocos.push({ type: 'text', text: m.content });
      if (m.cache && blocos.length) blocos[blocos.length - 1] = { ...blocos[blocos.length - 1]!, cache_control: CACHE };
      if (anterior && anterior.role === role) {
        const antes: BlocoClaude[] = typeof anterior.content === 'string' ? [{ type: 'text', text: anterior.content }] : anterior.content;
        anterior.content = [...antes, ...blocos];
      } else saida.push({ role, content: blocos });
    } else if (anterior && anterior.role === role) anterior.content = `${anterior.content as string}\n\n${m.content}`;
    else saida.push({ role, content: m.content });
  }
  if (saida.length && saida[0]!.role === 'assistant') saida.unshift({ role: 'user', content: ABERTURA_DA_CONVERSA });
  if (!saida.length || saida[saida.length - 1]!.role === 'assistant') saida.push({ role: 'user', content: CONTINUE_DAQUI });
  const comCache = sistemas.some((b) => b.cache_control);
  return { system: comCache ? sistemas : sistemas.map((b) => b.text).join('\n\n'), messages: saida };
}

export function montarPedido(modelo: string, mensagens: MensagemIA[], maxTokens: number, minimo = false): Record<string, unknown> {
  const { system, messages } = converterMensagens(mensagens);
  const corpo: Record<string, unknown> = {
    model: modelo,
    ...(minimo ? parametrosMinimosClaude(maxTokens) : parametrosClaude(modelo, maxTokens)),
    messages,
    stream: true,
  };
  if (system.length) corpo.system = system;
  return corpo;
}

interface EventoStream {
  type?: string;
  message?: { usage?: Record<string, number> };
  delta?: { type?: string; text?: string; stop_reason?: string };
  usage?: Record<string, number>;
  error?: { type?: string; message?: string };
}

/**
 * Lê o streaming (SSE), chamando `onTexto(textoAteAgora)` a cada pedaço visível.
 * Blocos de pensamento são ignorados. Erro no meio do stream vira ErroIA.
 */
export async function lerStream(resp: Response, onTexto?: (parcial: string) => void): Promise<RespostaIA> {
  if (!resp.body) throw erroVazio('claude');
  const leitor = resp.body.getReader();
  const decodificador = new TextDecoder();
  let texto = '';
  let buffer = '';
  let motivo = '';
  const uso: Record<string, number> = {};

  const processar = (linha: string) => {
    if (!linha.startsWith('data:')) return;
    const bruto = linha.slice(5).trim();
    if (!bruto) return;
    let ev: EventoStream;
    try {
      ev = JSON.parse(bruto) as EventoStream;
    } catch {
      console.warn('[claude] linha do stream ilegível:', bruto.slice(0, 120));
      return;
    }
    if (ev.type === 'message_start') Object.assign(uso, ev.message?.usage ?? {});
    else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
      const pedaco = ev.delta.text ?? '';
      if (pedaco) {
        texto += pedaco;
        onTexto?.(texto);
      }
    } else if (ev.type === 'message_delta') {
      if (ev.delta?.stop_reason) motivo = ev.delta.stop_reason;
      for (const [k, v] of Object.entries(ev.usage ?? {})) if (v != null) uso[k] = v;
    } else if (ev.type === 'error') {
      throw erroNoStream('claude', ev.error?.type, ev.error?.message);
    }
  };

  while (true) {
    const { value, done } = await leitor.read();
    if (done) break;
    buffer += decodificador.decode(value, { stream: true });
    const linhas = buffer.split('\n');
    buffer = linhas.pop() ?? '';
    for (const linha of linhas) processar(linha.replace(/\r$/, ''));
  }
  buffer += decodificador.decode();
  if (buffer.trim()) processar(buffer.trim());

  const total: Uso | null = Object.keys(uso).length
    ? {
        entrada: (uso.input_tokens ?? 0) + (uso.cache_read_input_tokens ?? 0) + (uso.cache_creation_input_tokens ?? 0),
        saida: uso.output_tokens ?? 0,
        cacheRead: uso.cache_read_input_tokens ?? 0,
        cacheWrite: uso.cache_creation_input_tokens ?? 0,
      }
    : null;
  if (total && (total.cacheRead || total.cacheWrite)) {
    console.info(`[claude] cache: ${total.cacheRead} tokens lidos, ${total.cacheWrite} gravados, ${total.entrada - (total.cacheRead ?? 0) - (total.cacheWrite ?? 0)} sem cache`);
  }
  return { texto, motivo, uso: total };
}

interface PedidoClaude {
  chave: string;
  modelo: string;
  mensagens: MensagemIA[];
  maxTokens: number;
  onTexto?: (parcial: string) => void;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

async function pedir(p: PedidoClaude, minimo: boolean): Promise<RespostaIA> {
  const corpo = JSON.stringify(montarPedido(p.modelo, p.mensagens, p.maxTokens, minimo));
  const resp = await fetchComPrazo(ANTHROPIC_URL, { method: 'POST', headers: cabecalhos(p.chave), body: corpo }, { nome: 'Anthropic', lado: 'claude', signal: p.signal, fetchImpl: p.fetchImpl });
  if (!resp.ok) {
    const erro = await lerCorpoDeErro(resp);
    throw erroDeHttp('claude', resp.status, erro);
  }
  let r: RespostaIA;
  try {
    r = await lerStream(resp, p.onTexto);
  } catch (e) {
    throw erroDeLeitura('claude', e, p.signal);
  }
  if (r.motivo === 'refusal') throw erroDeRecusa('claude');
  if (!r.texto.trim()) throw erroVazio('claude');
  return r;
}

/**
 * Chama o Claude. Se a API recusar por causa de um parâmetro opcional (thinking,
 * esforço), repete UMA vez só com o essencial: esses parâmetros nunca foram
 * testados contra a API de verdade, e uma troca de nome do lado deles não pode
 * derrubar o chat inteiro.
 */
export async function chamarClaude(p: PedidoClaude): Promise<RespostaIA> {
  try {
    return await pedir(p, false);
  } catch (e) {
    if (e instanceof ErroIA && e.parametro) {
      console.warn('[claude] pedido recusado por parâmetro opcional, repetindo só com o essencial:', e.message);
      return await pedir(p, true);
    }
    throw e;
  }
}
