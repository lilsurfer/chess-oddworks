import { requireAdminSession } from '../../../../_lib/adminAuth';
import { advanceBracket, syncNextHeroSetting } from '../../../../_lib/bracket';
import { jsonResponse } from '../../../../_lib/crypto';
import { Env, GameRow, MatchRow } from '../../../../_lib/types';

interface SimulatedGameInput {
  gameNumber: number;
  whiteTeacherId: string;
  blackTeacherId: string;
  whiteEloSnapshot: number;
  blackEloSnapshot: number;
  pgn: string;
  result: string;
  termination: string;
  winnerId: string | null;
  totalPlies: number;
  moves: unknown[];
  clockTimes: unknown[];
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteSummary: Record<string, number>;
  blackSummary: Record<string, number>;
  openingName: string;
}

interface MatchActionPayload {
  action: string;
  matchId: string;
  games?: SimulatedGameInput[];
  publishMode?: 'ready' | 'live' | 'completed';
  moveIntervalMs?: number;
  scheduledAt?: string | null;
  setAsNextHero?: boolean;
  winnerId?: string;
  player1Id?: string | null;
  player2Id?: string | null;
  votingLocked?: boolean;
  archiveOld?: boolean;
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAdminSession(request, env);
  if (!auth.ok) return auth.response;

  let body: MatchActionPayload;
  try {
    body = (await request.json()) as MatchActionPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const { action, matchId } = body;
  if (!action || !matchId) {
    return jsonResponse({ error: 'Missing action or matchId' }, 400);
  }

  const match = await env.DB.prepare(`SELECT * FROM matches WHERE id = ?`)
    .bind(matchId)
    .first<MatchRow>();

  if (!match) {
    return jsonResponse({ error: 'Match not found' }, 404);
  }

  const nowIso = new Date().toISOString();

  if (action === 'save_simulation') {
    const games = body.games ?? [];
    if (games.length === 0) {
      return jsonResponse({ error: 'No simulated games provided' }, 400);
    }

    // Archive existing active games for this match
    await env.DB.prepare(`UPDATE games SET is_archived = 1 WHERE match_id = ? AND is_archived = 0`)
      .bind(matchId)
      .run();

    for (const g of games) {
      await env.DB.prepare(
        `INSERT INTO games (
           id, match_id, game_number, is_archived,
           white_teacher_id, black_teacher_id, white_elo_snapshot, black_elo_snapshot,
           pgn, result, termination, winner_id, total_plies,
           moves_json, clock_times_json,
           white_accuracy, black_accuracy,
           white_summary_json, black_summary_json, opening_name
         ) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          crypto.randomUUID(),
          matchId,
          g.gameNumber,
          g.whiteTeacherId,
          g.blackTeacherId,
          g.whiteEloSnapshot,
          g.blackEloSnapshot,
          g.pgn,
          g.result,
          g.termination,
          g.winnerId,
          g.totalPlies,
          JSON.stringify(g.moves),
          JSON.stringify(g.clockTimes),
          g.whiteAccuracy,
          g.blackAccuracy,
          JSON.stringify(g.whiteSummary),
          JSON.stringify(g.blackSummary),
          g.openingName || 'Standard Opening'
        )
        .run();
    }

    const mode = body.publishMode ?? 'ready';
    const interval = Math.max(500, Math.min(30000, body.moveIntervalMs ?? match.move_interval_ms ?? 4500));

    if (mode === 'live') {
      await env.DB.prepare(
        `UPDATE matches
         SET status = 'live', voting_locked = 1,
             broadcast_started_at = ?, broadcast_paused_at = NULL,
             move_interval_ms = ?, winner_id = NULL, loser_id = NULL, updated_at = ?
         WHERE id = ?`
      )
        .bind(nowIso, interval, nowIso, matchId)
        .run();
    } else if (mode === 'completed') {
      const decisive = games.find((g) => g.winnerId !== null) ?? games[games.length - 1];
      const winnerId = decisive.winnerId ?? match.player1_id;
      if (winnerId && match.player1_id && match.player2_id) {
        const loserId = winnerId === match.player1_id ? match.player2_id : match.player1_id;
        await env.DB.prepare(`UPDATE matches SET move_interval_ms = ? WHERE id = ?`)
          .bind(interval, matchId)
          .run();
        await advanceBracket(env.DB, match, winnerId, loserId);
      }
    } else {
      const nextScheduledAt =
        body.scheduledAt !== undefined
          ? body.scheduledAt
          : match.scheduled_at && Date.parse(match.scheduled_at) <= Date.now()
            ? null
            : match.scheduled_at;
      await env.DB.prepare(
        `UPDATE matches
         SET move_interval_ms = ?, scheduled_at = ?, updated_at = ?
         WHERE id = ?`
      )
        .bind(interval, nextScheduledAt, nowIso, matchId)
        .run();

      if (body.setAsNextHero) {
        await env.DB.prepare(
          `INSERT INTO site_settings (key, value, updated_at) VALUES ('next_match_id', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        )
          .bind(matchId, nowIso)
          .run();
        if (nextScheduledAt) {
          await env.DB.prepare(
            `INSERT INTO site_settings (key, value, updated_at) VALUES ('next_match_at', ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
          )
            .bind(nextScheduledAt, nowIso)
            .run();
        }
      } else if (body.scheduledAt !== undefined) {
        await syncNextHeroSetting(env.DB);
      }
    }

    return jsonResponse({ ok: true });
  }

  if (action === 'start_live') {
    const existingGames = await env.DB.prepare(
      `SELECT COUNT(*) as cnt FROM games WHERE match_id = ? AND is_archived = 0`
    )
      .bind(matchId)
      .first<{ cnt: number }>();

    if (!existingGames || existingGames.cnt === 0) {
      return jsonResponse({ error: 'Simulate and save a game before starting live broadcast' }, 400);
    }

    const interval = Math.max(500, Math.min(30000, body.moveIntervalMs ?? match.move_interval_ms ?? 4500));
    await env.DB.prepare(
      `UPDATE matches
       SET status = 'live', voting_locked = 1,
           broadcast_started_at = ?, broadcast_paused_at = NULL,
           move_interval_ms = ?, winner_id = NULL, loser_id = NULL, updated_at = ?
       WHERE id = ?`
    )
      .bind(nowIso, interval, nowIso, matchId)
      .run();

    return jsonResponse({ ok: true });
  }

  if (action === 'pause_live') {
    if (match.status !== 'live' || match.broadcast_paused_at) {
      return jsonResponse({ error: 'Match is not actively broadcasting' }, 400);
    }
    await env.DB.prepare(`UPDATE matches SET broadcast_paused_at = ?, updated_at = ? WHERE id = ?`)
      .bind(nowIso, nowIso, matchId)
      .run();
    return jsonResponse({ ok: true });
  }

  if (action === 'resume_live') {
    if (match.status !== 'live' || !match.broadcast_paused_at || !match.broadcast_started_at) {
      return jsonResponse({ error: 'Match is not paused' }, 400);
    }
    const pausedDurationMs = Date.now() - Date.parse(match.broadcast_paused_at);
    const shiftedStart = new Date(Date.parse(match.broadcast_started_at) + pausedDurationMs).toISOString();
    await env.DB.prepare(
      `UPDATE matches
       SET broadcast_started_at = ?, broadcast_paused_at = NULL, updated_at = ?
       WHERE id = ?`
    )
      .bind(shiftedStart, nowIso, matchId)
      .run();
    return jsonResponse({ ok: true });
  }

  if (action === 'set_pacing') {
    const nextInterval = Math.max(500, Math.min(30000, body.moveIntervalMs ?? 4500));
    if (match.status === 'live' && match.broadcast_started_at) {
      // Preserve current visible ply when changing pacing
      const refNow = match.broadcast_paused_at ? Date.parse(match.broadcast_paused_at) : Date.now();
      const oldInterval = Math.max(500, match.move_interval_ms || 4500);
      const elapsedTicks = Math.max(0, (refNow - Date.parse(match.broadcast_started_at)) / oldInterval);
      const newStart = new Date(refNow - elapsedTicks * nextInterval).toISOString();
      await env.DB.prepare(
        `UPDATE matches SET move_interval_ms = ?, broadcast_started_at = ?, updated_at = ? WHERE id = ?`
      )
        .bind(nextInterval, newStart, nowIso, matchId)
        .run();
    } else {
      await env.DB.prepare(`UPDATE matches SET move_interval_ms = ?, updated_at = ? WHERE id = ?`)
        .bind(nextInterval, nowIso, matchId)
        .run();
    }
    return jsonResponse({ ok: true });
  }

  if (action === 'skip_to_end') {
    const { results: games } = await env.DB.prepare(
      `SELECT * FROM games WHERE match_id = ? AND is_archived = 0 ORDER BY game_number ASC`
    )
      .bind(matchId)
      .all<GameRow>();

    if (games.length === 0) {
      return jsonResponse({ error: 'No active game saved for this match' }, 400);
    }

    const decisive = games.find((g) => g.winner_id !== null) ?? games[games.length - 1];
    const winnerId = decisive.winner_id ?? match.player1_id;
    if (!winnerId || !match.player1_id || !match.player2_id) {
      return jsonResponse({ error: 'Missing players or decisive winner' }, 400);
    }
    const loserId = winnerId === match.player1_id ? match.player2_id : match.player1_id;
    await advanceBracket(env.DB, match, winnerId, loserId);
    return jsonResponse({ ok: true });
  }

  if (action === 'schedule') {
    const sched = body.scheduledAt ?? null;
    await env.DB.prepare(`UPDATE matches SET scheduled_at = ?, updated_at = ? WHERE id = ?`)
      .bind(sched, nowIso, matchId)
      .run();

    if (body.setAsNextHero) {
      await env.DB.prepare(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ('next_match_id', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
        .bind(matchId, nowIso)
        .run();
      if (sched) {
        await env.DB.prepare(
          `INSERT INTO site_settings (key, value, updated_at) VALUES ('next_match_at', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        )
          .bind(sched, nowIso)
          .run();
      }
    } else {
      await syncNextHeroSetting(env.DB);
    }
    return jsonResponse({ ok: true });
  }

  if (action === 'rematch') {
    if (body.archiveOld !== false) {
      await env.DB.prepare(`UPDATE games SET is_archived = 1 WHERE match_id = ? AND is_archived = 0`)
        .bind(matchId)
        .run();
    }
    await env.DB.prepare(
      `UPDATE matches
       SET status = 'upcoming', winner_id = NULL, loser_id = NULL,
           voting_locked = 0, scheduled_at = NULL,
           broadcast_started_at = NULL, broadcast_paused_at = NULL,
           updated_at = ?
       WHERE id = ?`
    )
      .bind(nowIso, matchId)
      .run();

    return jsonResponse({ ok: true });
  }

  if (action === 'override_winner') {
    const winnerId = body.winnerId;
    if (!winnerId || !match.player1_id || !match.player2_id) {
      return jsonResponse({ error: 'Both players and winnerId are required' }, 400);
    }
    if (winnerId !== match.player1_id && winnerId !== match.player2_id) {
      return jsonResponse({ error: 'winnerId must be one of the match participants' }, 400);
    }
    const loserId = winnerId === match.player1_id ? match.player2_id : match.player1_id;
    await advanceBracket(env.DB, match, winnerId, loserId);
    return jsonResponse({ ok: true });
  }

  if (action === 'reassign_slots') {
    const p1 = body.player1Id === undefined ? match.player1_id : body.player1Id;
    const p2 = body.player2Id === undefined ? match.player2_id : body.player2Id;
    const nextStatus = match.status === 'inactive' && p1 && p2 ? 'upcoming' : match.status;
    await env.DB.prepare(
      `UPDATE matches SET player1_id = ?, player2_id = ?, status = ?, updated_at = ? WHERE id = ?`
    )
      .bind(p1, p2, nextStatus, nowIso, matchId)
      .run();
    return jsonResponse({ ok: true });
  }

  if (action === 'toggle_vote_lock') {
    const nextLock = body.votingLocked ? 1 : 0;
    await env.DB.prepare(`UPDATE matches SET voting_locked = ?, updated_at = ? WHERE id = ?`)
      .bind(nextLock, nowIso, matchId)
      .run();
    return jsonResponse({ ok: true });
  }

  if (action === 'reset_votes') {
    await env.DB.prepare(`DELETE FROM votes WHERE match_id = ?`).bind(matchId).run();
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'Unknown action' }, 400);
};
