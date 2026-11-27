// Como o texto de uma fala é desenhado: *ação* em itálico, (pensamento) apagado,
// {fora da história} num estilo à parte.

export type Segmento = { tipo: 'fala' | 'acao' | 'pensamento' | 'fora'; texto: string };

const PADRAO = /(\*[^*\n]+\*|\([^()\n]+\)|\{[^{}\n]+\})/g;

export function segmentos(texto: string): Segmento[] {
  const saida: Segmento[] = [];
  for (const parte of texto.split(PADRAO)) {
    if (!parte) continue;
    if (parte.length > 2 && parte.startsWith('*') && parte.endsWith('*')) saida.push({ tipo: 'acao', texto: parte.slice(1, -1) });
    else if (parte.length > 2 && parte.startsWith('(') && parte.endsWith(')')) saida.push({ tipo: 'pensamento', texto: parte });
    else if (parte.length > 2 && parte.startsWith('{') && parte.endsWith('}')) saida.push({ tipo: 'fora', texto: parte });
    else saida.push({ tipo: 'fala', texto: parte });
  }
  return saida;
}
