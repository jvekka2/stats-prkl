import type { Game } from '../types';
import { DEMO_TEAM_IDS } from './demo';
import { today } from './game';
import { downloadBlob } from './share';
import { exportJson } from './store';

const LAST_KEY = 'stats-prkl:lastBackup';

const lastBackup = () => {
  try { return Number(localStorage.getItem(LAST_KEY)) || 0; } catch { return 0; }
};

export function exportBackup() {
  downloadBlob(new Blob([exportJson()], { type: 'application/json' }), `stats-prkl-${today()}.json`);
  try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch { /* ignore */ }
}

/** A finished real (non-demo) game that changed after the last backup. */
export function needsBackup(game: Game, last = lastBackup()): boolean {
  const demo = [game.home, game.away].every(t => t.teamId != null && DEMO_TEAM_IDS.includes(t.teamId));
  return game.status === 'final' && !demo && game.updatedAt > last;
}
