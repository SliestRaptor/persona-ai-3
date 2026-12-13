// 9.0.0: who may be in the +18 mode. Closed on purpose (rule 5): only a written age of 18 or more counts,
// an empty age is out, and a sheet that says or suggests someone is under 18 is out too.

import { hasMinorTerm, minorFinding, needsAdultMode } from '../moderacao/palavras';
import type { Group, Persona, Personagem, Scene } from '../dados/tipos';

export const ADULT_AGE = 18;

export const isAdultAge = (age: number | null | undefined): boolean => typeof age === 'number' && Number.isFinite(age) && age >= ADULT_AGE;

/** The sheet fields the age lock reads (what the franco would read about the character), with the editor's names. */
export function sheetFields(p: Personagem): { field: string; text: string }[] {
  return [
    { field: 'Nome', text: p.nome },
    { field: 'Papel', text: p.papel },
    { field: 'Descrição', text: p.descricao },
    { field: 'Personalidade', text: p.personalidade },
    { field: 'Aparência', text: p.aparencia },
    { field: 'Resumo', text: p.cartao },
    { field: 'Exemplos de fala', text: p.exemplosDeFala },
    { field: 'Primeira mensagem', text: p.primeiraMensagem },
    { field: 'Objetivo', text: p.objetivo ?? '' },
    { field: 'Lore', text: p.lore },
    { field: 'Tópicos de lore', text: (p.topicosDeLore ?? []).map((t) => `${t.titulo}\n${t.texto}`).join('\n') },
    { field: 'Rituais', text: (p.rituais ?? []).join('\n') },
    { field: 'Arco', text: (p.arco ?? []).join('\n') },
    { field: 'Fases', text: (p.fases ?? []).map((x) => `${x.nome}\n${x.texto}\n${x.expressao}\n${x.exemplos}`).join('\n') },
    { field: 'Gostos', text: p.gostos?.text ?? '' },
  ];
}

export function sheetTexts(p: Personagem): string[] {
  return sheetFields(p).map((f) => f.text);
}

/** Why a sheet is out of the +18 mode, as the screen says it; null when it is in. */
function outReason(age: number | null | undefined, fields: { field: string; text: string }[], fixAge: string): string | null {
  if (typeof age !== 'number' || !Number.isFinite(age)) return `a ficha está sem idade. ${fixAge}`;
  if (age < ADULT_AGE) return `a ficha diz ${age} anos, e o modo só aceita 18 ou mais.`;
  for (const f of fields) {
    const hit = minorFinding(f.text, { sheet: true });
    if (hit) return `o campo ${f.field} tem "${hit}", que a trava de idade lê como alguém com menos de 18 anos. Mude esse trecho para voltar ao modo.`;
  }
  return null;
}

/** 9.0.1: why this character is out of the +18 mode (age missing, under 18, or the words in which field), or null. */
export function characterOutReason(p: Personagem): string | null {
  return outReason(p.idade, sheetFields(p), 'Escreva a idade, de 18 ou mais, na primeira etapa do editor.');
}

/** A character can be in the +18 mode: written age 18 or more, and nothing in the sheet saying otherwise. */
export function characterEligible(p: Personagem): boolean {
  return characterOutReason(p) === null;
}

/** 9.0.1: why this persona cannot enter the +18 mode, or null. */
export function personaOutReason(p: Persona): string | null {
  return outReason(p.idade, [{ field: 'Sobre você', text: p.sobre }, { field: 'Gostos', text: p.gostos?.text ?? '' }], 'Escreva a sua idade, de 18 ou mais, na aba Você.');
}

/** The person can enter the +18 mode with this persona: written age 18 or more, nothing saying otherwise. */
export function personaEligible(p: Persona): boolean {
  return personaOutReason(p) === null;
}

/** A sheet written with terms that pass only in the +18 mode: the character lives only there. */
export function characterNeedsAdultMode(p: Personagem): boolean {
  // 9.0.2: the likes live only in the mode (never in a prompt outside it, never exported), so what is written
  // there cannot push the whole character out of the normal list (it vanished from both lists at once).
  return sheetFields(p).some((f) => f.field !== 'Gostos' && needsAdultMode(f.text));
}

/** Who shows in the list now: in the +18 mode only eligible adults; outside it, never a mode-only sheet. */
export function characterVisible(p: Personagem, adult: boolean): boolean {
  return adult ? characterEligible(p) : !characterNeedsAdultMode(p);
}

/** A +18 group: every member eligible (an empty or minor age, or a missing member, hides the group). */
export function groupEligible(g: Pick<Group, 'characterIds'>, cast: Personagem[]): boolean {
  const byId = new Map(cast.map((p) => [p.id, p]));
  return g.characterIds.length > 0 && g.characterIds.every((id) => {
    const p = byId.get(id);
    return !!p && characterEligible(p);
  });
}

/** A +18 scene: nothing in it says or suggests someone under 18. */
export function sceneEligible(s: Pick<Scene, 'title' | 'summary' | 'text' | 'stages' | 'endCondition' | 'roles' | 'fieldExamples' | 'rules'>): boolean {
  const texts = [s.title, s.summary, s.text, s.endCondition, ...s.stages, ...s.rules, ...Object.values(s.roles), ...Object.values(s.fieldExamples)];
  return !texts.some((t) => hasMinorTerm(t, { sheet: true }));
}
