// Leitura tolerante de JSON escrito por IA: texto em volta, vírgula sobrando,
// cercas de código e bloco cortado no meio (resposta que bateu no teto de tokens).

function semVirgulaSobrando(s: string): string {
  return s.replace(/,\s*([}\]])/g, '$1');
}

/** Fecha aspas, colchetes e chaves que ficaram abertos, depois de cortar o fragmento solto no fim. */
export function repararJson(bruto: string): string {
  let s = bruto;
  for (let tentativas = 0; tentativas < 40; tentativas++) {
    const pilha: string[] = [];
    let dentro = false;
    let escapado = false;
    for (const c of s) {
      if (dentro) {
        if (escapado) escapado = false;
        else if (c === '\\') escapado = true;
        else if (c === '"') dentro = false;
        continue;
      }
      if (c === '"') dentro = true;
      else if (c === '{') pilha.push('}');
      else if (c === '[') pilha.push(']');
      else if (c === '}' || c === ']') pilha.pop();
    }
    let candidato = s;
    if (dentro) candidato += '"';
    candidato = candidato.replace(/[,:]\s*$/, '');
    candidato = semVirgulaSobrando(candidato + pilha.reverse().join(''));
    try {
      JSON.parse(candidato);
      return candidato;
    } catch {
      // Corta até a última vírgula e tenta de novo (descarta o fragmento incompleto).
      const k = s.lastIndexOf(',');
      if (k <= 0) return candidato;
      s = s.slice(0, k);
    }
  }
  return s;
}

/**
 * Acha o primeiro objeto JSON dentro do texto e o lê. `null` se não houver nada legível.
 * Aceita o objeto sem fechamento (cortado).
 */
export function lerObjetoJson(texto: string): Record<string, unknown> | null {
  const limpo = texto.replace(/```(?:json)?/gi, '');
  const i = limpo.indexOf('{');
  if (i < 0) return null;
  const f = limpo.lastIndexOf('}');
  const candidatos = [f > i ? limpo.slice(i, f + 1) : '', limpo.slice(i)].filter(Boolean);
  for (const c of candidatos) {
    for (const t of [c, semVirgulaSobrando(c), repararJson(c)]) {
      try {
        const dados: unknown = JSON.parse(t);
        if (dados && typeof dados === 'object' && !Array.isArray(dados)) return dados as Record<string, unknown>;
      } catch {
        // tenta a próxima forma
      }
    }
  }
  return null;
}

export function texto(v: unknown, max = 600): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export function listaDeTextos(v: unknown, maxItens: number, maxCada = 200): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim().slice(0, maxCada))
    .filter(Boolean)
    .slice(0, maxItens);
}
