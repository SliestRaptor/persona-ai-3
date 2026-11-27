// Motor de consequências: o app cruza clima, hora e lugar (que o modelo não consegue
// auditar sozinho numa janela de 30 mensagens) e entrega o atrito já nomeado, em vez de
// escrever no prompt "considere o clima". Instrução genérica não funciona.
//
// Regras do motor:
// - o texto descreve a SITUAÇÃO, nunca o desfecho ("o corredor coberto termina antes do
//   estacionamento", não "então ela vai para a casa dele");
// - silêncio de 8 respostas entre uma aparição e outra: sem isso "está chovendo e vocês
//   estão na rua" entraria em toda mensagem enquanto chovesse;
// - não repete a mesma regra em seguida.
// Conversa com o clima que a própria IA muda: o clima do estado é a fonte, aqui só se lê.

import type { EstadoDaConversa } from '../dados/tipos';
import { semAcento } from './texto';

export const SILENCIO_ENTRE_CONSEQUENCIAS = 8;

interface Regra {
  id: string;
  quando: (c: { clima: string; local: string; hora: number }) => boolean;
  texto: string;
}

const tem = (t: string, ...partes: string[]) => partes.some((p) => t.includes(p));

const AO_AR_LIVRE = ['rua', 'calcada', 'praca', 'parque', 'ponto de onibus', 'esquina', 'estacionamento', 'ponte', 'praia', 'trilha', 'jardim', 'quintal', 'terraco', 'cais', 'estrada'];
const LUGAR_QUE_FECHA = ['cafe', 'padaria', 'livraria', 'cinema', 'restaurante', 'bar', 'loja', 'mercado', 'biblioteca', 'shopping', 'lanchonete', 'sorveteria', 'museu'];

const REGRAS: Regra[] = [
  { id: 'chuva-fora', quando: (c) => tem(c.clima, 'chuv', 'garoa', 'temporal', 'tempestade') && tem(c.local, ...AO_AR_LIVRE), texto: 'A chuva pegou os dois na rua e o abrigo mais perto é pequeno demais para fingir distância.' },
  { id: 'tempestade', quando: (c) => tem(c.clima, 'tempestade', 'trovoada', 'raio', 'temporal'), texto: 'A tempestade complica o caminho de volta: sair agora é pior do que esperar passar.' },
  { id: 'frio', quando: (c) => tem(c.clima, 'frio', 'gelad', 'geada', 'neve') && tem(c.local, ...AO_AR_LIVRE), texto: 'O frio de fora já machuca os dedos; um casaco só serve a um dos dois.' },
  { id: 'calor', quando: (c) => tem(c.clima, 'calor', 'abafad', 'sol forte', 'quente') && tem(c.local, ...AO_AR_LIVRE), texto: 'O calor está pesado demais para ficar parado ao sol; a sombra mais próxima fica a alguns passos.' },
  { id: 'neblina', quando: (c) => tem(c.clima, 'neblina', 'nevoa', 'cerracao'), texto: 'A neblina esconde tudo a poucos metros: perder o outro de vista é fácil.' },
  { id: 'lugar-fechando', quando: (c) => (c.hora >= 22 || c.hora < 5) && tem(c.local, ...LUGAR_QUE_FECHA), texto: 'O lugar já está para fechar: alguém começa a apagar as luzes e olhar para o relógio.' },
  { id: 'madrugada-rua', quando: (c) => (c.hora >= 23 || c.hora < 5) && tem(c.local, ...AO_AR_LIVRE), texto: 'Já é madrugada e a rua está vazia: o último ônibus talvez já tenha passado.' },
  { id: 'fome', quando: (c) => c.hora >= 13 && c.hora < 15 && !tem(c.local, 'restaurante', 'cafe', 'padaria', 'lanchonete'), texto: 'Já passou da hora do almoço e o estômago de alguém avisa.' },
  { id: 'sono', quando: (c) => c.hora >= 1 && c.hora < 5, texto: 'O sono pesa: bocejos escapam e a conversa começa a ficar mais baixa e mais sincera.' },
  { id: 'luz-de-fim-de-tarde', quando: (c) => c.hora >= 17 && c.hora < 19 && !tem(c.clima, 'chuv', 'tempestade', 'neblina'), texto: 'A luz de fim de tarde muda tudo de cor e deixa as coisas mais suaves do que são.' },
];

export interface Consequencia {
  id: string;
  texto: string;
}

/** A hora (0 a 23) a usar: a da história, se ela existe, senão a do relógio do aparelho. */
export function horaDaCena(estado: Pick<EstadoDaConversa, 'hora'>, tempoNarrativo: boolean, agora: Date): number {
  if (tempoNarrativo && estado.hora) {
    const h = Number(estado.hora.split(':')[0]);
    if (Number.isInteger(h) && h >= 0 && h < 24) return h;
  }
  return agora.getHours();
}

/** A consequência desta resposta, ou `null` (nada aplicável, silêncio ou regra repetida). */
export function escolherConsequencia(estado: Pick<EstadoDaConversa, 'clima' | 'local' | 'hora' | 'respostas' | 'consequenciaEm' | 'consequenciasUsadas'>, tempoNarrativo: boolean, agora: Date): Consequencia | null {
  if (estado.respostas - estado.consequenciaEm < SILENCIO_ENTRE_CONSEQUENCIAS) return null;
  const c = { clima: semAcento(estado.clima), local: semAcento(estado.local), hora: horaDaCena(estado, tempoNarrativo, agora) };
  if (!c.clima && !c.local && !tempoNarrativo) return null;
  const recentes = estado.consequenciasUsadas.slice(-3);
  const regra = REGRAS.find((r) => !recentes.includes(r.id) && r.quando(c));
  return regra ? { id: regra.id, texto: regra.texto } : null;
}

/** Marca a consequência como mostrada (só depois de a resposta ter saído de verdade). */
export function marcarConsequencia(estado: EstadoDaConversa, c: Consequencia | null): EstadoDaConversa {
  if (!c) return estado;
  return { ...estado, consequenciaEm: estado.respostas, consequenciasUsadas: [...estado.consequenciasUsadas, c.id].slice(-12) };
}
