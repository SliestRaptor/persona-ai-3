// Transforma o que a rede e as APIs devolvem em ErroIA, com a decisão já tomada
// de "vale trocar de modelo?" (`tecnica`). Ver a regra em CLAUDE.md, item 3.

import { ErroIA, type Lado } from './tipos';
import { nomeDoLado } from './modelos';

const SINAIS_DE_SEM_CREDITO = [
  'credit balance is too low',
  'insufficient_quota',
  'billing_error',
  'exceeded your current quota',
  'out of credits',
  'insufficient credit',
  'purchase credits',
];

// Parâmetros OPCIONAIS que a API pode recusar. O teto de saída fica de fora: ele vai em qualquer pedido.
const SINAIS_DE_PARAMETRO = ['thinking', 'effort', 'output_config', 'reasoning', 'temperature', 'unsupported parameter'];

interface CorpoDeErro {
  error?: { message?: string; type?: string; code?: string } | string;
}

function textoDoErro(corpo: unknown): string {
  const c = corpo as CorpoDeErro | null;
  if (!c || typeof c !== 'object') return '';
  const e = c.error;
  if (typeof e === 'string') return e;
  if (e && typeof e === 'object') return `${e.code ?? ''} ${e.type ?? ''} ${e.message ?? ''}`.trim();
  return '';
}

/** O texto do erro diz que o crédito ou o limite de gasto da conta acabou? */
export function faltaDeCredito(status: number, corpo: unknown): boolean {
  if (status === 402) return true;
  if (![400, 401, 403, 429].includes(status)) return false;
  const texto = textoDoErro(corpo).toLowerCase();
  return SINAIS_DE_SEM_CREDITO.some((s) => texto.includes(s));
}

/** Erro de uma resposta HTTP que não deu certo. */
export function erroDeHttp(lado: Lado, status: number, corpo: unknown): ErroIA {
  const casa = nomeDoLado(lado);
  const detalhe = textoDoErro(corpo);
  const minusculo = detalhe.toLowerCase();

  if (faltaDeCredito(status, corpo)) {
    return new ErroIA('credito', `A conta da ${casa} está sem crédito.`, { status, tecnica: true });
  }
  if (status === 401 || status === 403) {
    return new ErroIA('chave', `A chave da ${casa} foi recusada. Confira se ela está certa e ativa.`, { status });
  }
  if (status === 404) {
    return new ErroIA('modelo', `A ${casa} não achou esse modelo para a sua chave.`, { status });
  }
  if (status === 408) {
    return new ErroIA('timeout', `A ${casa} demorou demais para responder.`, { status, tecnica: true });
  }
  if (status === 429) {
    return new ErroIA('limite', `A ${casa} pediu para esperar um pouco (limite de uso por minuto).`, { status, tecnica: true });
  }
  if (status >= 500) {
    return new ErroIA('servidor', `A ${casa} está com problema agora (erro ${status}).`, { status, tecnica: true });
  }
  const parametro = status === 400 && SINAIS_DE_PARAMETRO.some((s) => minusculo.includes(s));
  return new ErroIA('pedido', `A ${casa} recusou o pedido${detalhe ? `: ${detalhe}` : ` (erro ${status})`}.`, { status, parametro });
}

/** Erro no meio do streaming (a API manda um evento de erro em vez de cortar). */
export function erroNoStream(lado: Lado, tipo: string | undefined, mensagem: string | undefined): ErroIA {
  const casa = nomeDoLado(lado);
  return new ErroIA('servidor', `A ${casa} parou no meio da resposta${mensagem ? `: ${mensagem}` : tipo ? ` (${tipo})` : ''}.`, {
    tecnica: true,
  });
}

/** Resposta que veio sem nenhum texto visível. */
export function erroVazio(lado: Lado): ErroIA {
  return new ErroIA('vazio', `A ${nomeDoLado(lado)} respondeu sem texto.`, { tecnica: true });
}

/** A casa recusou escrever (filtro de conteúdo). Não troca de modelo. */
export function erroDeRecusa(lado: Lado): ErroIA {
  return new ErroIA('recusa', `A ${nomeDoLado(lado)} recusou escrever essa parte.`);
}

interface OpcoesFetch {
  nome: string;
  lado: Lado;
  prazoMs?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * `fetch` com prazo para a resposta COMEÇAR (cabeçalhos) e com cancelamento do
 * usuário, que continua valendo enquanto o texto chega.
 */
export async function fetchComPrazo(url: string, init: RequestInit, op: OpcoesFetch): Promise<Response> {
  const { nome, lado, prazoMs = 30000, signal, fetchImpl = fetch } = op;
  const controle = new AbortController();
  let estourou = false;
  const aoCancelar = () => controle.abort();
  if (signal) {
    if (signal.aborted) controle.abort();
    else signal.addEventListener('abort', aoCancelar, { once: true });
  }
  const relogio = setTimeout(() => {
    estourou = true;
    controle.abort();
  }, prazoMs);
  try {
    return await fetchImpl(url, { ...init, signal: controle.signal });
  } catch {
    signal?.removeEventListener('abort', aoCancelar);
    if (signal?.aborted) throw new ErroIA('cancelado', 'Cancelado.');
    if (estourou) throw new ErroIA('timeout', `A ${nome} demorou demais para responder.`, { tecnica: true });
    // Do navegador, o erro de saldo da OpenAI chega igual a "sem rede" (a resposta de erro
    // não traz o cabeçalho que libera a leitura), então a mensagem cobre as duas causas.
    const dica = lado === 'openai' ? ' Pode ser internet, falta de saldo ou bloqueio do navegador.' : ' Confira a internet.';
    throw new ErroIA('rede', `Sem conexão com a ${nome}.${dica}`, { tecnica: true });
  } finally {
    clearTimeout(relogio);
  }
}

/** Lê o corpo JSON de uma resposta de erro sem deixar o erro de leitura escapar. */
export async function lerCorpoDeErro(resp: Response): Promise<unknown> {
  try {
    return await resp.json();
  } catch {
    return null;
  }
}

/** Converte o que escapou da leitura do stream (rede caiu, usuário cancelou) em ErroIA. */
export function erroDeLeitura(lado: Lado, erro: unknown, signal?: AbortSignal): ErroIA {
  if (erro instanceof ErroIA) return erro;
  if (signal?.aborted) return new ErroIA('cancelado', 'Cancelado.');
  const casa = nomeDoLado(lado);
  return new ErroIA('rede', `A conexão com a ${casa} caiu no meio da resposta.`, { tecnica: true });
}
