// Checagem de continuidade a cada 3 respostas: uma chamada barata de IA relê as últimas
// falas contra o estado e a memória e, se achou algo torto (lugar que mudou sem querer,
// fato que o usuário já contou, pergunta repetida), devolve um lembrete curto que vai
// na âncora dos turnos seguintes. Nunca regera, nunca mostra selo ao usuário.
//
// Falha aqui nunca atrapalha a conversa.

import { gerar } from '../ai/cliente';
import { lerObjetoJson, texto } from '../ai/json';
import type { MensagemIA } from '../ai/tipos';
import { estadoDe, gravarEstado } from '../dados/repositorio';
import type { Conversa, EstadoDaConversa, Memoria, Persona, Personagem } from '../dados/tipos';
import type { OpcoesDeCriacao } from './campos';
import { estagioAtual } from './relacionamento';

export const A_CADA_RESPOSTAS = 3;
const FALAS_LIDAS = 8;

export function deveVerificar(respostas: number): boolean {
  return respostas > 0 && respostas % A_CADA_RESPOSTAS === 0;
}

export function montarPedidoDeContinuidade(
  p: Personagem,
  persona: Persona,
  estado: EstadoDaConversa,
  memorias: Pick<Memoria, 'texto'>[],
  falas: { papel: 'usuario' | 'personagem'; texto: string }[],
): MensagemIA[] {
  const user = persona.nome.trim() || 'o usuário';
  const situacao = [
    estado.local && `lugar: ${estado.local}`,
    estado.clima && `clima: ${estado.clima}`,
    p.tempoNarrativo && estado.hora && `dia ${estado.dia}, ${estado.hora}`,
    p.relacionamento.ativo && `relação: ${estagioAtual(p, estado).nome}`,
  ]
    .filter(Boolean)
    .join('; ');
  const sabe = memorias.slice(-10).map((m) => `- ${m.texto}`).join('\n') || '(nada ainda)';
  const conversa = falas
    .slice(-FALAS_LIDAS)
    .map((f) => `${f.papel === 'usuario' ? user : p.nome}: ${f.texto}`)
    .join('\n');
  return [
    {
      role: 'system',
      content: [
        `Você revisa a continuidade de uma conversa de roleplay entre ${p.nome} e ${user}.`,
        `Compare as últimas falas de ${p.nome} com a situação e com o que ela já sabe, e procure: lugar, hora ou clima que mudaram sem motivo; fato que ${user} já contou e foi esquecido; pergunta já respondida que voltou; promessa deixada de lado.`,
        `Se achou algo, escreva em "lembrete" de 1 a 3 frases curtas dizendo o que ${p.nome} deve manter ou retomar (por exemplo: "Estão no café e chove; Caio já contou do gato; não pergunte de novo do trabalho."). Se está tudo coerente, "lembrete" vazio.`,
        'Responda SOMENTE com JSON: {"lembrete":"..."}',
      ].join('\n'),
    },
    { role: 'user', content: `SITUAÇÃO: ${situacao || 'sem dados'}\n\nO QUE ${p.nome.toUpperCase()} SABE:\n${sabe}\n\nCONVERSA RECENTE:\n${conversa}` },
  ];
}

export function lerLembrete(resposta: string): string {
  return texto(lerObjetoJson(resposta)?.lembrete, 300);
}

export async function verificarContinuidade(
  p: Personagem,
  persona: Persona,
  estado: EstadoDaConversa,
  memorias: Pick<Memoria, 'texto'>[],
  falas: { papel: 'usuario' | 'personagem'; texto: string }[],
  opcoes: OpcoesDeCriacao,
  dep: { fetchImpl?: typeof fetch } = {},
): Promise<string> {
  const r = await gerar({
    mensagens: montarPedidoDeContinuidade(p, persona, estado, memorias, falas),
    modelo: opcoes.modelo,
    reserva: opcoes.reserva,
    chaves: opcoes.chaves,
    maxTokens: 220,
    fetchImpl: dep.fetchImpl,
  });
  return lerLembrete(r.texto);
}

/** Grava o lembrete no estado da conversa (no objeto da tela e no banco), sem mexer no resto. */
export async function guardarLembrete(conversa: Conversa, lembrete: string): Promise<void> {
  if (conversa.id == null) return;
  const atual = estadoDe(conversa);
  if (atual.lembrete === lembrete) return;
  const novo: EstadoDaConversa = { ...atual, consequenciasUsadas: [...atual.consequenciasUsadas], lembrete };
  conversa.estado = novo;
  await gravarEstado(conversa.id, novo);
}
