// The wallet on the device (6.0.0): diamonds, items, achievements, daily missions and the daily
// bonus. It used to live on the P.AI server; now it is one small record in localStorage, gone
// with "Apagar todos os dados". Nothing here talks to the network.

import {
  ACHIEVEMENTS,
  DAILY_MISSIONS,
  dailyBonus,
  dayOf,
  DEFAULT_ITEMS,
  findItem,
  nextStreak,
  normalizeEquipped,
  previousDay,
  type DayCounters,
  type Equipped,
  type Slot,
  type Stats,
  unlockedBy,
} from './catalogo';

const STORE = 'pai3_carteira';
/** Replies with a character before it counts as "talked to" for the achievements. */
export const CHARACTER_MIN_REPLIES = 5;
const LEDGER_SIZE = 30;

export interface WalletData {
  diamonds: number;
  owned: string[];
  equipped: Equipped;
  /** Achievement id -> when it was unlocked. */
  achievements: Record<string, number>;
  totalChat: number;
  streak: number;
  lastActiveDay: string | null;
  daysActive: number;
  /** Character id -> replies with it (for "Elenco"). */
  repliesByCharacter: Record<string, number>;
  bonusDay: string | null;
  /** The day the counters below belong to. */
  day: string;
  today: DayCounters;
  /** Missions already paid today. */
  missionsPaid: string[];
  ledger: { delta: number; reason: string; at: number }[];
  /** 8.0.0: what the group achievements count. */
  group: GroupCounters;
  /** 8.1.0: what the scene achievements count. */
  scenes: SceneCounters;
}

export interface SceneCounters {
  played: number;
  created: number;
  finished: number;
  sequences: number;
  biggest: number;
}

const NO_SCENES: SceneCounters = { played: 0, created: 0, finished: 0, sequences: 0, biggest: 0 };

export interface GroupCounters {
  created: number;
  biggest: number;
  longestScene: number;
  whispers: number;
  calls: number;
  watched: number;
}

const NO_GROUPS: GroupCounters = { created: 0, biggest: 0, longestScene: 0, whispers: 0, calls: 0, watched: 0 };

/** Something just earned, for the little notice. */
export interface Reward {
  key: string;
  name: string;
  diamonds: number;
  kind: 'conquista' | 'missao';
}

function emptyDay(day: string): Pick<WalletData, 'day' | 'today' | 'missionsPaid'> {
  return { day, today: { replies: 0, characters: [], sheets: 0, groupReplies: 0, whispers: 0 }, missionsPaid: [] };
}

function fresh(now: number): WalletData {
  return {
    diamonds: 0,
    owned: [],
    equipped: { ...DEFAULT_ITEMS },
    achievements: {},
    totalChat: 0,
    streak: 0,
    lastActiveDay: null,
    daysActive: 0,
    repliesByCharacter: {},
    bonusDay: null,
    ...emptyDay(dayOf(now)),
    ledger: [],
    group: { ...NO_GROUPS },
    scenes: { ...NO_SCENES },
  };
}

function load(now: number): WalletData {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<WalletData>;
      const base = fresh(now);
      return { ...base, ...saved, equipped: normalizeEquipped(saved.equipped), today: { ...base.today, ...saved.today }, group: { ...NO_GROUPS, ...(saved.group ?? {}) }, scenes: { ...NO_SCENES, ...(saved.scenes ?? {}) } };
    }
  } catch {
    // Blocked or broken storage: start from zero, nothing worse.
  }
  return fresh(now);
}

export const wallet: WalletData = $state(load(Date.now()));
/** Rewards earned since the last look, for the notice. */
export const rewards: Reward[] = $state([]);

function save(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(wallet));
  } catch {
    console.warn('[carteira] não foi possível guardar neste navegador.');
  }
}

/** Starts a new day's missions when the date turned. */
function rollDay(now: number): void {
  const day = dayOf(now);
  if (wallet.day !== day) Object.assign(wallet, emptyDay(day));
}

function credit(delta: number, reason: string, now: number): void {
  wallet.diamonds += delta;
  wallet.ledger = [{ delta, reason, at: now }, ...wallet.ledger].slice(0, LEDGER_SIZE);
}

export function statsNow(): Stats {
  return {
    totalChat: wallet.totalChat,
    streak: wallet.streak,
    daysActive: wallet.daysActive,
    characters: Object.values(wallet.repliesByCharacter).filter((n) => n >= CHARACTER_MIN_REPLIES).length,
    items: wallet.owned.length,
    groupsCreated: wallet.group.created,
    biggestGroup: wallet.group.biggest,
    longestScene: wallet.group.longestScene,
    whispers: wallet.group.whispers,
    groupCalls: wallet.group.calls,
    watchedScenes: wallet.group.watched,
    scenesPlayed: wallet.scenes.played,
    scenesCreated: wallet.scenes.created,
    scenesFinished: wallet.scenes.finished,
    sequencesDone: wallet.scenes.sequences,
    biggestSceneCast: wallet.scenes.biggest,
  };
}

/** Pays what the counters now reach (achievements once, missions once a day). */
function grant(now: number): Reward[] {
  const got: Reward[] = [];
  for (const a of unlockedBy(statsNow())) {
    if (wallet.achievements[a.id]) continue;
    wallet.achievements[a.id] = now;
    credit(a.diamonds, `Conquista: ${a.name}`, now);
    got.push({ key: `a:${a.id}`, name: a.name, diamonds: a.diamonds, kind: 'conquista' });
  }
  for (const m of DAILY_MISSIONS) {
    if (wallet.missionsPaid.includes(m.id) || m.progress(wallet.today) < m.goal) continue;
    wallet.missionsPaid = [...wallet.missionsPaid, m.id];
    credit(m.diamonds, `Missão: ${m.name}`, now);
    got.push({ key: `m:${wallet.day}:${m.id}`, name: m.name, diamonds: m.diamonds, kind: 'missao' });
  }
  if (got.length) rewards.push(...got);
  return got;
}

/** One reply of a character to the person: totals, streak, today's counters, then rewards. */
export function recordReply(characterId: number | undefined, now = Date.now()): Reward[] {
  rollDay(now);
  const day = wallet.day;
  const s = nextStreak(wallet.lastActiveDay, wallet.streak, day);
  wallet.totalChat += 1;
  wallet.streak = s.streak;
  if (s.newDay) wallet.daysActive += 1;
  wallet.lastActiveDay = day;
  wallet.today.replies += 1;
  if (characterId != null) {
    const key = String(characterId);
    wallet.repliesByCharacter[key] = (wallet.repliesByCharacter[key] ?? 0) + 1;
    if (!wallet.today.characters.includes(characterId)) wallet.today.characters = [...wallet.today.characters, characterId];
  }
  const got = grant(now);
  save();
  return got;
}

export type GroupEvent = 'created' | 'size' | 'reply' | 'whisper' | 'call' | 'watched' | 'scene';

/**
 * 8.0.0: something happened in a group chat. `value` is the group's size for 'created' and the scene's
 * message count for 'scene'.
 */
export function recordGroupEvent(kind: GroupEvent, value = 0, now = Date.now()): Reward[] {
  rollDay(now);
  const g = { ...NO_GROUPS, ...wallet.group };
  if (kind === 'created') {
    g.created += 1;
    g.biggest = Math.max(g.biggest, value);
  } else if (kind === 'size') g.biggest = Math.max(g.biggest, value);
  else if (kind === 'reply') wallet.today = { ...wallet.today, groupReplies: (wallet.today.groupReplies ?? 0) + 1 };
  else if (kind === 'whisper') {
    g.whispers += 1;
    wallet.today = { ...wallet.today, whispers: (wallet.today.whispers ?? 0) + 1 };
  } else if (kind === 'call') g.calls += 1;
  else if (kind === 'watched') g.watched += 1;
  else if (kind === 'scene') g.longestScene = Math.max(g.longestScene, value);
  wallet.group = g;
  const got = grant(now);
  save();
  return got;
}

export type SceneEvent = 'played' | 'created' | 'finished' | 'sequence';

/** 8.1.0: something happened with a scene. `value` is the cast size for 'played'. */
export function recordSceneEvent(kind: SceneEvent, value = 0, now = Date.now()): Reward[] {
  rollDay(now);
  const c = { ...NO_SCENES, ...wallet.scenes };
  if (kind === 'played') {
    c.played += 1;
    c.biggest = Math.max(c.biggest, value);
    wallet.today = { ...wallet.today, scenesStarted: (wallet.today.scenesStarted ?? 0) + 1 };
  } else if (kind === 'created') c.created += 1;
  else if (kind === 'finished') {
    c.finished += 1;
    wallet.today = { ...wallet.today, scenesFinished: (wallet.today.scenesFinished ?? 0) + 1 };
  } else if (kind === 'sequence') c.sequences += 1;
  wallet.scenes = c;
  const got = grant(now);
  save();
  return got;
}

/** A character created or edited (for the "Mão na massa" mission). */
export function recordSheetSaved(now = Date.now()): Reward[] {
  rollDay(now);
  wallet.today.sheets += 1;
  const got = grant(now);
  save();
  return got;
}

/** A streak only counts while it is alive: active today or yesterday. */
export function liveStreak(now = Date.now()): number {
  const day = dayOf(now);
  return wallet.lastActiveDay === day || wallet.lastActiveDay === previousDay(day) ? wallet.streak : 0;
}

/** Today's bonus, or null if it was already taken. */
export function bonusToday(now = Date.now()): number | null {
  const day = dayOf(now);
  if (wallet.bonusDay === day) return null;
  // Opening the app today counts today in the streak, even before chatting.
  return dailyBonus(nextStreak(wallet.lastActiveDay, wallet.streak, day).streak);
}

export function claimBonus(now = Date.now()): number {
  const amount = bonusToday(now);
  if (amount === null) throw new Error('O bônus de hoje já foi pego. Volta amanhã.');
  const day = dayOf(now);
  // Taking the bonus is opening the app today: it counts in the streak, as the amount assumed.
  const s = nextStreak(wallet.lastActiveDay, wallet.streak, day);
  wallet.streak = s.streak;
  if (s.newDay) wallet.daysActive += 1;
  wallet.lastActiveDay = day;
  wallet.bonusDay = day;
  credit(amount, 'Bônus do dia', now);
  save();
  return amount;
}

export function owns(itemId: string): boolean {
  return wallet.owned.includes(itemId) || findItem(itemId)?.diamonds === 0;
}

export function buyItem(itemId: string, now = Date.now()): void {
  const item = findItem(itemId);
  if (!item || item.diamonds <= 0) throw new Error('Esse item não está à venda.');
  if (wallet.owned.includes(itemId)) throw new Error('Você já tem esse item.');
  if (wallet.diamonds < item.diamonds) throw new Error('Diamantes insuficientes.');
  wallet.owned = [...wallet.owned, itemId];
  credit(-item.diamonds, `Loja: ${item.name}`, now);
  grant(now);
  save();
}

export function equipItem(slot: Slot, itemId: string): void {
  const item = findItem(itemId);
  if (!item || item.slot !== slot) throw new Error('Esse item não serve aí.');
  if (!owns(itemId)) throw new Error('Compre o item antes de usar.');
  wallet.equipped = { ...wallet.equipped, [slot]: itemId };
  applyLook(wallet.equipped);
  save();
}

export function achievementsView(): { id: string; unlockedAt: number | null; progress: number; goal: number }[] {
  const s = statsNow();
  return ACHIEVEMENTS.map((a) => ({ id: a.id, unlockedAt: wallet.achievements[a.id] ?? null, progress: Math.min(a.goal, a.progress(s)), goal: a.goal }));
}

export function missionsView(now = Date.now()): { id: string; done: boolean; progress: number; goal: number }[] {
  // Read-only: a new day shows zeroed counters without writing anything yet.
  const today = wallet.day === dayOf(now) ? wallet.today : emptyDay(dayOf(now)).today;
  const paid = wallet.day === dayOf(now) ? wallet.missionsPaid : [];
  return DAILY_MISSIONS.map((m) => ({ id: m.id, done: paid.includes(m.id), progress: Math.min(m.goal, m.progress(today)), goal: m.goal }));
}

export function dismissReward(key?: string): void {
  const i = key ? rewards.findIndex((r) => r.key === key) : 0;
  if (i >= 0) rewards.splice(i, 1);
}

/** Starts over from zero (used by "Apagar todos os dados"). */
export function resetWallet(now = Date.now()): void {
  Object.assign(wallet, fresh(now));
  rewards.splice(0);
  try {
    localStorage.removeItem(STORE);
  } catch {
    // Nothing to remove.
  }
  applyLook(wallet.equipped);
}

// ---------------------------------------------------------------------------------------------
// The look: equipped cosmetics become attributes on <html> that app.css reads.

/** Attribute on <html> for each slot. `data-tema` is taken (light/dark), so the colour is `data-cor`. */
const ATTRIBUTE: Record<Slot, string> = { tema: 'cor', balao: 'balao', moldura: 'moldura' };

export function applyLook(e: Equipped): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const slot of Object.keys(e) as Slot[]) root.dataset[ATTRIBUTE[slot]] = e[slot].replace(`${slot}-`, '');
}
