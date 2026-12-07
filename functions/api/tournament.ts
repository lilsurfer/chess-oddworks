import { getSessionSecret } from '../_lib/adminAuth';
import { reconcileLiveMatches } from '../_lib/bracket';
import { computeVoterHash, jsonResponse } from '../_lib/crypto';
import { Env, MatchRow, SiteSettingRow, TeacherRow } from '../_lib/types';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const nowMs = Date.now();
  await reconcileLiveMatches(env.DB, nowMs);

  const [teachersRes, matchesRes, settingsRes, voteCountsRes, activeGamesRes] = await Promise.all([
    env.DB.prepare(`SELECT * FROM teachers ORDER BY seed ASC`).all<TeacherRow>(),
    env.DB.prepare(`SELECT * FROM matches ORDER BY bracket ASC, round_order ASC, slot_order ASC`).all<MatchRow>(),
    env.DB.prepare(`SELECT * FROM site_settings`).all<SiteSettingRow>(),
    env.DB.prepare(
      `SELECT match_id, voted_teacher_id, COUNT(*) as count
       FROM votes
       GROUP BY match_id, voted_teacher_id`
    ).all<{ match_id: string; voted_teacher_id: string; count: number }>(),
    env.DB.prepare(
      `SELECT match_id, COUNT(*) as cnt
       FROM games
       WHERE is_archived = 0
       GROUP BY match_id`
    ).all<{ match_id: string; cnt: number }>(),
  ]);

  const settings: Record<string, string> = {};
  for (const row of settingsRes.results) {
    settings[row.key] = row.value;
  }

  const votesByMatch = new Map<string, Record<string, number>>();
  for (const row of voteCountsRes.results) {
    const existing = votesByMatch.get(row.match_id) ?? {};
    existing[row.voted_teacher_id] = row.count;
    votesByMatch.set(row.match_id, existing);
  }

  const gamesCountMap = new Map<string, number>();
  for (const row of activeGamesRes.results) {
    gamesCountMap.set(row.match_id, row.cnt);
  }

  const voterToken = request.headers.get('X-Voter-Token') ?? '';
  const userVotes: Record<string, string> = {};
  let userNickname: string | null = null;

  if (voterToken.trim().length >= 8) {
    const salt = getSessionSecret(env, request) || 'public-voter-salt';
    const voterHash = await computeVoterHash(request, voterToken, salt);
    const [uvRes, predRes] = await Promise.all([
      env.DB.prepare(`SELECT match_id, voted_teacher_id FROM votes WHERE voter_hash = ?`)
        .bind(voterHash)
        .all<{ match_id: string; voted_teacher_id: string }>(),
      env.DB.prepare(`SELECT nickname FROM predictors WHERE voter_hash = ?`)
        .bind(voterHash)
        .first<{ nickname: string }>(),
    ]);
    for (const r of uvRes.results) {
      userVotes[r.match_id] = r.voted_teacher_id;
    }
    userNickname = predRes?.nickname ?? null;
  }

  const matches = matchesRes.results.map((m) => {
    const tallies = votesByMatch.get(m.id) ?? {};
    const p1Votes = m.player1_id ? (tallies[m.player1_id] ?? 0) : 0;
    const p2Votes = m.player2_id ? (tallies[m.player2_id] ?? 0) : 0;

    // STRICT ANTI-SPOILER: hide winner_id & loser_id unless status === 'completed'
    const isCompleted = m.status === 'completed';

    return {
      id: m.id,
      bracket: m.bracket,
      roundName: m.round_name,
      roundOrder: m.round_order,
      slotOrder: m.slot_order,
      player1Id: m.player1_id,
      player2Id: m.player2_id,
      winnerId: isCompleted ? m.winner_id : null,
      loserId: isCompleted ? m.loser_id : null,
      status: m.status,
      votingLocked: m.voting_locked === 1 || m.status !== 'upcoming',
      scheduledAt: m.scheduled_at,
      broadcastStartedAt: m.status === 'live' ? m.broadcast_started_at : null,
      broadcastPausedAt: m.status === 'live' ? m.broadcast_paused_at : null,
      moveIntervalMs: m.move_interval_ms,
      winnerNextMatchId: m.winner_next_match_id,
      winnerNextSlot: m.winner_next_slot,
      loserNextMatchId: m.loser_next_match_id,
      loserNextSlot: m.loser_next_slot,
      isBracketReset: m.is_bracket_reset === 1,
      hasGames: (gamesCountMap.get(m.id) ?? 0) > 0,
      votes: {
        player1: p1Votes,
        player2: p2Votes,
        total: p1Votes + p2Votes,
      },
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
    userVotes,
    userNickname,
  });
};
