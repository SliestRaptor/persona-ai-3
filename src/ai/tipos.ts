// Tipos compartilhados da camada de IA.

export type PapelMensagem = 'system' | 'user' | 'assistant';

/** Mensagem no formato que o app monta (o mesmo da OpenAI). Cada casa converte na saída. */
export interface MensagemIA {
  role: PapelMensagem;
  content: string;
  /** Imagem anexada (só a checagem de foto usa); vai como bloco de imagem em cada casa. */
  imagem?: ImagemIA;
  /** Prompt cache point (3.0.0): everything up to and including this message is cached on the Claude side. */
  cache?: boolean;
}

export interface ImagemIA {
  tipo: 'image/jpeg' | 'image/png' | 'image/webp';
  /** Conteúdo em base64, sem o prefixo `data:`. */
  base64: string;
}

/** 6.0.0: 'local' is the model running on the device (no key, no network). */
export type Lado = 'claude' | 'openai' | 'local';

export interface Chaves {
  anthropic?: string;
  openai?: string;
}

export interface Uso {
  /** Every input token, cached or not. */
  entrada: number;
  saida: number;
  /** Input tokens read from the prompt cache (cheaper) and written to it (a bit dearer). */
  cacheRead?: number;
  cacheWrite?: number;
}

export interface RespostaIA {
  texto: string;
  /** Por que a geração parou (`end_turn`, `max_tokens`, `refusal`...), como a casa informou. */
  motivo: string;
  uso: Uso | null;
}

export type TipoErro =
  | 'rede'
  | 'timeout'
  | 'servidor'
  | 'limite'
  | 'credito'
  | 'vazio'
  | 'chave'
  | 'pedido'
  | 'modelo'
  | 'recusa'
  | 'cancelado'
  | 'sem-chave';

/**
 * Erro da camada de IA. `tecnica` diz se vale trocar de modelo: só falha que não
 * é culpa do pedido (rede, servidor, limite, crédito, resposta vazia). Chave
 * recusada, pedido inválido e recusa de conteúdo NUNCA trocam de modelo.
 */
export class ErroIA extends Error {
  readonly tipo: TipoErro;
  readonly status: number | null;
  readonly tecnica: boolean;
  /** Pedido recusado por causa de um parâmetro opcional (dá para repetir mais simples). */
  readonly parametro: boolean;

  constructor(
    tipo: TipoErro,
    mensagem: string,
    opcoes: { status?: number | null; tecnica?: boolean; parametro?: boolean } = {},
  ) {
    super(mensagem);
    this.name = 'ErroIA';
    this.tipo = tipo;
    this.status = opcoes.status ?? null;
    this.tecnica = opcoes.tecnica ?? false;
    this.parametro = opcoes.parametro ?? false;
  }
}
