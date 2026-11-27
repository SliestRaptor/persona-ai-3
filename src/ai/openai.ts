// Cliente da API de Chat Completions da OpenAI. No P.AI 3 ela é a reserva do
// Claude, mas também pode ser escolhida como modelo principal.

import { ErroIA, type MensagemIA, type RespostaIA, type Uso } from './tipos';
import { parametrosMinimosOpenAI, parametrosOpenAI } from './modelos';
import { erroDeHttp, erroDeLeitura, erroDeRecusa, erroVazio, fetchComPrazo, lerCorpoDeErro } from './erros';

export const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

export function cabecalhos(chave: string): Record<string, string> {
  return { 'content-type': 'application/json', authorization: `Bearer ${chave}` };
}

export function montarPedido(modelo: string, mensagens: MensagemIA[], maxTokens: number, minimo = false): Record<string, unknown> {
  return {
    model: modelo,
    messages: mensagens
      .filter((m) => m.content.trim() || m.imagem)
      .map((m) =>
        m.imagem
          ? {
              role: m.role,
              content: [
                { type: 'image_url', image_url: { url: `data:${m.imagem.tipo};base64,${m.imagem.base64}` } },
                ...(m.content.trim() ? [{ type: 'text', text: m.content }] : []),
              ],
            }
          : { role: m.role, content: m.content },
      ),
    stream: true,
    // Sem isto a resposta em streaming não traz o uso de tokens.
    stream_options: { include_usage: true },
    ...(minimo ? parametrosMinimosOpenAI(maxTokens) : parametrosOpenAI(maxTokens)),
  };
}

interface QuadroStream {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } | null;
  error?: { message?: string };
}

export async function lerStream(resp: Response, onTexto?: (parcial: string) => void): Promise<RespostaIA> {
  if (!resp.body) throw erroVazio('openai');
  const leitor = resp.body.getReader();
  const decodificador = new TextDecoder();
  let texto = '';
  let buffer = '';
  let motivo = '';
  let uso: Uso | null = null;

  const processar = (linha: string) => {
    if (!linha.startsWith('data:')) return;
    const bruto = linha.slice(5).trim();
    if (!bruto || bruto === '[DONE]') return;
    let q: QuadroStream;
    try {
      q = JSON.parse(bruto) as QuadroStream;
    } catch {
      console.warn('[openai] linha do stream ilegível:', bruto.slice(0, 120));
      return;
    }
    if (q.error) throw new ErroIA('servidor', `A OpenAI parou no meio da resposta: ${q.error.message ?? 'erro'}.`, { tecnica: true });
    const escolha = q.choices?.[0];
    const pedaco = escolha?.delta?.content;
    if (pedaco) {
      texto += pedaco;
      onTexto?.(texto);
    }
    if (escolha?.finish_reason) motivo = escolha.finish_reason;
    // O último quadro vem sem `choices` e só com o uso.
    // OpenAI caches a stable prompt start on its own; the layers of prompt.ts keep it stable.
    if (q.usage) uso = { entrada: q.usage.prompt_tokens ?? 0, saida: q.usage.completion_tokens ?? 0, cacheRead: q.usage.prompt_tokens_details?.cached_tokens ?? 0 };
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
  return { texto, motivo, uso };
}

interface PedidoOpenAI {
  chave: string;
  modelo: string;
  mensagens: MensagemIA[];
  maxTokens: number;
  onTexto?: (parcial: string) => void;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

async function pedir(p: PedidoOpenAI, minimo: boolean): Promise<RespostaIA> {
  const corpo = JSON.stringify(montarPedido(p.modelo, p.mensagens, p.maxTokens, minimo));
  const resp = await fetchComPrazo(OPENAI_URL, { method: 'POST', headers: cabecalhos(p.chave), body: corpo }, { nome: 'OpenAI', lado: 'openai', signal: p.signal, fetchImpl: p.fetchImpl });
  if (!resp.ok) {
    const erro = await lerCorpoDeErro(resp);
    throw erroDeHttp('openai', resp.status, erro);
  }
  let r: RespostaIA;
  try {
    r = await lerStream(resp, p.onTexto);
  } catch (e) {
    throw erroDeLeitura('openai', e, p.signal);
  }
  if (r.motivo === 'content_filter') throw erroDeRecusa('openai');
  if (!r.texto.trim()) throw erroVazio('openai');
  return r;
}

/** Chama a OpenAI; se ela recusar um parâmetro opcional (esforço de raciocínio), repete uma vez só com o essencial. */
export async function chamarOpenAI(p: PedidoOpenAI): Promise<RespostaIA> {
  try {
    return await pedir(p, false);
  } catch (e) {
    if (e instanceof ErroIA && e.parametro) {
      console.warn('[openai] pedido recusado por parâmetro opcional, repetindo só com o essencial:', e.message);
      return await pedir(p, true);
    }
    throw e;
  }
}
