import { getSessionSecret } from '../_lib/adminAuth';
import { reconcileLiveMatches } from '../_lib/bracket';
import { computeVoterHash, jsonResponse } from '../_lib/crypto';
import { Env } from '../_lib/types';

interface LeaderboardRow {
  voter_hash: string;
  nickname: string;
  created_at: string;
  total_votes: number;
  decided_votes: number;
  correct_picks: number;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  await reconcileLiveMatches(env.DB);

  const { results } = await env.DB.prepare(
    `SELECT
       p.voter_hash,
       p.nickname,
       p.created_at,
       COUNT(v.id) AS total_votes,
       SUM(CASE WHEN m.status = 'completed' AND m.winner_id IS NOT NULL THEN 1 ELSE 0 END) AS decided_votes,
       SUM(CASE WHEN m.status = 'completed' AND m.winner_id = v.voted_teacher_id THEN 1 ELSE 0 END) AS correct_picks
     FROM predictors p
     LEFT JOIN votes v ON v.voter_hash = p.voter_hash
     LEFT JOIN matches m ON m.id = v.match_id
     GROUP BY p.voter_hash, p.nickname, p.created_at`
  ).all<LeaderboardRow>();

  const entries = results
    .map((r) => {
      const decided = r.decided_votes ?? 0;
      const correct = r.correct_picks ?? 0;
      const accuracy = decided > 0 ? Math.round((correct / decided) * 1000) / 10 : 0;
      return {
        voterHash: r.voter_hash,
        nickname: r.nickname,
        totalVotes: r.total_votes ?? 0,
        decidedVotes: decided,
        correctPicks: correct,
        accuracy,
        createdAt: r.created_at,
      };
    })
    .sort((a, b) => {
      if (b.correctPicks !== a.correctPicks) return b.correctPicks - a.correctPicks;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      if (b.totalVotes !== a.totalVotes) return b.totalVotes - a.totalVotes;
      return a.createdAt.localeCompare(b.createdAt);
    })
    .map((entry, idx) => ({
      rank: idx + 1,
      nickname: entry.nickname,
      totalVotes: entry.totalVotes,
      decidedVotes: entry.decidedVotes,
      correctPicks: entry.correctPicks,
      accuracy: entry.accuracy,
      isSelf: false,
      _hash: entry.voterHash,
    }));

  let selfHash: string | null = null;
  const voterToken = request.headers.get('X-Voter-Token') ?? '';
  if (voterToken.trim().length >= 8) {
    const salt = getSessionSecret(env, request) || 'public-voter-salt';
    selfHash = await computeVoterHash(request, voterToken, salt);
  }

  const leaderboard = entries.slice(0, 50).map(({ _hash, ...rest }) => ({
    ...rest,
    isSelf: selfHash !== null && _hash === selfHash,
  }));

  const selfEntryRaw = selfHash ? entries.find((e) => e._hash === selfHash) : undefined;
  const selfEntry = selfEntryRaw
    ? {
        rank: selfEntryRaw.rank,
        nickname: selfEntryRaw.nickname,
        totalVotes: selfEntryRaw.totalVotes,
        decidedVotes: selfEntryRaw.decidedVotes,
        correctPicks: selfEntryRaw.correctPicks,
        accuracy: selfEntryRaw.accuracy,
        isSelf: true,
      }
    : null;

  return jsonResponse({ leaderboard, selfEntry });
};
