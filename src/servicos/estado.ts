// O bloco [ESTADO]{...}[/ESTADO] que a IA escreve no fim de cada resposta vira o
// estado escondido da conversa (local, clima, hora, estágio do relacionamento).
//
// Regras:
// - a leitura é tolerante (vírgula sobrando, bloco cortado) e nunca derruba nada;
// - bloco esquecido ou ilegível não repete a chamada: o estado só não muda;
// - o app nunca confia no número do modelo: ele devolve a direção e o código
//   anda no máximo um estágio.

import { lerObjetoJson, texto } from '../ai/json';
import type { EstadoDaConversa, Personagem } from '../dados/tipos';
import { readSceneTags, type SceneTags } from './backdrop';
import { conjuntoDe, estagiosDe, indiceDoEstagio, lerDirecao, moverEstagio, type Direcao } from './relacionamento';

export interface EstadoDaIA {
  local: string;
  clima: string;
  hora: string;
  dia: number | null;
  relacao: Direcao;
  motivo: string;
  /** Usados a partir da 1.1.0 (fases e arcos). */
  faseEvento: string;
  arcoBeat: string;
  /** Tags for the dynamic background (1.6.0). */
  scene: SceneTags;
}

const MAX_CURTO = 80;
const HORA = /^([01]?\d|2[0-3])[:h]([0-5]\d)$/;

/** "9:05", "21h30" e "21:30" viram "HH:MM"; qualquer outra coisa vira vazio. */
export function normalizarHora(valor: unknown): string {
  const m = HORA.exec(texto(valor, 10));
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : '';
}

/** Lê o miolo do bloco. `null` quando não veio nada legível. */
export function lerEstadoDaIA(bruto: string | null): EstadoDaIA | null {
  if (!bruto) return null;
  const o = lerObjetoJson(bruto);
  if (!o) return null;
  const dia = typeof o.dia === 'number' && Number.isInteger(o.dia) ? o.dia : null;
  return {
    local: texto(o.local, MAX_CURTO),
    clima: texto(o.clima, MAX_CURTO),
    hora: normalizarHora(o.hora),
    dia,
    relacao: lerDirecao(o.relacao),
    motivo: texto(o.motivo, 140),
    faseEvento: texto(o.fase_evento, 60),
    arcoBeat: texto(o.arco_beat, 160),
    scene: readSceneTags(o),
  };
}

export interface ResultadoDoEstado {
  estado: EstadoDaConversa;
  /** O que aconteceu com o estágio: 1 subiu, -1 desceu, 0 igual. */
  passo: -1 | 0 | 1;
  faseEvento: string;
  arcoBeat: string;
}

/** 6.8.1: replies a relationship stage lasts at least before it can climb again. */
export const MIN_REPLIES_PER_STAGE = 6;

/** Aplica o que a IA leu ao estado anterior e devolve o novo (o anterior não é alterado). */
export function aplicarEstadoDaIA(anterior: EstadoDaConversa, p: Pick<Personagem, 'tipoDeHistoria' | 'relacionamento' | 'tempoNarrativo'>, lido: EstadoDaIA | null): ResultadoDoEstado {
  const estado: EstadoDaConversa = { ...anterior, consequenciasUsadas: [...anterior.consequenciasUsadas], respostas: anterior.respostas + 1 };
  let passo: -1 | 0 | 1 = 0;
  if (!lido) return { estado, passo, faseEvento: '', arcoBeat: '' };

  if (lido.local) estado.local = lido.local;
  if (lido.clima) estado.clima = lido.clima;
  // An empty or unknown tag keeps the previous one: the background never flickers back to neutral.
  if (lido.scene?.ambient) estado.sceneAmbient = lido.scene.ambient;
  if (lido.scene?.light) estado.sceneLight = lido.scene.light;
  if (lido.scene?.mood) estado.sceneMood = lido.scene.mood;
  if (lido.scene?.effect) estado.sceneEffect = lido.scene.effect;

  if (p.tempoNarrativo) {
    if (lido.hora) estado.hora = lido.hora;
    if (lido.dia != null && lido.dia >= anterior.dia && lido.dia <= anterior.dia + 30) estado.dia = lido.dia;
  }

  if (p.relacionamento.ativo) {
    // 7.4.0: the stage always on the character's own list (a couple starts at "Apaixonados").
    const base = indiceDoEstagio(p, anterior);
    estado.estagio = base;
    estado.estagioConjunto = conjuntoDe(p);
    if (lido.relacao !== 'igual') {
      const total = estagiosDe(p).length;
      // 6.8.1: climbing needs a few replies in the stage first, so one friendly line does not jump the
      // story ahead (the AI used to mark "subiu" on the first reply). Going back can happen any time.
      const tooSoon = lido.relacao === 'subiu' && estado.respostas - (anterior.estagioDesde ?? 0) < MIN_REPLIES_PER_STAGE;
      const novo = tooSoon ? base : moverEstagio(base, lido.relacao, total);
      if (novo !== base) {
        estado.estagio = novo;
        estado.motivoDoEstagio = lido.motivo;
        estado.estagioDesde = estado.respostas;
        passo = novo > base ? 1 : -1;
      }
    }
  }
  return { estado, passo, faseEvento: lido.faseEvento, arcoBeat: lido.arcoBeat };
}
