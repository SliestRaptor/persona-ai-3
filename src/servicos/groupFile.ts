// 8.0.0: a group as a file. Like a character's .pai3.json, it carries the setup, not the conversation:
// the group (situation, scenario, role, relations, switches) and the sheets of its characters.
// Importing passes every text through the word list; a blocked sheet or field stops the import.

import { db } from '../dados/db';
import { saveGroup } from '../dados/groups';
import { listarPersonagens } from '../dados/repositorio';
import { completarPersonagem, completeGroup, MAX_GROUP, MIN_GROUP, type Group, type Personagem } from '../dados/tipos';
import { descreverAchado, moderarCampos, type Achado } from '../moderacao/palavras';
import { ErroDeArquivo, fichaDeObjeto } from './arquivo';
import { fichaDoPersonagem, limparFicha, moderarFicha, type Ficha } from './ficha';

export const GROUP_FORMAT = 'persona-ai-3-grupo';
export const GROUP_FILE_VERSION = 1;

interface GroupFileBody {
  name: string;
  situation: string;
  where: string;
  when: string;
  userRole: string;
  narrator: boolean;
  /** Pairs by position in `personagens`. */
  relations: { a: number; b: number; kind: string }[];
}

export interface GroupFile {
  formato: typeof GROUP_FORMAT;
  versao: number;
  grupo: GroupFileBody;
  personagens: Ficha[];
}

export function exportGroup(group: Group, cast: Personagem[]): string {
  const index = new Map(cast.map((p, i) => [p.id!, i]));
  const body: GroupFileBody = {
    name: group.name,
    situation: group.situation,
    where: group.where,
    when: group.when,
    userRole: group.userRole,
    narrator: group.narrator,
    relations: group.relations.filter((r) => index.has(r.a) && index.has(r.b)).map((r) => ({ a: index.get(r.a)!, b: index.get(r.b)!, kind: r.kind })),
  };
  const file: GroupFile = { formato: GROUP_FORMAT, versao: GROUP_FILE_VERSION, grupo: body, personagens: cast.map((p) => {
    // 9.0.0: the likes of the +18 mode stay on the device.
    const { gostos: _likes, ...f } = fichaDoPersonagem(completarPersonagem(p));
    return f;
  }) };
  return JSON.stringify(file, null, 2);
}

export function groupFileName(name: string): string {
  const base =
    name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'grupo';
  return `${base}.grupo.pai3.json`;
}

export function isGroupFile(data: unknown): boolean {
  return !!data && typeof data === 'object' && (data as { formato?: unknown }).formato === GROUP_FORMAT;
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export interface ReadGroup {
  body: GroupFileBody;
  sheets: Ficha[];
  blocked: Achado[];
}

/** Reads and checks the file; touches nothing. */
export function readGroupFile(data: Record<string, unknown>): ReadGroup {
  if (!isGroupFile(data)) throw new ErroDeArquivo('Este arquivo não é de um grupo do P.AI 3.');
  const v = typeof data.versao === 'number' ? data.versao : 0;
  if (v < 1 || v > GROUP_FILE_VERSION) throw new ErroDeArquivo('Este arquivo é de uma versão do P.AI 3 que este app não conhece.');
  const g = (data.grupo && typeof data.grupo === 'object' ? data.grupo : {}) as Record<string, unknown>;
  const raw = Array.isArray(data.personagens) ? data.personagens : [];
  const sheets = raw
    .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
    .slice(0, MAX_GROUP)
    .map((p) => limparFicha(fichaDeObjeto(p)))
    .filter((f) => f.nome);
  if (sheets.length < MIN_GROUP) throw new ErroDeArquivo('O arquivo precisa de pelo menos dois personagens.');
  const relations = (Array.isArray(g.relations) ? g.relations : [])
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
    .map((r) => ({ a: Number(r.a), b: Number(r.b), kind: str(r.kind, 80) }))
    .filter((r) => Number.isInteger(r.a) && Number.isInteger(r.b) && r.a !== r.b && r.a >= 0 && r.b >= 0 && r.a < sheets.length && r.b < sheets.length && r.kind);
  const body: GroupFileBody = {
    name: str(g.name, 60),
    situation: str(g.situation, 1500),
    where: str(g.where, 120),
    when: str(g.when, 120),
    userRole: str(g.userRole, 200),
    narrator: g.narrator !== false,
    relations,
  };
  const blocked = [
    ...moderarCampos([
      { campo: 'Nome do grupo', texto: body.name },
      { campo: 'Situação', texto: body.situation },
      { campo: 'Onde', texto: body.where },
      { campo: 'Quando', texto: body.when },
      { campo: 'Seu papel', texto: body.userRole },
      ...relations.map((r) => ({ campo: 'Relações', texto: r.kind })),
    ]),
    ...sheets.flatMap((f) => moderarFicha(f).map((a) => ({ ...a, campo: `${f.nome}, ${a.campo}` }))),
  ];
  return { body, sheets, blocked };
}

/**
 * Creates the group. A character that already exists here with the same name and description is
 * reused; any other one is created from its sheet.
 */
export async function importGroup(read: ReadGroup): Promise<number> {
  if (read.blocked.length) throw new ErroDeArquivo(`Não deu para importar: ${read.blocked.map(descreverAchado).join(' ')}`);
  const existing = await listarPersonagens(true);
  const ids: number[] = [];
  for (const f of read.sheets) {
    const same = existing.find((p) => p.nome.trim() === f.nome.trim() && p.descricao.trim() === f.descricao.trim());
    if (same?.id != null) {
      ids.push(same.id);
      continue;
    }
    const p = completarPersonagem({ ...f, origem: 'usuario', criadoEm: Date.now() });
    ids.push((await db.personagens.add(p)) as number);
  }
  const unique = [...new Set(ids)];
  const b = read.body;
  const group = completeGroup({
    name: b.name || read.sheets.map((f) => f.nome.split(/\s+/)[0]).join(', '),
    characterIds: unique,
    situation: b.situation || '{user} chega e encontra todo mundo junto.',
    where: b.where,
    when: b.when,
    userRole: b.userRole,
    narrator: b.narrator,
    relations: b.relations.map((r) => ({ a: ids[r.a]!, b: ids[r.b]!, kind: r.kind })).filter((r) => r.a !== r.b),
  });
  return saveGroup(group);
}
