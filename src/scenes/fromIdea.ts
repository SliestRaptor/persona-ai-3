// 8.1.0: "Gerar cena com IA". One line of idea becomes a whole scene, shown in the editor to review
// before saving. The answer passes the same cleaning as a file, and the word list stops it like a sheet.

import { gerar, type OpcoesGerar } from '../ai/cliente';
import { lerObjetoJson } from '../ai/json';
import { ErroIA } from '../ai/tipos';
import type { Scene } from '../dados/tipos';
import { descreverAchado, moderarCampos } from '../moderacao/palavras';
import { sceneFromObject } from '../servicos/sceneFile';
import { sceneFromIdeaRequest } from './prompt';
import { sceneTexts } from './slots';

export const MAX_IDEA = 400;

/** Reads the AI's answer (Portuguese keys) into a scene. null when it does not fit. */
export function readSceneAnswer(raw: string): Scene | null {
  const o = lerObjetoJson(raw);
  if (!o) return null;
  const rating = o.classificacao === 'romance' ? 'romance' : o.classificacao === 'sensual' ? 'sensual' : 'neutral';
  const amb = (o.ambiente && typeof o.ambiente === 'object' ? o.ambiente : {}) as Record<string, unknown>;
  const s = sceneFromObject({
    title: o.titulo,
    summary: o.descricao,
    text: o.texto,
    rating,
    stages: o.etapas,
    endCondition: o.fim,
    roles: o.papeis,
    fieldExamples: o.exemplos,
    ambient: { hour: amb.hora, weather: amb.clima, place: amb.local },
    rules: o.regras,
    tags: o.tags,
  });
  return s.title && s.text ? s : null;
}

export async function sceneFromIdea(idea: string, opts: Omit<OpcoesGerar, 'mensagens'>): Promise<Scene> {
  const clean = idea.trim().slice(0, MAX_IDEA);
  if (!clean) throw new ErroIA('vazio', 'Escreva a ideia da cena numa linha.');
  const found = moderarCampos([{ campo: 'Ideia', texto: clean }]);
  if (found.length) throw new ErroIA('recusa', `Não dá para criar assim. ${found.map(descreverAchado).join(' ')}`);
  const r = await gerar({ ...opts, mensagens: sceneFromIdeaRequest(clean), maxTokens: opts.maxTokens ?? 1400 });
  const s = readSceneAnswer(r.texto);
  if (!s) throw new ErroIA('vazio', 'A IA não devolveu uma cena que dê para usar. Tente de novo.');
  const blocked = moderarCampos(sceneTexts(s).map((texto) => ({ campo: 'Cena', texto })));
  if (blocked.length) throw new ErroIA('recusa', `A cena que a IA escreveu tem algo que o app não aceita. ${blocked.map(descreverAchado).join(' ')}`);
  return s;
}
