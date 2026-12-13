// Exportar e importar personagem (só na versão do GitHub; sai das lojas).
//
// Formatos que entram: `.pai3.json` (o nosso), Markdown simples, e o cartão do
// SillyTavern (JSON v1, v2, v3 e PNG com o bloco `tEXt` `chara`/`ccv3`).
//
// REGRA: arquivo importado é conteúdo de terceiro. Nada dele é executado nem
// confiado: só os campos conhecidos entram, cada texto é cortado no tamanho
// máximo, a imagem só vale como `data:image/(png|jpeg|webp)`, e o resultado
// passa pela moderação de texto antes de virar personagem.

import { lerObjetoJson, texto } from '../ai/json';
import { cleanGenres } from './genres';
import { completarPersonagem, type CharacterVoice, type ComecoDoRelacionamento, type Fase, type Personagem, type TipoDeHistoria, type TopicoDeLore } from '../dados/tipos';
import type { Achado } from '../moderacao/palavras';
import { fichaDoPersonagem, fichaVazia, limparFicha, moderarFicha, type Ficha } from './ficha';
import { normalizar } from './memoria';

export const FORMATO = 'persona-ai-3';
export const VERSAO_DO_FORMATO = 1;
export const TAMANHO_MAXIMO_DO_ARQUIVO = 12 * 1024 * 1024;

export class ErroDeArquivo extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroDeArquivo';
  }
}

export interface Importado {
  ficha: Ficha;
  /** O que o arquivo trouxe mas foi ignorado, ou mudou no caminho (a tela avisa). */
  avisos: string[];
  /** Campos barrados pela moderação de texto. Com algum, a importação não segue. */
  bloqueios: Achado[];
  /** De onde veio: serve para a tela dizer "importado de um cartão do SillyTavern". */
  origem: 'pai3' | 'markdown' | 'sillytavern';
}

// ---------- exportar ----------

export function exportarPersonagem(p: Personagem): string {
  // 9.0.0: the likes of the +18 mode stay on the device; they never leave in a shared file.
  const { gostos: _likes, ...ficha } = fichaDoPersonagem(completarPersonagem(p));
  return JSON.stringify({ formato: FORMATO, versao: VERSAO_DO_FORMATO, personagem: ficha }, null, 2);
}

export function nomeDoArquivoExportado(nome: string): string {
  const base = normalizar(nome).replace(/ /g, '-') || 'personagem';
  return `${base}.pai3.json`;
}

// ---------- limpeza de campos vindos de fora ----------

const LIMITES = {
  nome: 40,
  papel: 80,
  genero: 40,
  descricao: 3000,
  personalidade: 3000,
  aparencia: 1500,
  exemplosDeFala: 4000,
  primeiraMensagem: 7000,
  lore: 12000,
  objetivo: 200,
  cartao: 8000,
} as const;

const AVATAR_VALIDO = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const AVATAR_MAXIMO = 4_000_000;

export function avatarSeguro(v: unknown): string | null {
  return typeof v === 'string' && v.length <= AVATAR_MAXIMO && AVATAR_VALIDO.test(v) ? v : null;
}

function tipoDeHistoria(v: unknown): TipoDeHistoria {
  return v === 'romance' || v === 'ficcao' || v === 'outro' ? v : 'romance';
}

function numeroOuNulo(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,3}$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 999 ? Math.round(n) : null;
}

function listaDe(v: unknown, max: number, cada: number): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, cada)).filter(Boolean).slice(0, max) : [];
}

function topicosDe(v: unknown): TopicoDeLore[] {
  if (!Array.isArray(v)) return [];
  const saida: TopicoDeLore[] = [];
  for (const x of v.slice(0, 8)) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const t: TopicoDeLore = { titulo: texto(o.titulo, 60), gatilhos: listaDe(o.gatilhos, 8, 40), texto: texto(o.texto, 600) };
    if (t.titulo && t.texto && t.gatilhos.length) saida.push(t);
  }
  return saida;
}

function fasesDe(v: unknown): Fase[] {
  if (!Array.isArray(v)) return [];
  const saida: Fase[] = [];
  for (const x of v.slice(0, 5)) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const f: Fase = { nome: texto(o.nome, 40), texto: texto(o.texto, 400), expressao: texto(o.expressao, 300), exemplos: texto(o.exemplos, 500), gatilho: texto(o.gatilho, 200) };
    if (f.nome && f.texto) saida.push(f);
  }
  return saida;
}

/** Monta uma ficha só com os campos conhecidos de um objeto qualquer. */
export function fichaDeObjeto(o: Record<string, unknown>): Ficha {
  const base = fichaVazia();
  const rel = o.relacionamento && typeof o.relacionamento === 'object' ? (o.relacionamento as Record<string, unknown>) : {};
  return {
    ...base,
    nome: texto(o.nome, LIMITES.nome),
    papel: texto(o.papel, LIMITES.papel),
    genero: texto(o.genero, LIMITES.genero),
    descricao: texto(o.descricao, LIMITES.descricao),
    personalidade: texto(o.personalidade, LIMITES.personalidade),
    aparencia: texto(o.aparencia, LIMITES.aparencia),
    exemplosDeFala: texto(o.exemplosDeFala, LIMITES.exemplosDeFala),
    primeiraMensagem: texto(o.primeiraMensagem, LIMITES.primeiraMensagem),
    idade: numeroOuNulo(o.idade),
    avatar: avatarSeguro(o.avatar),
    tipoDeHistoria: tipoDeHistoria(o.tipoDeHistoria),
    objetivo: texto(o.objetivo, LIMITES.objetivo),
    cartao: texto(o.cartao, LIMITES.cartao),
    lore: texto(o.lore, LIMITES.lore),
    topicosDeLore: topicosDe(o.topicosDeLore),
    rituais: listaDe(o.rituais, 4, 180),
    arco: listaDe(o.arco, 6, 200),
    fases: fasesDe(o.fases),
    tempoNarrativo: o.tempoNarrativo === true,
    genres: cleanGenres(o.genres),
    ...(typeof o.phoneMessages === 'boolean' ? { phoneMessages: o.phoneMessages } : {}),
    ...voiceOf(o.voice),
    relacionamento: {
      ativo: rel.ativo !== false,
      visivel: rel.visivel === true,
      rivalidade: rel.rivalidade === true,
      ...(['namorando', 'noivos', 'casados'].includes(String(rel.comeco)) ? { comeco: rel.comeco as ComecoDoRelacionamento } : {}),
    },
  };
}

/** 7.0.0: the character's voice from a file: only short text fields, nothing else. */
function voiceOf(v: unknown): { voice?: CharacterVoice } {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const out: CharacterVoice = {};
  for (const [k, max] of [['local', 8], ['openai', 20], ['style', 200], ['elevenlabs', 64], ['elevenlabsName', 80], ['sistema', 120]] as const) {
    const s = typeof o[k] === 'string' ? (o[k] as string).trim().slice(0, max) : '';
    if (s) out[k] = s;
  }
  return Object.keys(out).length ? { voice: out } : {};
}

function finalizar(ficha: Ficha, avisos: string[], origem: Importado['origem']): Importado {
  const limpa = limparFicha(ficha);
  if (!limpa.nome) throw new ErroDeArquivo('O arquivo não tem o nome do personagem.');
  return { ficha: limpa, avisos, bloqueios: moderarFicha(limpa), origem };
}

// ---------- .pai3.json ----------

export function lerPai3(dados: Record<string, unknown>): Importado {
  if (dados.formato !== FORMATO) throw new ErroDeArquivo('Este arquivo não é de um personagem do P.AI 3.');
  const v = typeof dados.versao === 'number' ? dados.versao : 0;
  if (v < 1 || v > VERSAO_DO_FORMATO) throw new ErroDeArquivo('Este arquivo é de uma versão do P.AI 3 que este app não conhece.');
  const p = dados.personagem;
  if (!p || typeof p !== 'object') throw new ErroDeArquivo('O arquivo está sem o personagem.');
  return finalizar(fichaDeObjeto(p as Record<string, unknown>), [], 'pai3');
}

// ---------- Markdown ----------

const SECOES: Record<string, keyof typeof LIMITES> = {
  descricao: 'descricao',
  personalidade: 'personalidade',
  aparencia: 'aparencia',
  'exemplos de fala': 'exemplosDeFala',
  exemplos: 'exemplosDeFala',
  'primeira mensagem': 'primeiraMensagem',
  lore: 'lore',
};

export function lerMarkdown(conteudo: string): Importado {
  const linhas = conteudo.replace(/\r\n?/g, '\n').split('\n');
  const o: Record<string, unknown> = {};
  let secao: string | null = null;
  const corpo: Record<string, string[]> = {};
  for (const linha of linhas) {
    const h1 = /^#\s+(.+)$/.exec(linha);
    const h2 = /^##\s+(.+)$/.exec(linha);
    if (h2) {
      secao = SECOES[normalizar(h2[1]!)] ?? null;
      if (secao) corpo[secao] = [];
      continue;
    }
    if (h1 && !o.nome) {
      o.nome = h1[1]!.trim();
      continue;
    }
    if (secao) {
      corpo[secao]!.push(linha);
      continue;
    }
    const kv = /^([^:#]{2,24}):\s*(.+)$/.exec(linha);
    if (!kv) continue;
    const chave = normalizar(kv[1]!);
    const valor = kv[2]!.trim();
    if (chave === 'papel') o.papel = valor;
    else if (chave === 'idade') o.idade = valor;
    else if (chave === 'genero') o.genero = valor;
    else if (chave === 'objetivo') o.objetivo = valor;
    else if (chave === 'tipo' || chave === 'tipo de historia') {
      const n = normalizar(valor);
      o.tipoDeHistoria = n.startsWith('rom') ? 'romance' : n.startsWith('fic') ? 'ficcao' : 'outro';
    } else if (chave === 'nome' && !o.nome) o.nome = valor;
  }
  for (const [k, v] of Object.entries(corpo)) o[k] = v.join('\n').trim();
  return finalizar(fichaDeObjeto(o), [], 'markdown');
}

// ---------- cartão do SillyTavern ----------

/** {{char}} e <BOT> viram {char}; {{user}} e <USER> viram {user}. */
export function trocarMarcadores(s: string): string {
  return s
    .replace(/\{\{\s*char\s*\}\}|<BOT>/gi, '{char}')
    .replace(/\{\{\s*user\s*\}\}|<USER>/gi, '{user}')
    .replace(/<START>/gi, '');
}

export function lerSillyTavern(dados: Record<string, unknown>): Importado {
  const avisos: string[] = [];
  const dentro = dados.data && typeof dados.data === 'object' ? (dados.data as Record<string, unknown>) : dados;
  const t = (k: string, max: number) => trocarMarcadores(texto(dentro[k], max));
  const cenario = t('scenario', 1200);
  const descricao = [t('description', 2400), cenario && `Cenário: ${cenario}`].filter(Boolean).join('\n\n');

  const topicos: TopicoDeLore[] = [];
  let lore = '';
  const livro = dentro.character_book && typeof dentro.character_book === 'object' ? (dentro.character_book as Record<string, unknown>) : null;
  const entradas = Array.isArray(livro?.entries) ? (livro.entries as unknown[]) : [];
  for (const e of entradas) {
    if (!e || typeof e !== 'object') continue;
    const o = e as Record<string, unknown>;
    if (o.enabled === false) continue;
    const conteudo = trocarMarcadores(texto(o.content, 600));
    const gatilhos = listaDe(o.keys, 6, 40).map((g) => g.toLowerCase());
    if (!conteudo) continue;
    if (gatilhos.length && topicos.length < 8) topicos.push({ titulo: texto(o.comment, 60) || gatilhos[0]!, gatilhos, texto: conteudo });
    else lore += `${conteudo}\n\n`;
  }
  if (entradas.length > topicos.length) avisos.push('Algumas entradas do livro de lore do cartão ficaram de fora (limite de 8 tópicos).');
  const alternativas = Array.isArray(dentro.alternate_greetings) ? dentro.alternate_greetings.length : 0;
  if (alternativas) avisos.push('As saudações alternativas do cartão foram ignoradas.');
  if (texto(dentro.system_prompt, 10)) avisos.push('O "system prompt" do cartão foi ignorado: o P.AI 3 usa as próprias regras.');

  const ficha: Ficha = {
    ...fichaVazia(),
    nome: texto(dentro.name, LIMITES.nome),
    descricao: descricao.slice(0, LIMITES.descricao),
    personalidade: t('personality', LIMITES.personalidade),
    exemplosDeFala: t('mes_example', LIMITES.exemplosDeFala),
    primeiraMensagem: t('first_mes', LIMITES.primeiraMensagem),
    lore: lore.trim().slice(0, LIMITES.lore),
    topicosDeLore: topicos,
    tipoDeHistoria: 'ficcao',
  };
  return finalizar(ficha, avisos, 'sillytavern');
}

// ---------- PNG com cartão ----------

const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function ehPng(bytes: Uint8Array): boolean {
  return bytes.length > 8 && ASSINATURA_PNG.every((b, i) => bytes[i] === b);
}

function base64ParaTexto(b64: string): string {
  const binario = atob(b64.replace(/\s+/g, ''));
  const bytes = Uint8Array.from(binario, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

/** O JSON que o PNG carrega no bloco `tEXt` `ccv3` (preferido) ou `chara`. `null` se não houver. */
export function extrairCartaoDoPng(bytes: Uint8Array): Record<string, unknown> | null {
  if (!ehPng(bytes)) return null;
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const achados: Record<string, string> = {};
  let i = 8;
  while (i + 12 <= bytes.length) {
    const tam = vista.getUint32(i);
    const tipo = String.fromCharCode(bytes[i + 4]!, bytes[i + 5]!, bytes[i + 6]!, bytes[i + 7]!);
    const ini = i + 8;
    const fim = ini + tam;
    if (fim > bytes.length) break;
    if (tipo === 'tEXt') {
      const zero = bytes.indexOf(0, ini);
      if (zero > ini && zero < fim) {
        const chave = new TextDecoder('latin1').decode(bytes.subarray(ini, zero));
        if (chave === 'chara' || chave === 'ccv3') achados[chave] = new TextDecoder('latin1').decode(bytes.subarray(zero + 1, fim));
      }
    }
    if (tipo === 'IEND') break;
    i = fim + 4;
  }
  const b64 = achados.ccv3 ?? achados.chara;
  if (!b64) return null;
  try {
    return lerObjetoJson(base64ParaTexto(b64));
  } catch {
    return null;
  }
}

export function bytesParaDataUrl(bytes: Uint8Array, mime: string): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

// ---------- ponto de entrada ----------

/**
 * Lê um arquivo de personagem de qualquer formato aceito.
 * Lança `ErroDeArquivo` com frase para o usuário quando não dá.
 */
export function importarArquivo(nome: string, bytes: Uint8Array): Importado {
  if (bytes.length === 0) throw new ErroDeArquivo('O arquivo está vazio.');
  if (bytes.length > TAMANHO_MAXIMO_DO_ARQUIVO) throw new ErroDeArquivo('O arquivo é grande demais (o limite é 12 MB).');

  if (ehPng(bytes)) {
    const cartao = extrairCartaoDoPng(bytes);
    if (!cartao) throw new ErroDeArquivo('Este PNG não tem um personagem dentro (não achei o bloco do cartão).');
    const r = lerSillyTavern(cartao);
    r.ficha.avatar = avatarSeguro(bytesParaDataUrl(bytes, 'image/png'));
    return r;
  }

  const conteudo = new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '');
  const inicio = conteudo.trimStart();
  if (inicio.startsWith('{')) {
    const dados = lerObjetoJson(conteudo);
    if (!dados) throw new ErroDeArquivo('Não consegui ler o JSON deste arquivo.');
    if (dados.formato === FORMATO) return lerPai3(dados);
    if (typeof dados.name === 'string' || (dados.data && typeof dados.data === 'object')) return lerSillyTavern(dados);
    throw new ErroDeArquivo('Este JSON não parece ser um personagem (nem do P.AI 3 nem um cartão do SillyTavern).');
  }
  if (/\.(md|markdown|txt)$/i.test(nome) || /^#\s+\S/.test(inicio)) return lerMarkdown(conteudo);
  throw new ErroDeArquivo('Não reconheci o formato. Use .pai3.json, .png de cartão, .json do SillyTavern ou Markdown.');
}
