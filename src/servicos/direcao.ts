// O botão "Direção": o usuário empurra a história com um toque, em vez de digitar comando.
// Cada direção vira uma instrução escondida que vale só para a resposta à fala em que foi
// escolhida (regerar essa resposta mantém a direção; a seguinte não herda).

import type { Persona, Personagem } from '../dados/tipos';

export interface Direcao {
  id: string;
  nome: string;
  /** Instrução para a IA. {char} e {user} são trocados por quem monta. */
  instrucao: string;
  /** Sensual: some para quem tem personagem ou persona menor de idade. */
  sensual?: boolean;
}

export const DIRECOES: Direcao[] = [
  { id: 'cena', nome: 'Mudar de cena', instrucao: 'Mude a cena agora: leve {char} e {user} para outro lugar ou outra situação, com uma transição natural dentro da história.' },
  { id: 'passado', nome: 'Lembrar do passado', instrucao: 'Traga uma lembrança do passado de {char}, ou dos dois, que surge de forma natural e muda o clima da conversa.' },
  { id: 'tensao', nome: 'Aumentar a tensão', instrucao: 'Aumente a tensão da cena: um impasse, um segredo prestes a sair ou um conflito pequeno que cresce. Não resolva nesta resposta.' },
  { id: 'intimo', nome: 'Um momento mais íntimo', sensual: true, instrucao: 'Leve a cena para um momento mais íntimo e sensual, só sugerido: a cena corta ou o tempo avança no auge. Nada explícito.' },
  { id: 'tempo', nome: 'Passar o tempo', instrucao: 'Avance o tempo na história (algumas horas ou até o dia seguinte) com uma transição curta e retome a cena de lá.' },
  { id: 'pausa', nome: 'Dar uma pausa', instrucao: 'Dê uma pausa respeitosa na cena: algo interrompe, ou {char} precisa de um tempo sozinha(o), sem encerrar a relação.' },
];

const menor = (idade: number | null) => idade != null && idade < 18;

/** As direções que o usuário pode escolher com este personagem e esta persona. */
export function direcoesPermitidas(p: Pick<Personagem, 'idade'>, persona: Pick<Persona, 'idade'>): Direcao[] {
  const travado = menor(p.idade) || menor(persona.idade);
  return DIRECOES.filter((d) => !(d.sensual && travado));
}

export function acharDirecao(id: string | undefined): Direcao | undefined {
  return DIRECOES.find((d) => d.id === id);
}

/** A instrução pronta, ou `undefined` se a direção não existe ou não vale para este par (nunca burla a trava de idade). */
export function instrucaoDaDirecao(id: string | undefined, p: Pick<Personagem, 'idade' | 'nome'>, persona: Persona): string | undefined {
  const d = acharDirecao(id);
  if (!d || !direcoesPermitidas(p, persona).some((x) => x.id === d.id)) return undefined;
  const user = persona.nome.trim() || 'o usuário';
  return `Direção escolhida por ${user} para esta resposta: ${d.instrucao.replace(/\{char\}/g, p.nome).replace(/\{user\}/g, user)}`;
}
