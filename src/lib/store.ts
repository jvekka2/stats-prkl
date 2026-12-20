import { useSyncExternalStore } from 'react';
import { createStore, get, set } from 'idb-keyval';
import type { AppData, Game, Team } from '../types';
import { demoTeams } from './demo';
import { parseRoster } from './roster';

const KEY = 'stats-prkl:data:v1';

let data: AppData = { version: 1, teams: [], games: [] };

/** 'error' = saved data exists or may exist but could not be read: nothing is written until the user decides. */
export type LoadStatus = 'loading' | 'ready' | 'error';
let status: LoadStatus = 'loading';
let memoryOnly = false; // user chose to continue after a failed load; saved data is left untouched
let saveFailed = false;
const listeners = new Set<() => void>();

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function emit() {
  for (const l of listeners) l();
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void writeNow(); }, 150);
}

let store: ReturnType<typeof createStore> | undefined; // undefined = idb-keyval's default connection
let writeSeq = 0;

/** Write the current data. Tries a fresh database connection once, then flags the failure for the UI. */
async function writeNow() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  if (status !== 'ready' || memoryOnly) return;
  const seq = ++writeSeq;
  let ok = true;
  try {
    await set(KEY, data, store);
  } catch (err) {
    console.error('Save failed, retrying', err);
    try {
      store = createStore('keyval-store', 'keyval'); // same database idb-keyval uses by default
      await set(KEY, data, store);
    } catch (err2) {
      console.error('Save failed', err2);
      ok = false;
    }
  }
  // Only the newest write tells whether the latest data is safe.
  if (seq === writeSeq && saveFailed !== !ok) {
    saveFailed = !ok;
    emit();
  }
}

export const retrySave = () => writeNow();

// Flush pending writes when the page is hidden (phone locked, app switched).
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && saveTimer) void writeNow();
  });
}

function update(fn: (d: AppData) => AppData) {
  data = fn(data);
  emit();
  persist();
}

const isAppData = (d: unknown): d is AppData => {
  const x = d as AppData | null;
  return !!x && x.version === 1 && Array.isArray(x.teams) && Array.isArray(x.games);
};

export async function loadData() {
  try {
    const stored = await get<unknown>(KEY);
    if (stored === undefined) {
      // First launch: start with two demo teams so the app can be tried right away.
      data = { ...data, teams: demoTeams(txt => parseRoster(txt, uid)) };
      status = 'ready';
      persist();
    } else if (isAppData(stored)) {
      data = stored;
      status = 'ready';
    } else {
      throw new Error('Saved data has an unknown format');
    }
  } catch (err) {
    console.error('Load failed', err);
    status = 'error';
  }
  emit();
  // Ask the browser not to evict our data under storage pressure.
  navigator.storage?.persist?.().catch(() => undefined);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useData(): AppData {
  return useSyncExternalStore(subscribe, () => data);
}

export const useLoadStatus = () => useSyncExternalStore(subscribe, () => status);

/** True when the latest changes exist only in memory. */
export const useUnsaved = () => useSyncExternalStore(subscribe, () => saveFailed || memoryOnly);
export const isMemoryOnly = () => memoryOnly;

/** After a failed load: use the app without writing, so the unreadable saved data is never overwritten. */
export function continueWithoutSaving() {
  memoryOnly = true;
  status = 'ready';
  data = { ...data, teams: demoTeams(txt => parseRoster(txt, uid)) };
  emit();
}

export const getData = () => data;

// ----- Teams -----
export function saveTeam(team: Team) {
  const t = { ...team, updatedAt: Date.now() };
  update(d => ({
    ...d,
    teams: d.teams.some(x => x.id === t.id) ? d.teams.map(x => (x.id === t.id ? t : x)) : [...d.teams, t]
  }));
}

export function deleteTeam(id: string) {
  update(d => ({ ...d, teams: d.teams.filter(t => t.id !== id) }));
}

/** (Re)add the demo teams; existing demo teams are reset to their original roster. */
export function addDemoTeams() {
  const demos = demoTeams(txt => parseRoster(txt, uid));
  update(d => ({ ...d, teams: [...d.teams.filter(t => !demos.some(x => x.id === t.id)), ...demos] }));
}

// ----- Games -----
export function saveGame(game: Game) {
  const g = { ...game, updatedAt: Date.now() };
  update(d => ({
    ...d,
    games: d.games.some(x => x.id === g.id) ? d.games.map(x => (x.id === g.id ? g : x)) : [g, ...d.games]
  }));
}

export function updateGame(id: string, fn: (g: Game) => Game) {
  const g = data.games.find(x => x.id === id);
  if (g) saveGame(fn(g));
}

export function deleteGame(id: string) {
  update(d => ({ ...d, games: d.games.filter(g => g.id !== id) }));
}

// ----- Backup -----
export function exportJson(): string {
  return JSON.stringify(data, null, 2);
}

export function importJson(text: string, mode: 'merge' | 'replace') {
  const incoming = JSON.parse(text) as AppData;
  if (!incoming || incoming.version !== 1 || !Array.isArray(incoming.teams) || !Array.isArray(incoming.games)) {
    throw new Error('Invalid backup file');
  }
  if (mode === 'replace') {
    update(() => incoming);
    return;
  }
  // Merge: newer version of the same id wins.
  const mergeById = <T extends { id: string; updatedAt: number }>(a: T[], b: T[]) => {
    const m = new Map(a.map(x => [x.id, x]));
    for (const x of b) {
      const cur = m.get(x.id);
      if (!cur || x.updatedAt > cur.updatedAt) m.set(x.id, x);
    }
    return [...m.values()];
  };
  update(d => ({ version: 1, teams: mergeById(d.teams, incoming.teams), games: mergeById(d.games, incoming.games) }));
}
