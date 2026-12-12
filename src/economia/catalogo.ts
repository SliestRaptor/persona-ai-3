// Economy catalog: shop items, achievements, daily missions and the daily bonus.
// 6.0.0: everything is free and lives on the device. Diamonds only come from achievements,
// daily missions and the daily bonus (no plans, no paid packs, no ads: those stayed on the
// `com-servidor` branch). Plain data and pure functions only: no DOM, no Svelte, no network.

/** Daily bonus: base, plus a bit per day in a row, capped (6.0.0: raised, it was 5 + 1, up to 15). */
export const DAILY_BONUS = { base: 20, perStreakDay: 5, max: 60 };

export function dailyBonus(streak: number): number {
  return Math.min(DAILY_BONUS.max, DAILY_BONUS.base + Math.max(0, streak - 1) * DAILY_BONUS.perStreakDay);
}

// ---------------------------------------------------------------------------------------------
// Cosmetics. Each slot has a free default; buying unlocks it, equipping applies it.

export type Slot = 'tema' | 'balao' | 'moldura';

export interface ShopItem {
  id: string;
  slot: Slot;
  name: string;
  description: string;
  /** 0 = the free default of the slot. */
  diamonds: number;
}

export const SLOT_NAMES: Record<Slot, string> = {
  tema: 'Cor do app',
  balao: 'Balões da conversa',
  moldura: 'Anel do personagem',
};

export const SHOP_ITEMS: ShopItem[] = [
  { id: 'tema-coral', slot: 'tema', name: 'Coral', description: 'A cor de sempre do P.AI.', diamonds: 0 },
  { id: 'tema-ameixa', slot: 'tema', name: 'Ameixa', description: 'Um roxo quente, de fim de noite.', diamonds: 80 },
  { id: 'tema-jade', slot: 'tema', name: 'Jade', description: 'Verde fundo, calmo.', diamonds: 80 },
  { id: 'tema-ambar', slot: 'tema', name: 'Âmbar', description: 'Dourado de luz de vela.', diamonds: 80 },
  { id: 'tema-aurora', slot: 'tema', name: 'Aurora', description: 'Azul-violeta de céu limpo.', diamonds: 120 },
  { id: 'tema-rubi', slot: 'tema', name: 'Rubi', description: 'Vermelho de vinho.', diamonds: 120 },

  { id: 'balao-padrao', slot: 'balao', name: 'Padrão', description: 'Balões cheios, cantos suaves.', diamonds: 0 },
  { id: 'balao-nuvem', slot: 'balao', name: 'Nuvem', description: 'Bem redondos, quase pílulas.', diamonds: 60 },
  { id: 'balao-carta', slot: 'balao', name: 'Carta', description: 'Cantos retos e uma linha fina, como papel.', diamonds: 60 },
  { id: 'balao-contorno', slot: 'balao', name: 'Contorno', description: 'Só o traço, o fundo da cena aparece.', diamonds: 100 },

  { id: 'moldura-padrao', slot: 'moldura', name: 'Padrão', description: 'O anel de status de sempre.', diamonds: 0 },
  { id: 'moldura-dupla', slot: 'moldura', name: 'Dupla', description: 'Dois anéis finos.', diamonds: 70 },
  { id: 'moldura-dourada', slot: 'moldura', name: 'Dourada', description: 'Um anel de ouro velho.', diamonds: 120 },
  { id: 'moldura-brilho', slot: 'moldura', name: 'Brilho', description: 'Um brilho que respira devagar.', diamonds: 180 },
];

export const DEFAULT_ITEMS: Record<Slot, string> = {
  tema: 'tema-coral',
  balao: 'balao-padrao',
  moldura: 'moldura-padrao',
};

export type Equipped = Record<Slot, string>;

export function findItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.id === id);
}

/** Equipped items from a stored value, falling back to the default of each slot. */
export function normalizeEquipped(raw: unknown): Equipped {
  const out: Equipped = { ...DEFAULT_ITEMS };
  if (raw && typeof raw === 'object') {
    for (const slot of Object.keys(DEFAULT_ITEMS) as Slot[]) {
      const id = (raw as Record<string, unknown>)[slot];
      if (typeof id === 'string' && findItem(id)?.slot === slot) out[slot] = id;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Achievements, counted on the device (6.0.0). A character only counts after five replies with
// it, which keeps the "Elenco" ones from being earned with one line each.

export interface Stats {
  totalChat: number;
  streak: number;
  daysActive: number;
  characters: number;
  items: number;
  // ---- 8.0.0: group chat ----
  groupsCreated: number;
  /** The most characters in one group. */
  biggestGroup: number;
  /** The most messages in one group scene. */
  longestScene: number;
  whispers: number;
  groupCalls: number;
  /** Watch mode runs that went all the way, without being stopped. */
  watchedScenes: number;
  // ---- 8.1.0: scenes ----
  scenesPlayed: number;
  scenesCreated: number;
  /** Scenes closed by their end condition (or their last stage). */
  scenesFinished: number;
  /** Sequences played to the last scene. */
  sequencesDone: number;
  /** The most characters in one play of a scene. */
  biggestSceneCast: number;
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  diamonds: number;
  /** Progress towards the goal, 0..goal. */
  progress: (s: Stats) => number;
  goal: number;
}

const count = (key: keyof Stats) => (s: Stats) => Number(s[key]);

/** 6.0.0: rewards about three times bigger, so the shop is reachable without paying. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'primeira-fala', name: 'Primeira fala', description: 'Mande a sua primeira mensagem.', diamonds: 30, progress: count('totalChat'), goal: 1 },
  { id: 'boa-de-papo', name: 'Boa de papo', description: 'Chegue a 100 mensagens.', diamonds: 80, progress: count('totalChat'), goal: 100 },
  { id: 'maratona', name: 'Maratona', description: 'Chegue a 1.000 mensagens.', diamonds: 250, progress: count('totalChat'), goal: 1000 },
  { id: 'saga', name: 'Saga', description: 'Chegue a 10.000 mensagens.', diamonds: 800, progress: count('totalChat'), goal: 10000 },
  { id: 'tres-dias', name: 'Três dias seguidos', description: 'Converse três dias seguidos.', diamonds: 60, progress: count('streak'), goal: 3 },
  { id: 'semana', name: 'Uma semana inteira', description: 'Converse sete dias seguidos.', diamonds: 150, progress: count('streak'), goal: 7 },
  { id: 'mes', name: 'Um mês de histórias', description: 'Converse trinta dias seguidos.', diamonds: 500, progress: count('streak'), goal: 30 },
  { id: 'cinquenta-dias', name: 'Cinquenta noites', description: 'Converse em cinquenta dias diferentes.', diamonds: 300, progress: count('daysActive'), goal: 50 },
  { id: 'elenco', name: 'Elenco', description: 'Converse com cinco personagens diferentes.', diamonds: 80, progress: count('characters'), goal: 5 },
  { id: 'elenco-completo', name: 'Elenco completo', description: 'Converse com quinze personagens diferentes.', diamonds: 200, progress: count('characters'), goal: 15 },
  { id: 'estilo', name: 'Estilo próprio', description: 'Compre o seu primeiro item na loja.', diamonds: 30, progress: count('items'), goal: 1 },
  // 8.0.0: group chat.
  { id: 'primeiro-grupo', name: 'Turma reunida', description: 'Crie o seu primeiro grupo.', diamonds: 40, progress: count('groupsCreated'), goal: 1 },
  { id: 'casa-cheia', name: 'Casa cheia', description: 'Monte um grupo com seis personagens.', diamonds: 80, progress: count('biggestGroup'), goal: 6 },
  { id: 'cena-comprida', name: 'Cena comprida', description: 'Chegue a 100 mensagens numa cena em grupo.', diamonds: 80, progress: count('longestScene'), goal: 100 },
  { id: 'segredinho', name: 'Segredinho', description: 'Cochiche com alguém num grupo.', diamonds: 30, progress: count('whispers'), goal: 1 },
  { id: 'todo-mundo-na-linha', name: 'Todo mundo na linha', description: 'Faça uma ligação em grupo.', diamonds: 60, progress: count('groupCalls'), goal: 1 },
  { id: 'plateia', name: 'Plateia', description: 'Assista a uma cena inteira, sem interromper.', diamonds: 50, progress: count('watchedScenes'), goal: 1 },
  // 8.1.0: scenes.
  { id: 'primeira-cena', name: 'Luz, câmera', description: 'Jogue a sua primeira cena.', diamonds: 30, progress: count('scenesPlayed'), goal: 1 },
  { id: 'roteirista', name: 'Roteirista', description: 'Crie a sua primeira cena.', diamonds: 40, progress: count('scenesCreated'), goal: 1 },
  { id: 'fim-de-cena', name: 'Fim de cena', description: 'Leve uma cena até o fim dela.', diamonds: 50, progress: count('scenesFinished'), goal: 1 },
  { id: 'temporada', name: 'Temporada completa', description: 'Jogue uma sequência de cenas até a última.', diamonds: 80, progress: count('sequencesDone'), goal: 1 },
  { id: 'elenco-de-cena', name: 'Elenco de peso', description: 'Jogue uma cena com quatro personagens ou mais.', diamonds: 60, progress: count('biggestSceneCast'), goal: 4 },
];

// ---------------------------------------------------------------------------------------------
// Daily missions (6.0.0): they start over every day and pay once each per day.

/** What was done today, for the missions. */
export interface DayCounters {
  replies: number;
  /** Characters talked to today (their ids). */
  characters: number[];
  /** Characters created or edited today. */
  sheets: number;
  /** 8.0.0: character lines in group chats today, and whispers. */
  groupReplies?: number;
  whispers?: number;
  /** 8.1.0: scenes started and scenes finished today. */
  scenesStarted?: number;
  scenesFinished?: number;
}

export interface Mission {
  id: string;
  name: string;
  description: string;
  diamonds: number;
  progress: (d: DayCounters) => number;
  goal: number;
}

export const DAILY_MISSIONS: Mission[] = [
  { id: 'papo-10', name: 'Bom papo', description: 'Converse 10 mensagens hoje.', diamonds: 25, progress: (d) => d.replies, goal: 10 },
  { id: 'papo-40', name: 'Noite longa', description: 'Converse 40 mensagens hoje.', diamonds: 45, progress: (d) => d.replies, goal: 40 },
  { id: 'duas-historias', name: 'Duas histórias', description: 'Converse com dois personagens diferentes hoje.', diamonds: 25, progress: (d) => d.characters.length, goal: 2 },
  { id: 'mao-na-massa', name: 'Mão na massa', description: 'Crie ou edite um personagem hoje.', diamonds: 20, progress: (d) => d.sheets, goal: 1 },
  { id: 'conversa-de-turma', name: 'Conversa de turma', description: 'Ouça 10 falas num grupo hoje.', diamonds: 25, progress: (d) => d.groupReplies ?? 0, goal: 10 },
  { id: 'so-entre-nos', name: 'Só entre nós', description: 'Cochiche com alguém num grupo hoje.', diamonds: 20, progress: (d) => d.whispers ?? 0, goal: 1 },
  { id: 'cena-do-dia', name: 'Cena do dia', description: 'Jogue uma cena hoje.', diamonds: 20, progress: (d) => d.scenesStarted ?? 0, goal: 1 },
  { id: 'fecha-a-cortina', name: 'Fecha a cortina', description: 'Leve uma cena até o fim hoje.', diamonds: 30, progress: (d) => d.scenesFinished ?? 0, goal: 1 },
];

export function unlockedBy(s: Stats): Achievement[] {
  return ACHIEVEMENTS.filter((a) => a.progress(s) >= a.goal);
}

// ---------------------------------------------------------------------------------------------
// Days. 6.0.0: the device's own calendar day (it was Brasília time, to agree with the server).

export function dayOf(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function previousDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayOf(new Date(y!, m! - 1, d! - 1, 12).getTime());
}

/** The streak after being active on `day`. */
export function nextStreak(lastActive: string | null, streak: number, day: string): { streak: number; newDay: boolean } {
  if (lastActive === day) return { streak: Math.max(1, streak), newDay: false };
  if (lastActive === previousDay(day)) return { streak: streak + 1, newDay: true };
  return { streak: 1, newDay: true };
}
