import { getSessionSecret } from '../../_lib/adminAuth';
import {
  computeLiveBroadcastState,
  reconcileLiveMatches,
  sanitizeGamesForViewer,
} from '../../_lib/bracket';
import { computeVoterHash, jsonResponse } from '../../_lib/crypto';
import { Env, GameRow, MatchRow, TeacherRow } from '../../_lib/types';

export const onRequestGet: PagesFunction<Env> = async ({ params, request, env }) => {
  const matchId = typeof params.id === 'string' ? params.id : '';
  if (!matchId) {
    return jsonResponse({ error: 'Match not found' }, 404);
  }

  const nowMs = Date.now();
  await reconcileLiveMatches(env.DB, nowMs);

  const match = await env.DB.prepare(`SELECT * FROM matches WHERE id = ?`)
    .bind(matchId)
    .first<MatchRow>();

  if (!match) {
    return jsonResponse({ error: 'Match not found' }, 404);
  }

  const [teachersRes, gamesRes, voteCountsRes] = await Promise.all([
    env.DB.prepare(`SELECT * FROM teachers ORDER BY seed ASC`).all<TeacherRow>(),
    env.DB.prepare(
      `SELECT * FROM games WHERE match_id = ? AND is_archived = 0 ORDER BY game_number ASC`
    )
      .bind(matchId)
      .all<GameRow>(),
    env.DB.prepare(
      `SELECT voted_teacher_id, COUNT(*) as count
       FROM votes
       WHERE match_id = ?
       GROUP BY voted_teacher_id`
    )
      .bind(matchId)
      .all<{ voted_teacher_id: string; count: number }>(),
  ]);

  const tallies: Record<string, number> = {};
  for (const r of voteCountsRes.results) {
    tallies[r.voted_teacher_id] = r.count;
  }
  const p1Votes = match.player1_id ? (tallies[match.player1_id] ?? 0) : 0;
  const p2Votes = match.player2_id ? (tallies[match.player2_id] ?? 0) : 0;

  let userVotedTeacherId: string | null = null;
  const voterToken = request.headers.get('X-Voter-Token') ?? '';
  if (voterToken.trim().length >= 8) {
    const salt = getSessionSecret(env, request) || 'public-voter-salt';
    const voterHash = await computeVoterHash(request, voterToken, salt);
    const uv = await env.DB.prepare(
      `SELECT voted_teacher_id FROM votes WHERE match_id = ? AND voter_hash = ?`
    )
      .bind(matchId, voterHash)
      .first<{ voted_teacher_id: string }>();
    userVotedTeacherId = uv?.voted_teacher_id ?? null;
  }

  const liveState =
    match.status === 'live'
      ? computeLiveBroadcastState(match, gamesRes.results, nowMs)
      : null;

  const games = sanitizeGamesForViewer(match, gamesRes.results, liveState);
  const isCompleted = match.status === 'completed';

  return jsonResponse({
    serverNow: new Date(nowMs).toISOString(),
    match: {
      id: match.id,
      bracket: match.bracket,
      roundName: match.round_name,
      roundOrder: match.round_order,
      slotOrder: match.slot_order,
      player1Id: match.player1_id,
      player2Id: match.player2_id,
      winnerId: isCompleted ? match.winner_id : null,
      loserId: isCompleted ? match.loser_id : null,
      status: match.status,
      votingLocked: match.voting_locked === 1 || match.status !== 'upcoming',
      scheduledAt: match.scheduled_at,
      broadcastStartedAt: match.status === 'live' ? match.broadcast_started_at : null,
      broadcastPausedAt: match.status === 'live' ? match.broadcast_paused_at : null,
      moveIntervalMs: match.move_interval_ms,
      winnerNextMatchId: match.winner_next_match_id,
      winnerNextSlot: match.winner_next_slot,
      loserNextMatchId: match.loser_next_match_id,
      loserNextSlot: match.loser_next_slot,
      isBracketReset: match.is_bracket_reset === 1,
      hasGames: gamesRes.results.length > 0,
      votes: {
        player1: p1Votes,
        player2: p2Votes,
        total: p1Votes + p2Votes,
      },
    },
    liveState,
    games,
    teachers: teachersRes.results.map((t) => ({
      id: t.id,
      name: t.name,
      title: t.title,
      elo: t.elo,
      avatarPath: t.avatar_path,
      seed: t.seed,
    })),
    userVotedTeacherId,
  });
};
