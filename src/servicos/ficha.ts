// A "ficha" é o personagem enquanto está sendo criado ou editado (ainda sem id,
// origem nem data). Aqui moram a validação e a ponte para o Personagem salvo.

import { withoutDashes } from '../ai/dashes';
import { moderarCampos, type Achado } from '../moderacao/palavras';
import { completarPersonagem, type Personagem } from '../dados/tipos';

export type Ficha = Omit<Personagem, 'id' | 'origem' | 'criadoEm'>;

export function fichaVazia(): Ficha {
  const { id: _id, origem: _origem, criadoEm: _criadoEm, ...ficha } = completarPersonagem({ nome: '' });
  return ficha;
}

export function fichaDoPersonagem(p: Personagem): Ficha {
  const { id: _id, origem: _origem, criadoEm: _criadoEm, ...ficha } = p;
  return structuredClone(ficha);
}

/** Texto que o personagem vai de fato usar: sem espaços nas pontas. */
export function limparFicha(f: Ficha): Ficha {
  const t = (s: string) => s.trim();
  return {
    ...f,
    nome: t(f.nome),
    papel: t(f.papel),
    descricao: t(f.descricao),
    personalidade: t(f.personalidade),
    aparencia: t(f.aparencia),
    // The character's own lines never keep a dash (4.8.0).
    exemplosDeFala: withoutDashes(t(f.exemplosDeFala)),
    primeiraMensagem: withoutDashes(t(f.primeiraMensagem)),
    genero: t(f.genero),
    objetivo: t(f.objetivo),
    cartao: t(f.cartao),
    lore: t(f.lore),
  };
}

/** O que falta para o personagem poder ser criado (frases para o usuário). */
export function pendenciasDaFicha(f: Ficha): string[] {
  const p: string[] = [];
  if (!f.nome.trim()) p.push('Dê um nome ao personagem.');
  if (f.nome.trim().length > 40) p.push('O nome está muito longo (até 40 letras).');
  if (!f.descricao.trim() && !f.personalidade.trim()) p.push('Conte quem ele é: preencha a descrição ou a personalidade.');
  if (f.idade != null && (!Number.isFinite(f.idade) || f.idade < 1 || f.idade > 999)) p.push('A idade não faz sentido.');
  return p;
}

/** Todos os textos que passam pela moderação (nome, ficha, lore e o que a IA gerou). */
export function camposParaModerar(f: Ficha): { campo: string; texto: string }[] {
  return [
    { campo: 'Nome', texto: f.nome },
    { campo: 'Papel', texto: f.papel },
    { campo: 'Gênero', texto: f.genero },
    { campo: 'Descrição', texto: f.descricao },
    { campo: 'Personalidade', texto: f.personalidade },
    { campo: 'Aparência', texto: f.aparencia },
    { campo: 'Exemplos de fala', texto: f.exemplosDeFala },
    { campo: 'Primeira mensagem', texto: f.primeiraMensagem },
    { campo: 'Objetivo', texto: f.objetivo },
    { campo: 'Lore', texto: f.lore },
    { campo: 'Cartão', texto: f.cartao },
    { campo: 'Tópicos de lore', texto: f.topicosDeLore.map((t) => `${t.titulo} ${t.gatilhos.join(' ')} ${t.texto}`).join('\n') },
    { campo: 'Rituais', texto: f.rituais.join('\n') },
    { campo: 'Arco', texto: f.arco.join('\n') },
    { campo: 'Fases', texto: f.fases.map((x) => `${x.nome} ${x.texto} ${x.expressao} ${x.exemplos} ${x.gatilho ?? ''}`).join('\n') },
    { campo: 'Gostos', texto: f.gostos?.text ?? '' },
  ];
}

export function moderarFicha(f: Ficha): Achado[] {
  // 9.0.2: the likes are only ever read in the +18 mode, so they are checked as the mode checks them even with
  // it off; otherwise a sheet with mode-only likes could not be saved outside it (and the field is hidden there).
  const campos = camposParaModerar(f);
  return [
    ...moderarCampos(campos.filter((c) => c.campo !== 'Gostos')),
    ...moderarCampos(campos.filter((c) => c.campo === 'Gostos'), { adult: true }),
  ];
}

/** Nome repetido vira "Nome (2)", "Nome (3)"... */
export function nomeLivre(nome: string, existentes: string[]): string {
  const usados = new Set(existentes.map((n) => n.trim().toLowerCase()));
  if (!usados.has(nome.trim().toLowerCase())) return nome.trim();
  for (let i = 2; i < 1000; i++) {
    const candidato = `${nome.trim()} (${i})`;
    if (!usados.has(candidato.toLowerCase())) return candidato;
  }
  return nome.trim();
}
