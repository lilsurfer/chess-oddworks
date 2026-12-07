import { requireAdminSession } from '../../../../_lib/adminAuth';
import { computeLiveBroadcastState, reconcileLiveMatches } from '../../../../_lib/bracket';
import { jsonResponse } from '../../../../_lib/crypto';
import { Env, GameRow, MatchRow, SiteSettingRow, TeacherRow } from '../../../../_lib/types';

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAdminSession(request, env);
  if (!auth.ok) return auth.response;

  const nowMs = Date.now();
  await reconcileLiveMatches(env.DB, nowMs);

  const [teachersRes, matchesRes, gamesRes, settingsRes, predictorsRes, voteCountsRes] =
    await Promise.all([
      env.DB.prepare(`SELECT * FROM teachers ORDER BY seed ASC`).all<TeacherRow>(),
      env.DB.prepare(
        `SELECT * FROM matches ORDER BY bracket ASC, round_order ASC, slot_order ASC`
      ).all<MatchRow>(),
      env.DB.prepare(
        `SELECT * FROM games WHERE is_archived = 0 ORDER BY match_id ASC, game_number ASC`
      ).all<GameRow>(),
      env.DB.prepare(`SELECT * FROM site_settings`).all<SiteSettingRow>(),
      env.DB.prepare(
        `SELECT p.voter_hash, p.nickname, p.created_at, COUNT(v.id) as vote_count
         FROM predictors p
         LEFT JOIN votes v ON v.voter_hash = p.voter_hash
         GROUP BY p.voter_hash, p.nickname, p.created_at
         ORDER BY p.updated_at DESC`
      ).all<{ voter_hash: string; nickname: string; created_at: string; vote_count: number }>(),
      env.DB.prepare(
        `SELECT match_id, voted_teacher_id, COUNT(*) as count
         FROM votes
         GROUP BY match_id, voted_teacher_id`
      ).all<{ match_id: string; voted_teacher_id: string; count: number }>(),
    ]);

  const settings: Record<string, string> = {};
  for (const s of settingsRes.results) {
    settings[s.key] = s.value;
  }

  const votesByMatch = new Map<string, Record<string, number>>();
  for (const v of voteCountsRes.results) {
    const cur = votesByMatch.get(v.match_id) ?? {};
    cur[v.voted_teacher_id] = v.count;
    votesByMatch.set(v.match_id, cur);
  }

  const gamesByMatch = new Map<string, GameRow[]>();
  for (const g of gamesRes.results) {
    const arr = gamesByMatch.get(g.match_id) ?? [];
    arr.push(g);
    gamesByMatch.set(g.match_id, arr);
  }

  const matches = matchesRes.results.map((m) => {
    const tallies = votesByMatch.get(m.id) ?? {};
    const p1Votes = m.player1_id ? (tallies[m.player1_id] ?? 0) : 0;
    const p2Votes = m.player2_id ? (tallies[m.player2_id] ?? 0) : 0;
    const mGames = gamesByMatch.get(m.id) ?? [];
    const liveState = m.status === 'live' ? computeLiveBroadcastState(m, mGames, nowMs) : null;

    return {
      id: m.id,
      bracket: m.bracket,
      roundName: m.round_name,
      roundOrder: m.round_order,
      slotOrder: m.slot_order,
      player1Id: m.player1_id,
      player2Id: m.player2_id,
      winnerId: m.winner_id,
      loserId: m.loser_id,
      status: m.status,
      votingLocked: m.voting_locked === 1,
      scheduledAt: m.scheduled_at,
      broadcastStartedAt: m.broadcast_started_at,
      broadcastPausedAt: m.broadcast_paused_at,
      moveIntervalMs: m.move_interval_ms,
      winnerNextMatchId: m.winner_next_match_id,
      winnerNextSlot: m.winner_next_slot,
      loserNextMatchId: m.loser_next_match_id,
      loserNextSlot: m.loser_next_slot,
      isBracketReset: m.is_bracket_reset === 1,
      hasGames: mGames.length > 0,
      liveState,
      votes: {
        player1: p1Votes,
        player2: p2Votes,
        total: p1Votes + p2Votes,
      },
      games: mGames.map((g) => ({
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
        moves: JSON.parse(g.moves_json),
        clockTimes: JSON.parse(g.clock_times_json),
        whiteAccuracy: g.white_accuracy,
        blackAccuracy: g.black_accuracy,
        whiteSummary: JSON.parse(g.white_summary_json),
        blackSummary: JSON.parse(g.black_summary_json),
        openingName: g.opening_name,
      })),
    };
  });

  return jsonResponse({
    serverNow: new Date(nowMs).toISOString(),
    settings,
    teachers: teachersRes.results.map((t) => ({
      id: t.id,
      name: t.name,
      title: t.title,
      elo: t.elo,
      avatarPath: t.avatar_path,
      seed: t.seed,
    })),
    matches,
    predictors: predictorsRes.results.map((p) => ({
      voterHash: p.voter_hash,
      nickname: p.nickname,
      createdAt: p.created_at,
      voteCount: p.vote_count,
    })),
  });
};
