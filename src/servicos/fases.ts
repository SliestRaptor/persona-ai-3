// Fases de personalidade: o personagem muda de jeito conforme a história anda. Só a fase
// ATUAL vai ao prompt (as futuras nunca: mostrar é convite para o modelo adiantar a
// história; das passadas só o nome).
//
// Como a fase muda:
// - se a fase tem `gatilho`, depois de um mínimo de respostas nela o prompt oferece o
//   gatilho e a IA marca `"fase_evento":"mudou"` quando ele acontece;
// - se não tem gatilho e a relação está ligada, a fase acompanha o estágio.

import type { EstadoDaConversa, Fase, Personagem } from '../dados/tipos';
import { estagiosDe, indiceDoEstagio } from './relacionamento';

export const MINIMO_NA_FASE = 6;

type SoAsFases = Pick<Personagem, 'fases'>;

export function faseAtual(p: SoAsFases, estado: Pick<EstadoDaConversa, 'fase'>): Fase | null {
  if (!p.fases.length) return null;
  const i = Math.min(Math.max(Number.isInteger(estado.fase) ? estado.fase : 0, 0), p.fases.length - 1);
  return p.fases[i]!;
}

/** Os nomes das fases que ficaram para trás (é só isso que o prompt sabe delas). */
export function fasesPassadas(p: SoAsFases, estado: Pick<EstadoDaConversa, 'fase'>): string[] {
  const i = Math.min(Math.max(estado.fase, 0), p.fases.length - 1);
  return p.fases.slice(0, Math.max(i, 0)).map((f) => f.nome);
}

/** O gatilho a oferecer agora (e só agora), ou `null`. */
export function ofertaDeFase(p: SoAsFases, estado: Pick<EstadoDaConversa, 'fase' | 'mensagensNaFase'>): { gatilho: string } | null {
  const atual = faseAtual(p, estado);
  if (!atual || estado.fase >= p.fases.length - 1) return null;
  const gatilho = (atual.gatilho ?? '').trim();
  if (!gatilho || estado.mensagensNaFase < MINIMO_NA_FASE) return null;
  return { gatilho };
}

/** Estágio mínimo para sair da fase `i` quando ela não tem gatilho. */
export function estagioParaSair(i: number, totalDeFases: number, totalDeEstagios: number): number {
  return Math.round(((i + 1) * (totalDeEstagios - 1)) / totalDeFases);
}

const marcouMudanca = (v: string) => /^(mudou|sim|true|1|aconteceu|feito)/i.test(v.trim());

/**
 * Conta a resposta na fase e passa para a seguinte quando for hora. Devolve um estado novo
 * (o anterior não é alterado) e se a fase mudou.
 */
export function aplicarFase(
  p: Pick<Personagem, 'fases' | 'tipoDeHistoria' | 'relacionamento'>,
  anterior: EstadoDaConversa,
  faseEvento: string,
  /** O gatilho foi mesmo oferecido a esta resposta? (o estado que gerou a oferta pode já ter andado). */
  tinhaOferta: boolean = !!ofertaDeFase(p, anterior),
): { estado: EstadoDaConversa; mudou: boolean } {
  const estado: EstadoDaConversa = { ...anterior, consequenciasUsadas: [...anterior.consequenciasUsadas] };
  const atual = faseAtual(p, anterior);
  if (!atual || anterior.fase >= p.fases.length - 1) return { estado, mudou: false };

  let avanca = tinhaOferta && marcouMudanca(faseEvento);
  if (!avanca && !(atual.gatilho ?? '').trim() && p.relacionamento.ativo && anterior.mensagensNaFase >= MINIMO_NA_FASE) {
    avanca = indiceDoEstagio(p, anterior) >= estagioParaSair(anterior.fase, p.fases.length, estagiosDe(p).length);
  }
  if (avanca) {
    estado.fase = anterior.fase + 1;
    estado.mensagensNaFase = 0;
    return { estado, mudou: true };
  }
  estado.mensagensNaFase = anterior.mensagensNaFase + 1;
  return { estado, mudou: false };
}
