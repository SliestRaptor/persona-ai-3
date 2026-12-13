// 9.0.0: who may be in the +18 mode. Closed on purpose (rule 5): only a written age of 18 or more counts,
// an empty age is out, and a sheet that says or suggests someone is under 18 is out too.

import { hasMinorTerm, needsAdultMode } from '../moderacao/palavras';
import type { Group, Persona, Personagem, Scene } from '../dados/tipos';

export const ADULT_AGE = 18;

export const isAdultAge = (age: number | null | undefined): boolean => typeof age === 'number' && Number.isFinite(age) && age >= ADULT_AGE;

/** The sheet texts the age lock reads (what the franco would read about the character). */
export function sheetTexts(p: Personagem): string[] {
  return [p.nome, p.papel, p.descricao, p.personalidade, p.aparencia, p.cartao, p.exemplosDeFala, p.primeiraMensagem, p.lore, p.gostos?.text ?? ''];
}

/** A character can be in the +18 mode: written age 18 or more, and nothing in the sheet saying otherwise. */
export function characterEligible(p: Personagem): boolean {
  return isAdultAge(p.idade) && !sheetTexts(p).some(hasMinorTerm);
}

/** The person can enter the +18 mode with this persona: written age 18 or more, nothing saying otherwise. */
export function personaEligible(p: Persona): boolean {
  return isAdultAge(p.idade) && !hasMinorTerm(`${p.sobre}\n${p.gostos?.text ?? ''}`);
}

/** A sheet written with terms that pass only in the +18 mode: the character lives only there. */
export function characterNeedsAdultMode(p: Personagem): boolean {
  return sheetTexts(p).some(needsAdultMode);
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
  return !texts.some(hasMinorTerm);
}
