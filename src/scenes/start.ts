// Starting a play of a scene (8.1.0): who takes each slot, the age lock, the made-up people for empty
// slots, the filled-in script, the starting place and time, and the bridge from the scene before in a
// sequence (its summary and its state; nothing else of it comes along).

import { characterEligible, personaEligible } from '../adult/eligibility';
import { ADULT_PERSONA_NEEDED } from '../servicos/conversa';
import { gerar } from '../ai/cliente';
import { lerObjetoJson, texto } from '../ai/json';
import { nomeDoUsuario } from '../ai/prompt';
import { getGroup, groupLines, newGroupLine, personaForGroup, saveGroup } from '../dados/groups';
import { gravarEstado, listarMensagens, obterPersonagem, saveStorySoFar } from '../dados/repositorio';
import { completarEstado, completeGroup, type Group, type Personagem, type Scene, type SceneExtra, type ScenePlay } from '../dados/tipos';
import { recordSceneEvent } from '../economia/wallet.svelte';
import { promptContext, type GroupSession } from '../group/engine';
import { storyRequest } from '../group/prompt';
import { categoriasEm } from '../moderacao/palavras';
import type { OpcoesDoChat } from '../servicos/conversa';
import { canPlay, effectiveRating, fillText, MAX_SCENE_CAST, sceneShape, type Filling } from './slots';
import { extrasRequest, type EmptySlot } from './prompt';

export interface StartChoice {
  scene: Scene;
  /** Who takes each numbered slot ("char1" -> character id), or null for a made-up person. */
  slots: Record<string, number | null>;
  /** The characters of {char} (the rest). */
  rest: number[];
  fields: Record<string, string>;
  /** Persona profile ('' = the active one). */
  profileId: string;
  narrator: boolean;
  /** The play of the scene before this one, when continuing a sequence. */
  previousGroupId?: number;
}

export class StartError extends Error {}

/** Names used when the AI cannot make up someone (no AI, an error, or an answer that did not fit). */
const SPARE_NAMES = ['Dario Vence', 'Mirela Antal', 'Teodor Brask', 'Lívia Sorne', 'Caetan Wilde', 'Iara Morrow'];

function spare(slot: string, role: string, i: number): SceneExtra {
  return { slot, name: SPARE_NAMES[i % SPARE_NAMES.length]!, age: 30, role, about: role ? `Faz o papel de ${role} nesta cena.` : 'Alguém que faz parte desta cena.' };
}

/** Reads the made-up people from the AI's answer. Under 18 never fits a romance or sensual scene. */
export function readExtras(raw: string, empty: EmptySlot[], adultsOnly: boolean, taken: string[]): SceneExtra[] {
  const o = lerObjetoJson(raw);
  const list = Array.isArray(o?.pessoas) ? (o!.pessoas as unknown[]) : [];
  const out: SceneExtra[] = [];
  empty.forEach((e, i) => {
    const found = list.find((x) => x && typeof x === 'object' && texto((x as Record<string, unknown>).vaga, 12).toLowerCase() === e.slot) ?? list[i];
    const r = (found ?? {}) as Record<string, unknown>;
    const name = texto(r.nome, 40);
    const ageRaw = Number(r.idade);
    const age = Number.isFinite(ageRaw) && ageRaw > 0 && ageRaw < 120 ? Math.round(ageRaw) : null;
    const who = texto(r.quem, 90) || e.role;
    const about = texto(r.jeito, 200);
    const bad = !name || taken.some((t) => t.toLowerCase() === name.toLowerCase()) || categoriasEm(`${name} ${who} ${about}`).length > 0;
    if (bad || (adultsOnly && (age == null || age < 18))) out.push(spare(e.slot, e.role, i));
    else out.push({ slot: e.slot, name, age, role: who, about: about || who });
    taken.push(out[out.length - 1]!.name);
  });
  return out;
}

async function makeExtras(scene: Scene, empty: EmptySlot[], adultsOnly: boolean, castNames: string[], options: OpcoesDoChat, fetchImpl?: typeof fetch): Promise<SceneExtra[]> {
  if (!empty.length) return [];
  if (options.simular) return empty.map((e, i) => spare(e.slot, e.role, i));
  try {
    const r = await gerar({ mensagens: extrasRequest(scene.text, empty, adultsOnly ? 'romance' : 'neutral', castNames), modelo: options.modelo, reserva: options.reserva, chaves: options.chaves, maxTokens: 600, fetchImpl });
    return readExtras(r.texto, empty, adultsOnly, [...castNames]);
  } catch {
    return empty.map((e, i) => spare(e.slot, e.role, i));
  }
}

/** What happened in the play before (for the next scene of a sequence): one summary with names. */
async function summaryOf(previous: Group, options: OpcoesDoChat, fetchImpl?: typeof fetch): Promise<string> {
  const conversa = (await groupLines(previous.id!))[0];
  if (!conversa?.id) return '';
  const lines = await listarMensagens(conversa.id);
  if (options.simular || !lines.length) return conversa.storySoFar ?? '';
  const cast: Personagem[] = [];
  for (const id of previous.characterIds) {
    const p = await obterPersonagem(id);
    if (p) cast.push(p);
  }
  const s: GroupSession = { group: previous, conversa, cast, persona: await personaForGroup(previous), options };
  try {
    const r = await gerar({ mensagens: storyRequest(promptContext(s, false), lines, conversa.storySoFar ?? ''), modelo: options.modelo, reserva: options.reserva, chaves: options.chaves, maxTokens: 500, fetchImpl });
    return r.texto.trim();
  } catch {
    return conversa.storySoFar ?? '';
  }
}

/** Starts a play of the scene and gives back the id of the group that runs it. */
export async function startPlay(choice: StartChoice, options: OpcoesDoChat, fetchImpl?: typeof fetch): Promise<number> {
  const { scene } = choice;
  if (scene.id == null) throw new StartError('Esta cena ainda não foi salva.');
  const shape = sceneShape(scene);
  const rating = effectiveRating(scene);

  const slotIds = shape.slots.map((k) => choice.slots[k] ?? null);
  const restIds = choice.rest.filter((id) => !slotIds.includes(id));
  const ids = [...new Set([...slotIds.filter((x): x is number => x != null), ...restIds])];
  if (!ids.length) throw new StartError('Escolha pelo menos um personagem para a cena.');
  if (ids.length > MAX_SCENE_CAST) throw new StartError(`Uma cena tem no máximo ${MAX_SCENE_CAST} personagens.`);
  if (shape.usesRest && !restIds.length && !shape.slots.length) throw new StartError('Escolha pelo menos um personagem para a cena.');

  const cast: Personagem[] = [];
  for (const id of ids) {
    const p = await obterPersonagem(id);
    if (!p) throw new StartError('Um dos personagens escolhidos não existe mais.');
    cast.push(p);
  }
  const draft = completeGroup({ name: scene.title, characterIds: ids, profileId: choice.profileId });
  const persona = await personaForGroup(draft);
  const check = canPlay(rating, cast, persona);
  if (!check.ok) throw new StartError(check.reason);
  // 9.0.0: a +18 scene is played only by written adults, the persona included, and only by the franco.
  if (scene.adult) {
    if (!options.adult) throw new StartError('Esta cena é do modo +18: ligue o modo nas Configurações para jogar.');
    if (!personaEligible(persona)) throw new StartError(ADULT_PERSONA_NEEDED);
    const out = cast.filter((p) => !characterEligible(p));
    if (out.length) throw new StartError(`Só entra quem tem idade escrita, de 18 anos ou mais: ${out.map((p) => p.nome).join(', ')}.`);
  }

  // The scene before in a sequence: the same made-up people stay in the same slots.
  const previous = choice.previousGroupId != null ? await getGroup(choice.previousGroupId) : undefined;
  const carried = (previous?.play?.extras ?? []).filter((e) => shape.slots.includes(e.slot) && choice.slots[e.slot] == null);
  const empty: EmptySlot[] = shape.slots.filter((k) => choice.slots[k] == null && !carried.some((e) => e.slot === k)).map((k) => ({ slot: k, role: scene.roles[k] ?? '' }));
  const made = await makeExtras(scene, empty, rating !== 'neutral' || !!scene.adult, cast.map((p) => p.nome), options, fetchImpl);
  const extras = [...carried, ...made];

  const nameOfSlot: Record<string, string> = {};
  for (const k of shape.slots) {
    const id = choice.slots[k];
    nameOfSlot[k] = id != null ? (cast.find((p) => p.id === id)?.nome ?? '') : (extras.find((e) => e.slot === k)?.name ?? '');
  }
  const filling: Filling = { slots: nameOfSlot, rest: cast.filter((p) => restIds.includes(p.id!)).map((p) => p.nome), fields: choice.fields };
  const fill = (t: string) => fillText(t, filling).trim();

  const roles: Record<string, string> = {};
  for (const k of shape.slots) {
    const id = choice.slots[k];
    const role = scene.roles[k]?.trim();
    if (id != null && role) roles[String(id)] = fill(role);
  }

  const play: ScenePlay = {
    sceneId: scene.id,
    title: fill(scene.title),
    rating,
    stages: scene.stages.map(fill).filter(Boolean),
    stage: 0,
    endCondition: fill(scene.endCondition),
    rules: scene.rules.map(fill).filter(Boolean),
    roles,
    slots: Object.fromEntries(shape.slots.map((k) => [k, choice.slots[k] ?? null])),
    extras: extras.map((e) => ({ ...e, role: fill(e.role) })),
    fields: { ...choice.fields },
    done: false,
    ...(previous?.id != null ? { previousGroupId: previous.id, chain: (previous.play?.chain ?? 1) + 1 } : { chain: 1 }),
    ...(scene.adult && scene.heatStart != null ? { heatStart: scene.heatStart } : {}),
  };

  const group: Group = completeGroup({
    name: play.title,
    characterIds: ids,
    situation: fill(scene.text),
    where: fill(scene.ambient.place),
    when: [fill(scene.ambient.hour), fill(scene.ambient.weather)].filter(Boolean).join(', '),
    profileId: choice.profileId,
    narrator: choice.narrator || extras.length > 0,
    relations: [],
    play,
    adult: !!scene.adult,
  });
  const gid = await saveGroup(group);
  const conversa = await newGroupLine(gid);

  // The hidden state starts where the scene says; in a sequence, where the one before ended.
  const before = previous?.id != null ? (await groupLines(previous.id))[0] : undefined;
  const estado = completarEstado(before?.estado);
  if (scene.ambient.place.trim()) estado.local = fill(scene.ambient.place);
  if (scene.ambient.weather.trim()) estado.clima = fill(scene.ambient.weather);
  if (scene.ambient.hour.trim()) estado.hora = fill(scene.ambient.hour);
  await gravarEstado(conversa.id!, estado);

  if (previous) {
    const summary = await summaryOf(previous, options, fetchImpl);
    if (summary) await saveStorySoFar(conversa.id!, `Na cena anterior ("${previous.play?.title ?? previous.name}"): ${summary.replace(/\{user\}/gi, nomeDoUsuario(persona))}`, 0);
  }
  recordSceneEvent('played', ids.length);
  return gid;
}
