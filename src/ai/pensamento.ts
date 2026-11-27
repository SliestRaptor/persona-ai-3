// O que o usuário escreve entre (parênteses) é pensamento dele: o modelo RECEBE
// (é informação de cena), mas o personagem não ouve.
//
// Lição do P.AI 1: a regra no prompt distante não segura isso, e ali a IA
// "simplesmente não usava". Então a marcação vai NA PRÓPRIA mensagem, e a
// instrução do que fazer vai colada na hora de responder, exigindo um sinal
// visível (um gesto, um olhar) em vez de deixar o pensamento passar em branco.

export const ABERTURA_PENSAMENTO = 'pensamento silencioso de';

// Um par de parênteses numa linha só, com algo dentro. Parêntese dentro de
// parêntese fica de fora: casar errado é pior que não casar.
const PENSAMENTO = /\(([^()\n]{2,})\)/g;

export function temPensamento(texto: string): boolean {
  return texto.toLowerCase().includes(`(${ABERTURA_PENSAMENTO}`);
}

/** Marca cada (pensamento) da fala do usuário como silencioso. Idempotente. */
export function marcarPensamentos(texto: string, usuario: string, personagem: string): string {
  if (!texto.includes('(')) return texto;
  return texto.replace(PENSAMENTO, (inteiro, dentro: string) => {
    if (dentro.toLowerCase().startsWith(ABERTURA_PENSAMENTO)) return inteiro;
    return `(${ABERTURA_PENSAMENTO} ${usuario}; ${personagem} não ouve, só pode suspeitar por pistas da cena: ${dentro.trim()})`;
  });
}

/** O que fazer com o pensamento marcado; vai colado na última mensagem. */
export function instrucaoDePensamento(usuario: string, personagem: string): string {
  return (
    `O que está marcado como pensamento silencioso de ${usuario} é informação de cena, não fala: ` +
    `pode ser um fato ou um sentimento real, e você usa isso para escrever a cena certa. ` +
    `${personagem} NÃO ouve o pensamento e não responde como se tivesse ouvido. ` +
    `Mas a resposta TEM que mostrar um sinal perceptível de que algo aconteceu com ${usuario} ` +
    `(um olhar que desvia, um sorriso de canto, uma pausa, um rubor, uma mão que hesita, um objeto que entrega o segredo), ` +
    `e ${personagem} pode notar esse sinal e, no máximo, desconfiar, com dúvida, sem afirmar.`
  );
}
