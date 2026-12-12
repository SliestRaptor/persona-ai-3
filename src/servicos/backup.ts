// Backup e restauração de tudo o que está no aparelho (só na versão do GitHub).
//
// O arquivo leva personagens, conversas, mensagens, memórias, capítulos (desde a 3.0.0) e ajustes.
// Backup antigo, sem capítulos, entra igual: os capítulos se refazem sozinhos depois.
// NUNCA leva chave de API: elas moram no localStorage (`pai3_config`), fora do
// banco, e este arquivo nem lê de lá. Por garantia, ajuste com nome de segredo
// também fica de fora.
//
// Restaurar SUBSTITUI o que há no aparelho. Por isso, antes de apagar qualquer
// coisa, o chamador baixa um backup de segurança do estado atual; se isso falhar,
// a restauração desiste sem tocar em nada.

import { db } from '../dados/db';
import { cleanGenres } from './genres';
import { moderarCampos } from '../moderacao/palavras';
import { completarEstado, completarPersonagem, completeGroup, completeScene, type Group, type Chapter, type Conversa, type Memoria, type Mensagem, type Personagem, type Scene, type Secundario } from '../dados/tipos';
import { blockedIn } from '../scenes/slots';
import { avatarSeguro, ErroDeArquivo } from './arquivo';
import { fichaDoPersonagem, moderarFicha } from './ficha';

export const FORMATO_DO_BACKUP = 'persona-ai-3-backup';
/** 2 (3.0.0): chapters of the long memory. 3 (8.0.0): group chats. 4 (8.1.0): scenes. Older files still restore. */
export const VERSAO_DO_BACKUP = 4;

interface AjusteDoBackup {
  chave: string;
  valor: unknown;
}

export interface ArquivoDeBackup {
  formato: typeof FORMATO_DO_BACKUP;
  versao: number;
  geradoEm: string;
  personagens: Personagem[];
  conversas: Conversa[];
  mensagens: Mensagem[];
  memorias: Memoria[];
  chapters: Chapter[];
  /** 8.0.0. */
  groups: Group[];
  /** 8.1.0. */
  scenes: Scene[];
  ajustes: AjusteDoBackup[];
}

const NOME_DE_SEGREDO = /chave|key|token|segredo|secret|senha|password|pai3_config/i;

export async function montarBackup(agora: () => Date = () => new Date()): Promise<ArquivoDeBackup> {
  const [personagens, conversas, mensagens, memorias, chapters, groups, scenes, ajustes] = await Promise.all([
    db.personagens.toArray(),
    db.conversas.toArray(),
    db.mensagens.toArray(),
    db.memorias.toArray(),
    db.chapters.toArray(),
    db.groups.toArray(),
    db.scenes.toArray(),
    db.ajustes.toArray(),
  ]);
  return {
    formato: FORMATO_DO_BACKUP,
    versao: VERSAO_DO_BACKUP,
    geradoEm: agora().toISOString(),
    personagens,
    conversas,
    mensagens,
    memorias,
    chapters,
    groups,
    scenes,
    ajustes: ajustes.filter((a) => !NOME_DE_SEGREDO.test(a.chave)).map((a) => ({ chave: a.chave, valor: a.valor })),
  };
}

export async function exportarBackup(agora?: () => Date): Promise<string> {
  return JSON.stringify(await montarBackup(agora));
}

export function nomeDoBackup(agora: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `persona-ai-3-backup-${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}-${p(agora.getHours())}${p(agora.getMinutes())}.json`;
}

export interface ResultadoDaRestauracao {
  personagens: number;
  conversas: number;
  mensagens: number;
  memorias: number;
  /** 8.0.0. */
  grupos: number;
  /** 8.1.0. */
  cenas: number;
  /** Personagens que a moderação de texto barrou (não entraram). */
  ignorados: string[];
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Lê o arquivo e confere a forma; não mexe no banco. */
export function lerBackup(conteudo: string): ArquivoDeBackup {
  let dados: unknown;
  try {
    dados = JSON.parse(conteudo);
  } catch {
    throw new ErroDeArquivo('Esse arquivo não é um backup do Persona AI 3 (não consegui ler).');
  }
  if (!ehObjeto(dados) || dados.formato !== FORMATO_DO_BACKUP) throw new ErroDeArquivo('Esse arquivo não é um backup do Persona AI 3.');
  if (typeof dados.versao !== 'number' || dados.versao > VERSAO_DO_BACKUP)
    throw new ErroDeArquivo('Esse backup foi feito por uma versão mais nova do app. Atualize o app e tente de novo.');
  const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  return {
    formato: FORMATO_DO_BACKUP,
    versao: dados.versao,
    geradoEm: typeof dados.geradoEm === 'string' ? dados.geradoEm : '',
    personagens: lista(dados.personagens).filter(ehObjeto) as unknown as Personagem[],
    conversas: lista(dados.conversas).filter(ehObjeto) as unknown as Conversa[],
    mensagens: lista(dados.mensagens).filter(ehObjeto) as unknown as Mensagem[],
    memorias: lista(dados.memorias).filter(ehObjeto) as unknown as Memoria[],
    chapters: lista(dados.chapters).filter(ehObjeto) as unknown as Chapter[],
    groups: lista(dados.groups).filter(ehObjeto) as unknown as Group[],
    scenes: lista(dados.scenes).filter(ehObjeto) as unknown as Scene[],
    ajustes: lista(dados.ajustes).filter(ehObjeto).map((a) => ({ chave: String(a.chave ?? ''), valor: a.valor })),
  };
}

/**
 * Troca tudo o que há no aparelho pelo conteúdo do backup.
 * `guardarSeguranca` recebe o backup do estado ATUAL (texto) e precisa baixá-lo;
 * se lançar erro, nada é apagado.
 */
export async function restaurarBackup(
  conteudo: string,
  guardarSeguranca: (texto: string, nome: string) => void | Promise<void>,
): Promise<ResultadoDaRestauracao> {
  const b = lerBackup(conteudo);

  // Personagens: só valem os com id numérico e que passam pela moderação.
  const ignorados: string[] = [];
  const personagens: Personagem[] = [];
  const idsValidos = new Set<number>();
  for (const bruto of b.personagens) {
    const id = numero(bruto.id);
    if (id == null || typeof bruto.nome !== 'string' || !bruto.nome.trim()) continue;
    const p = completarPersonagem({ ...bruto, nome: bruto.nome, avatar: avatarSeguro(bruto.avatar), genres: cleanGenres((bruto as { genres?: unknown }).genres) });
    if (p.origem !== 'teste' && moderarFicha(fichaDoPersonagem(p)).length > 0) {
      ignorados.push(p.nome);
      continue;
    }
    personagens.push({ ...p, id });
    idsValidos.add(id);
  }

  // 8.0.0: groups keep only characters that came in; their texts pass the word list like a sheet.
  const groups: Group[] = [];
  for (const bruto of b.groups) {
    const id = numero(bruto.id);
    if (id == null || !Array.isArray(bruto.characterIds)) continue;
    const g = completeGroup({ ...bruto, name: typeof bruto.name === 'string' ? bruto.name : '', characterIds: bruto.characterIds.filter((x) => idsValidos.has(Number(x))).map(Number) });
    const play = g.play;
    const playTexts = play ? [play.title, ...play.stages, play.endCondition, ...play.rules, ...Object.values(play.roles), ...play.extras.flatMap((e) => [e.name, e.role, e.about])] : [];
    const texts = [g.name, g.situation, g.where, g.when, g.userRole, ...g.relations.map((r) => r.kind), ...playTexts].map((texto) => ({ campo: 'Grupo', texto: String(texto ?? '') }));
    if (moderarCampos(texts).length) {
      ignorados.push(g.name || 'um grupo');
      continue;
    }
    const keep = new Set(g.characterIds);
    groups.push({
      ...g,
      id,
      relations: g.relations.filter((r) => keep.has(r.a) && keep.has(r.b)),
      scene: { ...g.scene, presentIds: g.scene.presentIds.filter((x) => keep.has(x)) },
    });
  }
  const idsDeGrupo = new Set(groups.map((g) => g.id!));

  // 8.1.0: scenes pass the word list like a sheet; a blocked one stays out.
  const scenes: Scene[] = [];
  for (const bruto of b.scenes) {
    const id = numero(bruto.id);
    if (id == null || typeof bruto.title !== 'string' || !bruto.title.trim()) continue;
    const sc = completeScene({ ...bruto, title: bruto.title, cover: avatarSeguro(bruto.cover) });
    if (blockedIn(sc).length) {
      ignorados.push(sc.title);
      continue;
    }
    scenes.push({ ...sc, id });
  }

  const conversas = b.conversas
    .filter((c) => numero(c.id) != null && (idsValidos.has(Number(c.personagemId)) || (c.groupId != null && idsDeGrupo.has(Number(c.groupId)))))
    .map((c) => ({
      ...c,
      estado: c.estado ? completarEstado(c.estado) : undefined,
      secundarios: Array.isArray(c.secundarios) ? (c.secundarios as Secundario[]) : undefined,
    }));
  const idsDeConversa = new Set(conversas.map((c) => c.id as number));
  const mensagens = b.mensagens.filter((m) => numero(m.id) != null && idsDeConversa.has(Number(m.conversaId)) && typeof m.texto === 'string');
  const memorias = b.memorias.filter(
    (m) => numero(m.id) != null && idsValidos.has(Number(m.personagemId)) && typeof m.texto === 'string' && (m.groupId == null || idsDeGrupo.has(Number(m.groupId))),
  );
  const chapters = b.chapters
    .filter((c) => numero(c.id) != null && idsDeConversa.has(Number(c.conversaId)) && typeof c.summary === 'string' && numero(c.fromId) != null && numero(c.toId) != null)
    .map((c) => ({ ...c, level: c.level === 1 ? (1 as const) : (0 as const), facts: Array.isArray(c.facts) ? c.facts : [], milestones: Array.isArray(c.milestones) ? c.milestones : [] }));
  const ajustes = b.ajustes.filter((a) => a.chave && !NOME_DE_SEGREDO.test(a.chave));

  // Rede de segurança: sem o backup do estado atual baixado, não apaga nada.
  const atual = await exportarBackup();
  try {
    await guardarSeguranca(atual, nomeDoBackup().replace('backup-', 'backup-antes-de-restaurar-'));
  } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e);
    throw new ErroDeArquivo(`Não consegui guardar o backup de segurança antes de restaurar, então não mexi em nada (${motivo}).`);
  }

  await db.transaction('rw', [db.personagens, db.conversas, db.mensagens, db.memorias, db.chapters, db.groups, db.scenes, db.ajustes], async () => {
    await Promise.all([db.personagens.clear(), db.conversas.clear(), db.mensagens.clear(), db.memorias.clear(), db.chapters.clear(), db.groups.clear(), db.scenes.clear(), db.ajustes.clear()]);
    await db.groups.bulkAdd(groups);
    await db.scenes.bulkAdd(scenes);
    await db.personagens.bulkAdd(personagens);
    await db.conversas.bulkAdd(conversas);
    await db.mensagens.bulkAdd(mensagens);
    await db.memorias.bulkAdd(memorias);
    await db.chapters.bulkAdd(chapters);
    await db.ajustes.bulkAdd(ajustes);
  });

  return { personagens: personagens.length, conversas: conversas.length, mensagens: mensagens.length, memorias: memorias.length, grupos: groups.length, cenas: scenes.length, ignorados };
}
