import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClockState, GameFormat } from '../types';
import * as C from './clock';
import { needsBackup } from './backup';
import { createGame, DEFAULT_FORMAT } from './game';

const idb = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), createStore: vi.fn(() => 'fresh') }));
vi.mock('idb-keyval', () => idb);

describe('period clock', () => {
  const f: GameFormat = DEFAULT_FORMAT;

  it('keeps the time when going to the next period and back', () => {
    const p1: ClockState = { period: 1, elapsedMs: 400_000, runningSince: null };
    const p2 = C.nextPeriod(p1);
    expect(C.elapsed(p2, f)).toBe(0);
    const back = C.prevPeriod({ ...p2, elapsedMs: 30_000 });
    expect(back).toMatchObject({ period: 1, elapsedMs: 400_000, runningSince: null });
    expect(C.nextPeriod(back)).toMatchObject({ period: 2, elapsedMs: 30_000 });
  });
});

describe('storage', () => {
  const stored = { version: 1, teams: [{ id: 't1', updatedAt: 1 }], games: [] };
  const team = { id: 't2', name: 'A', shortName: 'A', color: '#000', players: [], updatedAt: 0 };
  let store: typeof import('./store');

  beforeEach(async () => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.stubGlobal('navigator', {}); // not defined in Node 20
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    idb.set.mockResolvedValue(undefined);
    store = await import('./store');
  });

  it('never writes after a failed load, even when continuing', async () => {
    idb.get.mockRejectedValue(new Error('broken'));
    await store.loadData();
    store.saveTeam(team);
    await vi.runAllTimersAsync();
    store.continueWithoutSaving();
    store.saveTeam(team);
    await vi.runAllTimersAsync();
    expect(idb.set).not.toHaveBeenCalled();
  });

  it('does not replace saved data in an unknown format', async () => {
    idb.get.mockResolvedValue({ version: 2 });
    await store.loadData();
    await vi.runAllTimersAsync();
    expect(idb.set).not.toHaveBeenCalled();
  });

  it('seeds demo teams on first launch', async () => {
    idb.get.mockResolvedValue(undefined);
    await store.loadData();
    await vi.runAllTimersAsync();
    expect(idb.set).toHaveBeenCalledTimes(1);
    expect(store.getData().teams).toHaveLength(2);
  });

  it('retries a failed save on a fresh connection', async () => {
    idb.get.mockResolvedValue(stored);
    await store.loadData();
    idb.set.mockRejectedValueOnce(new Error('connection lost'));
    store.saveTeam(team);
    await vi.runAllTimersAsync();
    expect(idb.set).toHaveBeenCalledTimes(2);
    expect(idb.set.mock.calls[1][1].teams).toHaveLength(2);
  });
});

describe('backup reminder', () => {
  const side = (id: string) => ({ teamId: id, name: id, shortName: id, color: '#000', players: [], goalieId: null });
  const game = { ...createGame('g', side('a'), side('b'), DEFAULT_FORMAT), status: 'final' as const, updatedAt: 100 };

  it('asks only for finished games changed since the last backup', () => {
    expect(needsBackup(game, 50)).toBe(true);
    expect(needsBackup(game, 150)).toBe(false);
    expect(needsBackup({ ...game, status: 'live' }, 50)).toBe(false);
  });
});
