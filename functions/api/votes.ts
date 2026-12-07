import { getSessionSecret } from '../_lib/adminAuth';
import { reconcileLiveMatches } from '../_lib/bracket';
import { computeVoterHash, jsonResponse } from '../_lib/crypto';
import { Env, MatchRow } from '../_lib/types';

interface VotePayload {
  matchId?: string;
  teacherId?: string;
  voterToken?: string;
  nickname?: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  await reconcileLiveMatches(env.DB);

  let body: VotePayload;
  try {
    body = (await request.json()) as VotePayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const matchId = body.matchId?.trim() ?? '';
  const teacherId = body.teacherId?.trim() ?? '';
  const voterToken = (body.voterToken ?? request.headers.get('X-Voter-Token') ?? '').trim();

  if (!matchId || !teacherId || voterToken.length < 8) {
    return jsonResponse({ error: 'Missing required vote fields' }, 400);
  }

  const match = await env.DB.prepare(`SELECT * FROM matches WHERE id = ?`)
    .bind(matchId)
    .first<MatchRow>();

  if (!match) {
    return jsonResponse({ error: 'Match not found' }, 404);
  }

  if (match.status !== 'upcoming' || match.voting_locked === 1) {
    return jsonResponse({ error: 'Voting is locked for this match' }, 403);
  }

  if (!match.player1_id || !match.player2_id) {
    return jsonResponse({ error: 'Match participants are not yet determined' }, 400);
  }

  if (teacherId !== match.player1_id && teacherId !== match.player2_id) {
    return jsonResponse({ error: 'Invalid teacher choice for this match' }, 400);
  }

  const salt = getSessionSecret(env, request) || 'public-voter-salt';
  const voterHash = await computeVoterHash(request, voterToken, salt);
  const voteId = crypto.randomUUID();

  try {
    await env.DB.prepare(
      `INSERT INTO votes (id, match_id, voter_hash, voted_teacher_id)
       VALUES (?, ?, ?, ?)`
    )
      .bind(voteId, matchId, voterHash, teacherId)
      .run();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('UNIQUE')) {
      return jsonResponse({ error: 'You have already voted on this match' }, 409);
    }
    return jsonResponse({ error: 'Failed to record vote' }, 500);
  }

  const cleanNickname = body.nickname?.trim().slice(0, 24) ?? '';
  if (cleanNickname.length >= 2) {
    await env.DB.prepare(
      `INSERT INTO predictors (voter_hash, nickname, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(voter_hash) DO UPDATE SET
         nickname = excluded.nickname,
         updated_at = datetime('now')`
    )
      .bind(voterHash, cleanNickname)
      .run();
  }

  const voteCountsRes = await env.DB.prepare(
    `SELECT voted_teacher_id, COUNT(*) as count
     FROM votes
     WHERE match_id = ?
     GROUP BY voted_teacher_id`
  )
    .bind(matchId)
    .all<{ voted_teacher_id: string; count: number }>();

  const tallies: Record<string, number> = {};
  for (const r of voteCountsRes.results) {
    tallies[r.voted_teacher_id] = r.count;
  }
  const p1Votes = tallies[match.player1_id] ?? 0;
  const p2Votes = tallies[match.player2_id] ?? 0;

  return jsonResponse({
    ok: true,
    votedTeacherId: teacherId,
    votes: {
      player1: p1Votes,
      player2: p2Votes,
      total: p1Votes + p2Votes,
    },
  });
};
