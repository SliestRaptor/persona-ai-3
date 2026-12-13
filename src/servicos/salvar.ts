// Criar ou atualizar um personagem a partir da ficha do Editor.
//
// Ordem importante: o personagem é SALVO primeiro, sem esperar a IA. O pacote de
// criação (cartão, tópicos, rituais, passos do arco) vem depois, e se falhar
// (sem rede, sem crédito, resposta torta) o personagem já existe e o Editor
// oferece "gerar o que falta". O que a IA escreve passa pela moderação antes de entrar.

import { completarPersonagem, type Personagem } from '../dados/tipos';
import { listarPersonagens, salvarPersonagem } from '../dados/repositorio';
import { moderarCampos, type Achado } from '../moderacao/palavras';
import type { OpcoesDeCriacao } from './campos';
import { aplicarPacote, cartaoDesatualizado, gerarPacote, pedidosDaFicha, algumPedido, type PackageProgress, type ResultadoDoPacote } from './criacao';
import { camposParaModerar, limparFicha, moderarFicha, nomeLivre, pendenciasDaFicha, type Ficha } from './ficha';

/** A ficha não pode ser salva ainda (falta algo ou a moderação barrou). */
export class FichaRecusada extends Error {
  constructor(
    readonly pendencias: string[],
    readonly achados: Achado[],
  ) {
    super(pendencias[0] ?? 'A ficha tem texto que o app não aceita.');
    this.name = 'FichaRecusada';
  }
}

/** "saving": writing to the device; "ai": saved, and the AI is writing what the sheet lacks. */
export type SavePhase = 'saving' | 'ai';

export interface EntradaDoSalvar {
  ficha: Ficha;
  /** null = personagem novo. */
  id: number | null;
  /** A ficha como estava salva (só na edição): serve para saber se o cartão envelheceu. */
  original: Ficha | null;
  /** Sem opções de IA (sem chave), o pacote não é gerado. */
  ia: OpcoesDeCriacao | null;
  agora?: () => number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  /** 4.7.1: called when the AI part starts, with what it will write ("resumo do personagem"...). */
  onPhase?: (phase: SavePhase, items: string[]) => void;
  /** 4.8.0: how far the AI is, while it writes. */
  onProgress?: (p: PackageProgress) => void;
  /**
   * 4.8.0, the "Criar o resumo" box: true makes a new summary (even over an up-to-date one), false
   * never asks for one (an outdated summary is still dropped, so the chat reads the fields).
   * Left out: the old behavior (a summary only when there is none).
   */
  resumo?: boolean;
  /**
   * 5.0.0, the "Criar exemplos de fala" box: true has the AI write about ten examples from the
   * summary (replacing what was there); false or left out never asks for them.
   */
  falas?: boolean;
}

export interface ResultadoDoSalvar {
  personagem: Personagem;
  /** O que a IA não gerou (a tela avisa e oferece "gerar o que falta"). */
  faltou: string[];
  /** Mensagem de erro da geração, se ela falhou por inteiro. */
  erroDoPacote: string | null;
  /** O nome mudou para não repetir ("Lia (2)"). */
  nomeAjustado: boolean;
}

export async function salvarFicha(e: EntradaDoSalvar): Promise<ResultadoDoSalvar> {
  let limpa = limparFicha(e.ficha);
  const pendencias = pendenciasDaFicha(limpa);
  const achados = moderarFicha(limpa);
  if (pendencias.length || achados.length) throw new FichaRecusada(pendencias, achados);

  // Mudou algo que o cartão resume, e a pessoa não mexeu no cartão à mão: recompila.
  if (e.original && limpa.cartao === e.original.cartao.trim() && cartaoDesatualizado(e.original, limpa)) {
    limpa = { ...limpa, cartao: '' };
  }

  if (e.resumo === true) limpa = { ...limpa, cartao: '' };
  if (e.falas === true) limpa = { ...limpa, exemplosDeFala: '' };

  const outros = (await listarPersonagens(true)).filter((p) => p.id !== e.id).map((p) => p.nome);
  const nome = nomeLivre(limpa.nome, outros);
  limpa = { ...limpa, nome };

  const base = e.original ? await baseDaEdicao(e.id) : null;
  let personagem: Personagem = completarPersonagem({
    ...limpa,
    origem: base?.origem ?? 'usuario',
    criadoEm: base?.criadoEm ?? (e.agora ?? Date.now)(),
    ...(e.id != null ? { id: e.id } : {}),
  });
  personagem.id = await salvarPersonagem(personagem);

  const pedidos = pedidosDaFicha(limpa);
  if (e.resumo === false) pedidos.cartao = false;
  // Speech examples only when the box asks, and only for a sheet that says who the character is.
  pedidos.falas = e.falas === true && !!(limpa.descricao.trim() || limpa.personalidade.trim() || limpa.cartao.trim());
  if (!e.ia || !algumPedido(pedidos)) {
    const faltou = !e.ia ? faltasSemIA(pedidos) : [];
    return { personagem, faltou, erroDoPacote: null, nomeAjustado: nome !== e.ficha.nome.trim() };
  }

  e.onPhase?.('ai', faltasSemIA(pedidos));
  const pacote = await gerarPacote(limpa, pedidos, e.ia, { fetchImpl: e.fetchImpl, signal: e.signal, onProgress: e.onProgress });
  const aplicada = aplicarPacote(limpa, pacote);
  if (moderarCampos(camposParaModerar(aplicada)).length > 0) {
    // A IA escreveu algo que o app não aceita: descarta tudo o que veio dela.
    return { personagem, faltou: faltasSemIA(pedidos), erroDoPacote: 'A IA escreveu algo que o app não aceita, então descartei. Tente gerar de novo.', nomeAjustado: nome !== e.ficha.nome.trim() };
  }
  personagem = completarPersonagem({ ...personagem, ...aplicada, id: personagem.id, origem: personagem.origem, criadoEm: personagem.criadoEm });
  await salvarPersonagem(personagem);
  return { personagem, faltou: pacote.faltou, erroDoPacote: pacote.erro, nomeAjustado: nome !== e.ficha.nome.trim() };
}

/** "Gerar o que falta" na edição: só roda o pacote sobre o personagem já salvo. */
export async function gerarOQueFalta(
  personagem: Personagem,
  ia: OpcoesDeCriacao,
  dep: { fetchImpl?: typeof fetch; signal?: AbortSignal; onProgress?: (p: PackageProgress) => void } = {},
): Promise<{ personagem: Personagem; pacote: ResultadoDoPacote; descartado: boolean }> {
  const { id: _i, origem: _o, criadoEm: _c, ...ficha } = personagem;
  const pedidos = pedidosDaFicha(ficha);
  const pacote = await gerarPacote(ficha, pedidos, ia, dep);
  const aplicada = aplicarPacote(ficha, pacote);
  if (moderarCampos(camposParaModerar(aplicada)).length > 0) return { personagem, pacote, descartado: true };
  const novo = completarPersonagem({ ...personagem, ...aplicada, id: personagem.id, origem: personagem.origem, criadoEm: personagem.criadoEm });
  await salvarPersonagem(novo);
  return { personagem: novo, pacote, descartado: false };
}

async function baseDaEdicao(id: number | null): Promise<Personagem | null> {
  if (id == null) return null;
  return (await listarPersonagens(true)).find((p) => p.id === id) ?? null;
}

function faltasSemIA(p: { cartao: boolean; lore: boolean; rituais: boolean; arco: boolean; falas?: boolean }): string[] {
  return [p.cartao && 'resumo do personagem', p.falas && 'exemplos de fala', p.lore && 'tópicos de lore', p.rituais && 'rituais', p.arco && 'passos do objetivo'].filter((x): x is string => !!x);
}
