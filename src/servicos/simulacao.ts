// Resposta de teste do modo dev: nenhum pedido sai do aparelho e nada é gasto.
// Serve para ver a tela, o estado escondido, as sugestões e o relacionamento
// andando sem precisar de chave. O texto é fixo de propósito.

import type { EstadoDaConversa, Personagem } from '../dados/tipos';
import type { TipoDeIniciativa } from './iniciativa';
import { phoneAllowed } from './genres';

const FALAS = [
  '*Inclino a cabeça e sorrio de lado.* Isso aqui é uma resposta de teste, mas o resto da tela está funcionando de verdade. (Será que ele percebeu?)',
  '*Rio baixinho.* (Tomara que não note que eu corei.) Segunda resposta de mentira. Olha lá em cima: o estado da conversa deve ter mudado.',
  'Terceira fala simulada. *Cruzo os braços, fingindo seriedade.* Manda mais uma e eu avanço a relação.',
  '(Agora vai.) *Me aproximo um pouco.* Quarta resposta de teste, agora com o relacionamento dando um passo.',
]

const LOCAIS = ['Café da esquina', 'Calçada em frente', 'Praça pequena', 'Casa dela'];
const CLIMAS = ['Garoa fina', 'Céu limpo', 'Vento frio', 'Noite abafada'];
// A walk through the background tags, so the dynamic background can be seen changing without the AI.
const SCENES = [
  '"ambiente":"quente","luz":"noite","tom":"calmo","efeito":"chuva"',
  '"ambiente":"cidade","luz":"noite","tom":"romantico","efeito":"neblina"',
  '"ambiente":"natureza","luz":"entardecer","tom":"alegre","efeito":"vagalumes"',
  '"ambiente":"neve","luz":"dia","tom":"triste","efeito":"neve"',
  '"ambiente":"magico","luz":"noite","tom":"medo","efeito":"tempestade"',
  '"ambiente":"deserto","luz":"dia","tom":"tenso","efeito":"poeira"',
  '"ambiente":"quente","luz":"noite","tom":"intimo","efeito":"brasas"',
  '"ambiente":"tecnologia","luz":"noite","tom":"misterio","efeito":"estrelas"',
  '"ambiente":"agua","luz":"dia","tom":"romantico","efeito":"petalas"',
];

function horaDaCena(n: number): string {
  const total = (20 * 60 + n * 25) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function simularResposta(p: Personagem, estado: EstadoDaConversa, modo: 'resposta' | TipoDeIniciativa, comSugestoes: boolean): string {
  const n = estado.respostas;
  const fala = modo === 'volta' ? (phoneAllowed(p) ? '[CELULAR]Pensei em você hoje. Teste de iniciativa, sem IA nenhuma.[/CELULAR]' : '*Levanto os olhos quando você chega.* Pensei em você hoje. Teste de iniciativa, sem IA nenhuma.') : modo === 'cutucada' ? '*Mexo no cabelo.* Ei, ainda tá aí? (Cutucada de teste.)' : FALAS[n % FALAS.length]!;
  const campos: string[] = [`"local":"${LOCAIS[n % LOCAIS.length]}"`, `"clima":"${CLIMAS[n % CLIMAS.length]}"`, SCENES[n % SCENES.length]!];
  if (p.tempoNarrativo) campos.push(`"hora":"${horaDaCena(n)}","dia":${estado.dia}`);
  if (p.relacionamento.ativo) campos.push(n % 4 === 3 ? `"relacao":"subiu","motivo":"Passaram a noite conversando"` : `"relacao":"igual","motivo":""`);
  const blocos = [`[ESTADO]{${campos.join(',')}}[/ESTADO]`];
  if (comSugestoes) blocos.push('[SUGESTOES]\n1) Conta mais sobre isso\n2) Brincando, duvido\n3) E se a gente saísse daqui?\n[/SUGESTOES]');
  return `${fala}\n${blocos.join('\n')}`;
}
