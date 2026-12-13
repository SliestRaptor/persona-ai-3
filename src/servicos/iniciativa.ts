// Quando a personagem fala primeiro. Sem notificação push: só acontece com o app
// aberto, e nunca em cima de uma fala do usuário que ainda não foi respondida.
//
// Dois jeitos:
// - "volta": o usuário abre a conversa depois de umas horas parada;
// - "cutucada": a conversa esfriou com o app aberto e a personagem puxa assunto, uma vez só.
//   Since 1.5.4 it waits 10 minutes (a long reply takes a while to write), never fires while she
//   is waiting for an answer to a question, and happens at most once every half hour.
// Since 6.7.1, when the person deletes one of these messages she does not write it again: the
// conversation state remembers the message it came after (`declinedAfterId`), and neither kind fires
// until there is a new message.

import type { PapelNaConversa } from '../dados/tipos';

export const HORA = 3_600_000;
export const PARADA_DA_VOLTA = 3 * HORA;
export const INTERVALO_DA_VOLTA = 6 * HORA;
export const ESPERA_DA_CUTUCADA = 10 * 60_000;
/** At most one nudge in this span, however the conversation goes. */
export const NUDGE_COOLDOWN = 30 * 60_000;

/** 9.0.0: 'abertura' is the first message of a +18 conversation, written by the character. */
export type TipoDeIniciativa = 'volta' | 'cutucada' | 'ligacao' | 'abertura';

export interface UltimaFala {
  id?: number;
  papel: PapelNaConversa;
  criadoEm: number;
  iniciativa?: boolean;
  /** Her message ends asking something: she is waiting for the answer, not for a new topic. */
  asked?: boolean;
}

export interface EntradaDaVolta {
  agora: number;
  atualizadaEm: number;
  /** Quando a personagem tomou iniciativa pela última vez (0 = nunca). */
  iniciativaEm: number;
  /** As falas da conversa, em ordem. */
  falas: UltimaFala[];
  /** The message a deleted initiative came after (0 or missing = none). */
  declinedAfterId?: number;
}

/** The person deleted her initiative after this same last message: she keeps quiet. */
function declined(last: UltimaFala, declinedAfterId: number | undefined): boolean {
  return !!declinedAfterId && last.id === declinedAfterId;
}

export function deveTomarIniciativa(e: EntradaDaVolta): boolean {
  const ultima = e.falas.at(-1);
  if (!ultima || ultima.papel === 'usuario') return false;
  if (declined(ultima, e.declinedAfterId)) return false;
  if (ultima.iniciativa) return false; // já falou sozinha e ninguém respondeu: não insiste
  if (!e.falas.some((f) => f.papel === 'usuario')) return false; // a conversa ainda nem começou
  if (e.agora - e.atualizadaEm < PARADA_DA_VOLTA) return false;
  if (e.iniciativaEm && e.agora - e.iniciativaEm < INTERVALO_DA_VOLTA) return false;
  return true;
}

export interface EntradaDaCutucada {
  agora: number;
  falas: UltimaFala[];
  abaVisivel: boolean;
  /** Tem como responder (chave configurada ou simulação). */
  podeResponder: boolean;
  gerando: boolean;
  /** O usuário tem algo escrito no campo. */
  digitando: boolean;
  /** When she last spoke on her own (0 or missing = never); it survives a deleted message. */
  iniciativaEm?: number;
  /** The message a deleted initiative came after (0 or missing = none). */
  declinedAfterId?: number;
}

export function deveCutucar(e: EntradaDaCutucada): boolean {
  if (!e.abaVisivel || !e.podeResponder || e.gerando || e.digitando) return false;
  const ultima = e.falas.at(-1);
  const anterior = e.falas.at(-2);
  // Só depois de ela ter respondido ao usuário, e uma vez: a cutucada vira "iniciativa" e fecha a porta.
  if (!ultima || ultima.papel !== 'personagem' || ultima.iniciativa) return false;
  if (!anterior || anterior.papel !== 'usuario') return false;
  if (ultima.asked) return false;
  if (declined(ultima, e.declinedAfterId)) return false;
  if (e.iniciativaEm && e.agora - e.iniciativaEm < NUDGE_COOLDOWN) return false;
  if (e.falas.some((f) => f.iniciativa && e.agora - f.criadoEm < NUDGE_COOLDOWN)) return false;
  return e.agora - ultima.criadoEm >= ESPERA_DA_CUTUCADA;
}

/** "algumas horas", "um dia", "alguns dias": o quanto o usuário ficou longe, para a personagem sentir. */
export function descreverAusencia(ms: number): string {
  const horas = ms / HORA;
  if (horas < 6) return 'algumas horas';
  if (horas < 20) return 'boa parte do dia';
  if (horas < 36) return 'um dia';
  if (horas < 24 * 7) return 'alguns dias';
  return 'mais de uma semana';
}
