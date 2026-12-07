import {
  AnalyzedMove,
  GameRow,
  MatchRow,
} from './types';

export const INTERMISSION_TICKS = 2;

export interface LiveBroadcastState {
  currentGameNumber: number;
  visiblePly: number;
  totalBroadcastTicks: number;
  elapsedTicks: number;
  isFinished: boolean;
  isPaused: boolean;
}

export function computeLiveBroadcastState(
  match: MatchRow,
  activeGames: GameRow[],
  nowMs = Date.now()
): LiveBroadcastState {
  const ordered = [...activeGames].sort((a, b) => a.game_number - b.game_number);
  if (ordered.length === 0 || !match.broadcast_started_at) {
    return {
      currentGameNumber: 1,
      visiblePly: 0,
      totalBroadcastTicks: 0,
      elapsedTicks: 0,
      isFinished: false,
      isPaused: Boolean(match.broadcast_paused_at),
    };
  }

  const startMs = Date.parse(match.broadcast_started_at);
  const effectiveNowMs = match.broadcast_paused_at
    ? Date.parse(match.broadcast_paused_at)
    : nowMs;
  const intervalMs = Math.max(500, match.move_interval_ms || 4500);
  const elapsedTicks = Math.max(0, Math.floor((effectiveNowMs - startMs) / intervalMs));

  let totalTicks = 0;
  for (let i = 0; i < ordered.length; i++) {
    totalTicks += ordered[i].total_plies;
    if (i < ordered.length - 1) {
      totalTicks += INTERMISSION_TICKS;
    }
  }

  if (elapsedTicks >= totalTicks) {
    const lastGame = ordered[ordered.length - 1];
    return {
      currentGameNumber: lastGame.game_number,
      visiblePly: lastGame.total_plies,
      totalBroadcastTicks: totalTicks,
      elapsedTicks,
      isFinished: true,
      isPaused: Boolean(match.broadcast_paused_at),
    };
  }

  let remaining = elapsedTicks;
  for (let i = 0; i < ordered.length; i++) {
    const game = ordered[i];
    if (remaining <= game.total_plies) {
      return {
        currentGameNumber: game.game_number,
        visiblePly: remaining,
        totalBroadcastTicks: totalTicks,
        elapsedTicks,
        isFinished: false,
        isPaused: Boolean(match.broadcast_paused_at),
      };
    }
    remaining -= game.total_plies;
    if (i < ordered.length - 1) {
      if (remaining < INTERMISSION_TICKS) {
        // Intermission showing end of current game before next tiebreak starts
        return {
          currentGameNumber: game.game_number,
          visiblePly: game.total_plies,
          totalBroadcastTicks: totalTicks,
          elapsedTicks,
          isFinished: false,
          isPaused: Boolean(match.broadcast_paused_at),
        };
      }
      remaining -= INTERMISSION_TICKS;
    }
  }

  const last = ordered[ordered.length - 1];
  return {
    currentGameNumber: last.game_number,
    visiblePly: last.total_plies,
    totalBroadcastTicks: totalTicks,
    elapsedTicks,
    isFinished: true,
    isPaused: Boolean(match.broadcast_paused_at),
  };
}

export async function syncNextHeroSetting(db: D1Database): Promise<void> {
  const { results } = await db
    .prepare(
      `SELECT id, scheduled_at FROM matches
       WHERE status = 'upcoming'
         AND player1_id IS NOT NULL
         AND player2_id IS NOT NULL
         AND scheduled_at IS NOT NULL`
    )
    .all<{ id: string; scheduled_at: string }>();

  const valid = results
    .map((r) => ({ id: r.id, scheduled_at: r.scheduled_at, ms: Date.parse(r.scheduled_at) }))
    .filter((r) => !Number.isNaN(r.ms))
    .sort((a, b) => a.ms - b.ms);

  if (valid.length === 0) return;

  const next = valid[0];
  const nowIso = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ('next_match_id', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(next.id, nowIso),
    db
      .prepare(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ('next_match_at', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(next.scheduled_at, nowIso),
  ]);
}

export async function advanceBracket(
  db: D1Database,
  match: MatchRow,
  winnerId: string,
  loserId: string
): Promise<void> {
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `UPDATE matches
       SET winner_id = ?, loser_id = ?, status = 'completed', voting_locked = 1,
           broadcast_paused_at = NULL, updated_at = ?
       WHERE id = ?`
    )
    .bind(winnerId, loserId, nowIso, match.id)
    .run();

  if (match.winner_next_match_id && match.winner_next_slot) {
    const col = match.winner_next_slot === 1 ? 'player1_id' : 'player2_id';
    await db
      .prepare(`UPDATE matches SET ${col} = ?, updated_at = ? WHERE id = ?`)
      .bind(winnerId, nowIso, match.winner_next_match_id)
      .run();
  }

  if (match.loser_next_match_id && match.loser_next_slot) {
    const col = match.loser_next_slot === 1 ? 'player1_id' : 'player2_id';
    await db
      .prepare(`UPDATE matches SET ${col} = ?, updated_at = ? WHERE id = ?`)
      .bind(loserId, nowIso, match.loser_next_match_id)
      .run();
  }

  // Handle Grand Final Bracket Reset (GF1 -> GF2)
  if (match.id === 'GF1') {
    const resetSetting = await db
      .prepare(`SELECT value FROM site_settings WHERE key = 'bracket_reset_enabled'`)
      .first<{ value: string }>();
    const resetEnabled = (resetSetting?.value ?? 'true') === 'true';

    // In GF1, player1_id is the Upper Bracket Champion and player2_id is the Lower Bracket Champion
    if (resetEnabled && match.player2_id && winnerId === match.player2_id && match.player1_id) {
      await db
        .prepare(
          `UPDATE matches
           SET player1_id = ?, player2_id = ?, winner_id = NULL, loser_id = NULL,
               status = 'upcoming', voting_locked = 0, updated_at = ?
           WHERE id = 'GF2'`
        )
        .bind(match.player1_id, match.player2_id, nowIso)
        .run();
    } else {
      await db
        .prepare(
          `UPDATE matches
           SET player1_id = NULL, player2_id = NULL, winner_id = NULL, loser_id = NULL,
               status = 'inactive', voting_locked = 1, updated_at = ?
           WHERE id = 'GF2'`
        )
        .bind(nowIso)
        .run();
    }
  }

  await syncNextHeroSetting(db);
}

export async function reconcileLiveMatches(db: D1Database, nowMs = Date.now()): Promise<void> {
  // 1. Auto-start scheduled upcoming matches once scheduled_at is reached and a simulated game is ready
  const { results: upcomingScheduled } = await db
    .prepare(
      `SELECT m.* FROM matches m
       WHERE m.status = 'upcoming'
         AND m.scheduled_at IS NOT NULL
         AND m.player1_id IS NOT NULL
         AND m.player2_id IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM games g WHERE g.match_id = m.id AND g.is_archived = 0
         )`
    )
    .all<MatchRow>();

  for (const match of upcomingScheduled) {
    if (!match.scheduled_at) continue;
    const schedMs = Date.parse(match.scheduled_at);
    if (Number.isNaN(schedMs) || schedMs > nowMs) continue;

    await db
      .prepare(
        `UPDATE matches
         SET status = 'live', voting_locked = 1,
             broadcast_started_at = ?, broadcast_paused_at = NULL,
             winner_id = NULL, loser_id = NULL, updated_at = ?
         WHERE id = ? AND status = 'upcoming'`
      )
      .bind(match.scheduled_at, new Date(nowMs).toISOString(), match.id)
      .run();
  }

  // 2. Reconcile active live matches that have finished airing
  const { results: liveMatches } = await db
    .prepare(`SELECT * FROM matches WHERE status = 'live' AND broadcast_paused_at IS NULL`)
    .all<MatchRow>();

  for (const match of liveMatches) {
    const { results: games } = await db
      .prepare(
        `SELECT * FROM games WHERE match_id = ? AND is_archived = 0 ORDER BY game_number ASC`
      )
      .bind(match.id)
      .all<GameRow>();

    if (games.length === 0) continue;

    const state = computeLiveBroadcastState(match, games, nowMs);
    if (!state.isFinished) continue;

    const decisive = games.find((g) => g.winner_id !== null) ?? games[games.length - 1];
    const winnerId = decisive.winner_id ?? match.player1_id;
    if (!winnerId || !match.player1_id || !match.player2_id) continue;

    const loserId = winnerId === match.player1_id ? match.player2_id : match.player1_id;
    await advanceBracket(db, match, winnerId, loserId);
  }
}

export function sanitizeGamesForViewer(
  match: MatchRow,
  games: GameRow[],
  liveState: LiveBroadcastState | null
) {
  const ordered = [...games].sort((a, b) => a.game_number - b.game_number);

  if (match.status === 'upcoming' || match.status === 'inactive') {
    return [];
  }

  if (match.status === 'completed') {
    return ordered.map((g) => ({
      id: g.id,
      matchId: g.match_id,
      gameNumber: g.game_number,
      whiteTeacherId: g.white_teacher_id,
      blackTeacherId: g.black_teacher_id,
      whiteEloSnapshot: g.white_elo_snapshot,
      blackEloSnapshot: g.black_elo_snapshot,
      pgn: g.pgn,
      result: g.result,
      termination: g.termination,
      winnerId: g.winner_id,
      totalPlies: g.total_plies,
      moves: JSON.parse(g.moves_json) as AnalyzedMove[],
      clockTimes: JSON.parse(g.clock_times_json) as { whiteMs: number; blackMs: number }[],
      whiteAccuracy: g.white_accuracy,
      blackAccuracy: g.black_accuracy,
      whiteSummary: JSON.parse(g.white_summary_json),
      blackSummary: JSON.parse(g.black_summary_json),
      openingName: g.opening_name,
    }));
  }

  // STRICT ANTI-SPOILER FOR LIVE BROADCAST
  if (!liveState) return [];
  const visibleGames = [];

  for (const g of ordered) {
    if (g.game_number > liveState.currentGameNumber) {
      // Do not leak future tiebreak games before they air
      continue;
    }

    const allMoves = JSON.parse(g.moves_json) as AnalyzedMove[];
    const allClocks = JSON.parse(g.clock_times_json) as { whiteMs: number; blackMs: number }[];

    if (g.game_number < liveState.currentGameNumber) {
      // Prior draw tiebreak game already finished airing
      visibleGames.push({
        id: g.id,
        matchId: g.match_id,
        gameNumber: g.game_number,
        whiteTeacherId: g.white_teacher_id,
        blackTeacherId: g.black_teacher_id,
        whiteEloSnapshot: g.white_elo_snapshot,
        blackEloSnapshot: g.black_elo_snapshot,
        pgn: '',
        result: g.result,
        termination: g.termination,
        winnerId: g.winner_id,
        totalPlies: g.total_plies,
        moves: allMoves,
        clockTimes: allClocks,
        whiteAccuracy: null,
        blackAccuracy: null,
        whiteSummary: null,
        blackSummary: null,
        openingName: g.opening_name,
      });
    } else {
      // Currently airing game: slice strictly to visiblePly and strip outcome/accuracy
      const slicedMoves = allMoves.slice(0, liveState.visiblePly);
      const slicedClocks = allClocks.slice(0, liveState.visiblePly + 1);
      visibleGames.push({
        id: g.id,
        matchId: g.match_id,
        gameNumber: g.game_number,
        whiteTeacherId: g.white_teacher_id,
        blackTeacherId: g.black_teacher_id,
        whiteEloSnapshot: g.white_elo_snapshot,
        blackEloSnapshot: g.black_elo_snapshot,
        pgn: '',
        result: null,
        termination: null,
        winnerId: null,
        totalPlies: slicedMoves.length,
        moves: slicedMoves,
        clockTimes: slicedClocks,
        whiteAccuracy: null,
        blackAccuracy: null,
        whiteSummary: null,
        blackSummary: null,
        openingName: g.opening_name,
      });
    }
  }

  return visibleGames;
}
