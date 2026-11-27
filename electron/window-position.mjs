// Copied from P.AI 1 (persona-ai/electron), unchanged apart from this line.
/**
 * Decide onde a janela do app abre, com o que ficou guardado da última vez.
 *
 * Pura de propósito (recebe as áreas de trabalho das telas em vez de falar com o
 * Electron), para o teste rodar no Node: o Electron coloca a janela onde o arquivo
 * mandar, mesmo fora de qualquer monitor (testado com x=6000), então quem confere é
 * este módulo. A posição só vale se um pedaço razoável da janela (a barra de título
 * e um pouco do corpo) cair dentro de alguma tela; senão abre centralizada, no
 * tamanho de antes limitado ao da tela principal.
 */

const VISIVEL_MIN_LARGURA = 160;
const VISIVEL_MIN_ALTURA = 80;

const numero = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * @param {object} guardado   { x, y, width, height } lidos do janela.json (qualquer campo pode faltar)
 * @param {Array<{x:number,y:number,width:number,height:number}>} areas   workArea de cada tela
 * @param {{width:number,height:number}} padrao   tamanho quando não há nada guardado
 * @returns {{width:number,height:number,x?:number,y?:number}}
 */
export function posicaoDaJanela(guardado, areas, padrao) {
  const t = guardado && typeof guardado === 'object' ? guardado : {};
  const principal = areas[0] || { x: 0, y: 0, width: padrao.width, height: padrao.height };
  let width = numero(t.width) && t.width > 0 ? Math.round(t.width) : padrao.width;
  let height = numero(t.height) && t.height > 0 ? Math.round(t.height) : padrao.height;

  if (numero(t.x) && numero(t.y)) {
    const visivel = areas.some((a) => {
      const larg = Math.min(t.x + width, a.x + a.width) - Math.max(t.x, a.x);
      const alt = Math.min(t.y + height, a.y + a.height) - Math.max(t.y, a.y);
      return larg >= VISIVEL_MIN_LARGURA && alt >= VISIVEL_MIN_ALTURA;
    });
    // a barra de título não pode ficar acima do topo de nenhuma tela (fica sem como arrastar)
    const barraAlcancavel = areas.some((a) => t.y >= a.y - 4 && t.y < a.y + a.height - 40
      && t.x + width > a.x + 80 && t.x < a.x + a.width - 80);
    if (visivel && barraAlcancavel) return { width, height, x: Math.round(t.x), y: Math.round(t.y) };
  }

  // sem posição que sirva: centraliza na tela principal, sem passar do tamanho dela
  width = Math.min(width, principal.width);
  height = Math.min(height, principal.height);
  return { width, height };
}
