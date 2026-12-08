import {
  AdminStatePayload,
  GameRecord,
  LeaderboardPayload,
  MatchDetailPayload,
  TournamentPayload,
} from '../types';

const VOTER_TOKEN_KEY = 'chess_oddworks_voter_token';
const NICKNAME_KEY = 'chess_oddworks_nickname';
const CONTROL_BASE = '/api/v1/boards/9c4f2b8e';

export function getOrCreateVoterToken(): string {
  try {
    const existing = localStorage.getItem(VOTER_TOKEN_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
    localStorage.setItem(VOTER_TOKEN_KEY, generated);
    return generated;
  } catch {
    return 'fallback-voter-token';
  }
}

export function getSavedNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setSavedNickname(nickname: string): void {
  try {
    if (nickname) {
      localStorage.setItem(NICKNAME_KEY, nickname);
    } else {
      localStorage.removeItem(NICKNAME_KEY);
    }
  } catch {
    // ignore
  }
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getOrCreateVoterToken();
  const headers = new Headers(init?.headers);
  headers.set('X-Voter-Token', token);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'same-origin',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // plain text 404 or error
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export function fetchTournament(): Promise<TournamentPayload> {
  return apiFetch<TournamentPayload>('/api/tournament');
}

export function fetchMatchDetail(matchId: string): Promise<MatchDetailPayload> {
  return apiFetch<MatchDetailPayload>(`/api/matches/${encodeURIComponent(matchId)}`);
}

export function submitVote(payload: {
  matchId: string;
  teacherId: string;
  nickname?: string;
}): Promise<{ ok: true; votedTeacherId: string; votes: { player1: number; player2: number; total: number } }> {
  return apiFetch('/api/votes', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      voterToken: getOrCreateVoterToken(),
    }),
  });
}

export function savePredictorNickname(nickname: string): Promise<{ ok: true; nickname: string }> {
  return apiFetch('/api/predictors', {
    method: 'POST',
    body: JSON.stringify({
      nickname,
      voterToken: getOrCreateVoterToken(),
    }),
  });
}

export function fetchLeaderboard(): Promise<LeaderboardPayload> {
  return apiFetch<LeaderboardPayload>('/api/leaderboard');
}

// Stealth Admin API calls (all POST-only under /api/v1/boards/9c4f2b8e/...)
export function adminLogin(passcode: string): Promise<{ ok: true }> {
  return apiFetch(`${CONTROL_BASE}/verify`, {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export function adminLogout(): Promise<{ ok: true }> {
  return apiFetch(`${CONTROL_BASE}/close`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function adminFetchState(): Promise<AdminStatePayload> {
  return apiFetch(`${CONTROL_BASE}/snapshot`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function adminMatchAction(payload: {
  action: string;
  matchId: string;
  games?: Omit<GameRecord, 'id'>[];
  publishMode?: 'ready' | 'live' | 'completed';
  moveIntervalMs?: number;
  scheduledAt?: string | null;
  setAsNextHero?: boolean;
  winnerId?: string;
  player1Id?: string | null;
  player2Id?: string | null;
  votingLocked?: boolean;
  archiveOld?: boolean;
}): Promise<{ ok: true }> {
  return apiFetch(`${CONTROL_BASE}/matches`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function adminUpdateTeacher(payload: {
  id: string;
  name?: string;
  title?: string;
  elo?: number;
  avatarPath?: string;
}): Promise<{ ok: true }> {
  return apiFetch(`${CONTROL_BASE}/teachers`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function adminSiteAction(payload: {
  action: 'update_settings' | 'delete_predictor' | 'toggle_gf_reset' | 'export_state' | 'import_state' | 'factory_reset';
  settings?: Record<string, string>;
  voterHash?: string;
  enabled?: boolean;
  backup?: unknown;
}): Promise<Record<string, unknown>> {
  return apiFetch(`${CONTROL_BASE}/site`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
