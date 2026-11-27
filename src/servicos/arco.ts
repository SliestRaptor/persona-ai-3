// O arco da história: o objetivo principal do USUÁRIO ("conquistar o coração de {char}")
// dividido em passos, na criação. O app conta o ritmo e oferece o PRÓXIMO passo só quando
// cabe; a IA avisa quando ele aconteceu. Ritmo e conclusão são regra do dado, não do
// prompt: o modelo resolve o conflito na primeira resposta e não sabe segurar.

import type { EstadoDaConversa, Personagem, RitmoDoArco } from '../dados/tipos';

/** Menos respostas que isso desde o último passo: a história respira e nada é oferecido. */
export const RESPIRAR_ATE = 6;
/** A partir daqui o prompt avisa que faz tempo que a trama não anda. */
export const RETOMAR_DE = 24;
/** No começo da conversa ninguém ainda se conhece: o primeiro passo espera um pouco. */
export const RESPOSTAS_ANTES_DO_PRIMEIRO_PASSO = 4;

export function ritmoDoArco(estado: Pick<EstadoDaConversa, 'respostasDesdeOAvancoDoArco' | 'respostas'>): RitmoDoArco {
  if (estado.respostas < RESPOSTAS_ANTES_DO_PRIMEIRO_PASSO) return 'respirar';
  if (estado.respostasDesdeOAvancoDoArco < RESPIRAR_ATE) return 'respirar';
  if (estado.respostasDesdeOAvancoDoArco >= RETOMAR_DE) return 'retomar';
  return 'normal';
}

export function arcoCompleto(p: Pick<Personagem, 'arco'>, estado: Pick<EstadoDaConversa, 'arcoConcluidos'>): boolean {
  return p.arco.length > 0 && estado.arcoConcluidos >= p.arco.length;
}

export interface OfertaDeArco {
  passo: string;
  ritmo: RitmoDoArco;
  /** Quantas respostas desde o último passo (só faz sentido no ritmo "retomar"). */
  paradas: number;
}

/** O próximo passo a oferecer agora, ou `null` (sem arco, arco completo ou a história respirando). */
export function ofertaDeArco(p: Pick<Personagem, 'arco'>, estado: Pick<EstadoDaConversa, 'arcoConcluidos' | 'respostasDesdeOAvancoDoArco' | 'respostas'>): OfertaDeArco | null {
  if (!p.arco.length || estado.arcoConcluidos >= p.arco.length) return null;
  const ritmo = ritmoDoArco(estado);
  if (ritmo === 'respirar') return null;
  return { passo: p.arco[estado.arcoConcluidos]!, ritmo, paradas: estado.respostasDesdeOAvancoDoArco };
}

const marcouPasso = (v: string) => /^(feito|sim|true|1|aconteceu|concluido|concluído|ok)/i.test(v.trim());

/** Conta a resposta no ritmo do arco e anda um passo se a IA disse que ele aconteceu (e se ele foi oferecido). */
export function aplicarArco(
  p: Pick<Personagem, 'arco'>,
  anterior: EstadoDaConversa,
  arcoBeat: string,
  /** O passo foi mesmo oferecido a esta resposta? (o estado que gerou a oferta pode já ter andado). */
  tinhaOferta: boolean = !!ofertaDeArco(p, anterior),
): { estado: EstadoDaConversa; avancou: boolean } {
  const estado: EstadoDaConversa = { ...anterior, consequenciasUsadas: [...anterior.consequenciasUsadas] };
  if (!p.arco.length || anterior.arcoConcluidos >= p.arco.length) return { estado, avancou: false };
  if (tinhaOferta && marcouPasso(arcoBeat)) {
    estado.arcoConcluidos = anterior.arcoConcluidos + 1;
    estado.respostasDesdeOAvancoDoArco = 0;
    return { estado, avancou: true };
  }
  estado.respostasDesdeOAvancoDoArco = anterior.respostasDesdeOAvancoDoArco + 1;
  return { estado, avancou: false };
}
