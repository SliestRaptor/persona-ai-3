import { beforeEach, describe, expect, it } from 'vitest';
import { DAILY_BONUS, dayOf, previousDay, SHOP_ITEMS } from './catalogo';
import {
  achievementsView,
  bonusToday,
  buyItem,
  claimBonus,
  equipItem,
  liveStreak,
  missionsView,
  recordGroupEvent,
  recordReply,
  recordSheetSaved,
  resetWallet,
  rewards,
  wallet,
} from './wallet.svelte';

const day = (d: string, h = 12) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).getTime();

beforeEach(() => resetWallet(day('2026-11-27')));

describe('carteira no aparelho (6.0.0)', () => {
  it('a primeira resposta paga a conquista e a sequência começa', () => {
    const got = recordReply(1, day('2026-11-27'));
    expect(got.map((r) => r.name)).toEqual(['Primeira fala']);
    expect(wallet.diamonds).toBe(30);
    expect(wallet.streak).toBe(1);
    expect(wallet.daysActive).toBe(1);
    expect(rewards).toHaveLength(1);
  });

  it('as missões do dia pagam uma vez e começam de novo no dia seguinte', () => {
    for (let i = 0; i < 10; i++) recordReply(1, day('2026-11-27'));
    expect(missionsView(day('2026-11-27')).find((m) => m.id === 'papo-10')?.done).toBe(true);
    const paid = wallet.diamonds;
    recordReply(1, day('2026-11-27'));
    expect(wallet.diamonds).toBe(paid);
    recordReply(2, day('2026-11-27'));
    expect(missionsView(day('2026-11-27')).find((m) => m.id === 'duas-historias')?.done).toBe(true);
    recordSheetSaved(day('2026-11-27'));
    expect(missionsView(day('2026-11-27')).find((m) => m.id === 'mao-na-massa')?.done).toBe(true);
    // Next day: zeroed, and the streak goes on.
    expect(missionsView(day('2026-11-28')).every((m) => !m.done && m.progress === 0)).toBe(true);
    recordReply(1, day('2026-11-28'));
    expect(wallet.streak).toBe(2);
    expect(wallet.today.replies).toBe(1);
  });

  it('um dia sem conversar quebra a sequência', () => {
    recordReply(1, day('2026-11-25'));
    recordReply(1, day('2026-11-26'));
    expect(wallet.streak).toBe(2);
    expect(liveStreak(day('2026-11-28'))).toBe(0);
    recordReply(1, day('2026-11-28'));
    expect(wallet.streak).toBe(1);
  });

  it('o bônus do dia sai uma vez, cresce com a sequência e é maior que antes', () => {
    expect(bonusToday(day('2026-11-27'))).toBe(DAILY_BONUS.base);
    expect(claimBonus(day('2026-11-27'))).toBe(20);
    expect(bonusToday(day('2026-11-27'))).toBeNull();
    expect(() => claimBonus(day('2026-11-27'))).toThrow(/já foi pego/);
    recordReply(1, day('2026-11-27'));
    expect(bonusToday(day('2026-11-28'))).toBe(25);
  });

  it('pegar o bônus conta o dia na sequência, mesmo sem conversar', () => {
    claimBonus(day('2026-11-27'));
    claimBonus(day('2026-11-28'));
    expect(wallet.streak).toBe(2);
    expect(claimBonus(day('2026-11-29'))).toBe(30);
  });

  it('a loja: compra com diamantes, equipa, e a primeira compra paga "Estilo próprio"', () => {
    const item = SHOP_ITEMS.find((i) => i.id === 'balao-nuvem')!;
    expect(() => buyItem(item.id)).toThrow(/insuficientes/);
    wallet.diamonds = item.diamonds;
    buyItem(item.id);
    expect(wallet.owned).toContain(item.id);
    expect(wallet.diamonds).toBe(30);
    expect(achievementsView().find((a) => a.id === 'estilo')?.unlockedAt).toBeTruthy();
    equipItem('balao', item.id);
    expect(wallet.equipped.balao).toBe(item.id);
    expect(() => equipItem('balao', 'balao-carta')).toThrow(/Compre/);
    expect(() => buyItem(item.id)).toThrow(/já tem/);
  });

  it('"Elenco" só conta personagem com cinco respostas', () => {
    for (const id of [1, 2, 3, 4]) for (let i = 0; i < 5; i++) recordReply(id, day('2026-11-27'));
    recordReply(5, day('2026-11-27'));
    expect(achievementsView().find((a) => a.id === 'elenco')?.progress).toBe(4);
    for (let i = 0; i < 4; i++) recordReply(5, day('2026-11-27'));
    expect(achievementsView().find((a) => a.id === 'elenco')?.unlockedAt).toBeTruthy();
  });

  it('dias do calendário do aparelho', () => {
    expect(dayOf(day('2026-11-27', 23))).toBe('2026-11-27');
    expect(previousDay('2026-12-01')).toBe('2026-11-30');
    expect(previousDay('2026-01-01')).toBe('2025-12-31');
  });

  it('grupos (8.0.0): conquistas e missões do grupo', () => {
    const t = day('2026-11-27');
    const ids = (r: { key: string }[]) => r.map((x) => x.key.split(':').at(-1)!);
    expect(ids(recordGroupEvent('created', 3, t))).toContain('primeiro-grupo');
    expect(ids(recordGroupEvent('size', 6, t))).toContain('casa-cheia');
    const whisper = ids(recordGroupEvent('whisper', 0, t));
    expect(whisper).toContain('segredinho');
    expect(whisper).toContain('so-entre-nos');
    expect(ids(recordGroupEvent('call', 0, t))).toContain('todo-mundo-na-linha');
    expect(ids(recordGroupEvent('watched', 0, t))).toContain('plateia');
    expect(ids(recordGroupEvent('scene', 99, t))).not.toContain('cena-comprida');
    expect(ids(recordGroupEvent('scene', 100, t))).toContain('cena-comprida');
    let got: string[] = [];
    for (let i = 0; i < 10; i++) got = got.concat(ids(recordGroupEvent('reply', 0, t)));
    expect(got).toContain('conversa-de-turma');
    expect(got.filter((x) => x === 'conversa-de-turma')).toHaveLength(1);
    // Paid once only.
    expect(ids(recordGroupEvent('created', 2, t))).not.toContain('primeiro-grupo');
  });
});
