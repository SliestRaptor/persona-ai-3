// Marcações que a IA escreve dentro da resposta e que o app interpreta:
//
//   [CELULAR]texto[/CELULAR]        mensagem de celular (balão pontilhado)
//   [SUGESTOES] 1) ... 2) ... [/SUGESTOES]   respostas tocáveis para o usuário
//   [ESTADO]{...}[/ESTADO]          estado da cena (local, clima, relação), só para o app
//
// Os dois blocos ficam sempre no FIM e nunca aparecem na tela. As funções de
// exibição trabalham sobre texto PARCIAL (o streaming chega aos
// pedaços), então escondem também um começo de marcador ainda incompleto
// ("[SUGE") para ele nunca piscar no balão.

import { withoutDashes } from './dashes';

export const ABRE_SUGESTOES = '[SUGESTOES]';
export const FECHA_SUGESTOES = '[/SUGESTOES]';
export const ABRE_ESTADO = '[ESTADO]';
export const FECHA_ESTADO = '[/ESTADO]';

const BLOCOS_DO_FIM = [ABRE_SUGESTOES, ABRE_ESTADO];
export const ABRE_CELULAR = '[CELULAR]';
export const FECHA_CELULAR = '[/CELULAR]';

/** 9.0.0: a photo described in text, sent by phone in the +18 mode (no image is made). */
export const ABRE_FOTO = '[FOTO]';
export const FECHA_FOTO = '[/FOTO]';

export type Parte = { tipo: 'fala' | 'celular' | 'foto'; texto: string };

/** O fim do texto é o começo de `marcador`? Devolve quantos caracteres do fim escondem. */
function caudaDeMarcador(texto: string, marcador: string): number {
  const max = Math.min(texto.length, marcador.length - 1);
  for (let n = max; n > 0; n--) {
    if (marcador.startsWith(texto.slice(-n).toUpperCase())) return n;
  }
  return 0;
}

/** Corta os blocos escondidos do fim (sugestões e estado; inteiros, abertos ou só começados) do texto parcial. */
export function semBlocosEscondidos(texto: string): string {
  const maiusculo = texto.toUpperCase();
  let corte = -1;
  for (const m of BLOCOS_DO_FIM) {
    const i = maiusculo.indexOf(m);
    if (i >= 0 && (corte < 0 || i < corte)) corte = i;
  }
  if (corte >= 0) return texto.slice(0, corte).trimEnd();
  const cauda = Math.max(...BLOCOS_DO_FIM.map((m) => caudaDeMarcador(texto, m)));
  return cauda ? texto.slice(0, -cauda).trimEnd() : texto;
}

/** Nome antigo, mantido porque a tela e os testes ainda o usam. */
export const semSugestoes = semBlocosEscondidos;

/**
 * Divide o texto (parcial ou final) em falas e mensagens de celular.
 * Um [CELULAR] ainda aberto já vale como celular, para o balão certo aparecer
 * enquanto o texto chega. Marcador só começado no fim fica escondido.
 */
export function dividirEmPartes(textoBruto: string): Parte[] {
  let texto = semSugestoes(textoBruto);
  const cauda = Math.max(...[ABRE_CELULAR, FECHA_CELULAR, ABRE_FOTO, FECHA_FOTO].map((m) => caudaDeMarcador(texto, m)));
  if (cauda) texto = texto.slice(0, -cauda);

  const partes: Parte[] = [];
  const acrescentar = (tipo: Parte['tipo'], t: string) => {
    // 4.8.0: no dash on screen, even in lines saved before the rule.
    const limpo = withoutDashes(t.trim());
    if (limpo) partes.push({ tipo, texto: limpo });
  };
  // A photo can come inside a phone message or on its own; either way it gets its own bubble.
  const comFotos = (tipo: 'fala' | 'celular', t: string) => {
    for (const [dentro, pedaco] of cortarEntre(t, ABRE_FOTO, FECHA_FOTO)) acrescentar(dentro ? 'foto' : tipo, pedaco);
  };
  for (const [dentro, pedaco] of cortarEntre(texto, ABRE_CELULAR, FECHA_CELULAR)) comFotos(dentro ? 'celular' : 'fala', pedaco);
  return partes;
}

/** The text cut by one pair of markers: [inside?, piece]. A marker still open counts as inside. */
function cortarEntre(texto: string, abre: string, fecha: string): [boolean, string][] {
  const out: [boolean, string][] = [];
  let resto = texto;
  while (resto.length) {
    const i = resto.toUpperCase().indexOf(abre);
    if (i < 0) {
      out.push([false, resto]);
      break;
    }
    out.push([false, resto.slice(0, i)]);
    const depois = resto.slice(i + abre.length);
    const f = depois.toUpperCase().indexOf(fecha);
    if (f < 0) {
      out.push([true, depois]);
      break;
    }
    out.push([true, depois.slice(0, f)]);
    resto = depois.slice(f + fecha.length);
  }
  return out;
}

const MAX_SUGESTOES = 3;
const MAX_CARACTERES = 90;

function limparSugestao(linha: string): string {
  return linha
    .replace(/^\s*(?:\d+\s*[).:-]|[-*•])\s*/, '')
    .replace(/^["“”']+|["“”']+$/g, '')
    .trim();
}

/**
 * Tira o bloco de sugestões do texto final e devolve as sugestões já limpas
 * (no máximo 3, sem repetição, com tamanho de botão). Bloco sem fechamento
 * (resposta cortada no teto de tokens) também é lido.
 */
export function extrairSugestoes(texto: string): { texto: string; sugestoes: string[] } {
  const i = texto.toUpperCase().indexOf(ABRE_SUGESTOES);
  if (i < 0) return { texto: semBlocosEscondidos(texto), sugestoes: [] };
  const corpo = texto.slice(i + ABRE_SUGESTOES.length);
  const f = corpo.toUpperCase().indexOf(FECHA_SUGESTOES);
  // O bloco acaba no fechamento, ou onde o bloco de estado começa (resposta cortada ou fora de ordem).
  const e = corpo.toUpperCase().indexOf(ABRE_ESTADO);
  const fim = [f, e].filter((x) => x >= 0);
  const dentro = fim.length ? corpo.slice(0, Math.min(...fim)) : corpo;
  const vistas = new Set<string>();
  const sugestoes: string[] = [];
  for (const linha of dentro.split('\n')) {
    const s = limparSugestao(linha);
    if (!s || s.length > MAX_CARACTERES || vistas.has(s.toLowerCase())) continue;
    vistas.add(s.toLowerCase());
    sugestoes.push(s);
    if (sugestoes.length === MAX_SUGESTOES) break;
  }
  return { texto: semBlocosEscondidos(texto), sugestoes };
}

/** O miolo do bloco [ESTADO] (sem os marcadores), ou null se a IA não escreveu. Bloco cortado também vale. */
export function extrairEstadoBruto(texto: string): string | null {
  const maiusculo = texto.toUpperCase();
  const i = maiusculo.indexOf(ABRE_ESTADO);
  if (i < 0) return null;
  const corpo = texto.slice(i + ABRE_ESTADO.length);
  const f = corpo.toUpperCase().indexOf(FECHA_ESTADO);
  const s = corpo.toUpperCase().indexOf(ABRE_SUGESTOES);
  const fim = [f, s].filter((x) => x >= 0);
  return (fim.length ? corpo.slice(0, Math.min(...fim)) : corpo).trim();
}

/** O texto como fica guardado (com o [CELULAR], sem os blocos do fim), as sugestões e o bloco de estado bruto. */
export function textoParaGuardar(textoBruto: string): { texto: string; sugestoes: string[]; estadoBruto: string | null } {
  const { texto, sugestoes } = extrairSugestoes(textoBruto);
  return { texto: withoutDashes(texto), sugestoes, estadoBruto: extrairEstadoBruto(textoBruto) };
}
