import { GameMode, LeaderboardEntry } from './types';

const LEADERBOARD_KEY = 'prism_breaker_leaderboard_v1';
const LAST_CALLSIGN_KEY = 'prism_breaker_callsign_v1';
const MAX_ENTRIES = 10;

export function getLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is LeaderboardEntry =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.score === 'number' &&
          typeof item.name === 'string'
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function getTopScore(): number {
  const entries = getLeaderboard();
  return entries.length > 0 ? entries[0].score : 0;
}

export function isQualifyingScore(score: number): boolean {
  if (score <= 0) return false;
  const entries = getLeaderboard();
  if (entries.length < MAX_ENTRIES) return true;
  return score > entries[entries.length - 1].score;
}

export function saveLeaderboardScore(params: {
  name: string;
  score: number;
  stage: number;
  maxCombo: number;
  mode: GameMode;
}): LeaderboardEntry[] {
  const cleanName = params.name.trim().slice(0, 12) || 'ACE';
  try {
    localStorage.setItem(LAST_CALLSIGN_KEY, cleanName);
  } catch {
    // ignore
  }

  const existing = getLeaderboard();
  const entry: LeaderboardEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    score: Math.round(params.score),
    stage: params.stage,
    maxCombo: params.maxCombo,
    mode: params.mode,
    date: new Date().toISOString().slice(0, 10),
  };

  const next = [...existing, entry]
    .sort((a, b) => b.score - a.score || b.stage - a.stage)
    .slice(0, MAX_ENTRIES);

  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}

export function getSavedCallsign(): string {
  try {
    return localStorage.getItem(LAST_CALLSIGN_KEY) || '';
  } catch {
    return '';
  }
}

export function clearLeaderboard(): void {
  try {
    localStorage.removeItem(LEADERBOARD_KEY);
  } catch {
    // ignore
  }
}
