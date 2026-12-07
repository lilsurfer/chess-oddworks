import { getSessionSecret } from '../_lib/adminAuth';
import { computeVoterHash, jsonResponse } from '../_lib/crypto';
import { Env } from '../_lib/types';

interface PredictorPayload {
  voterToken?: string;
  nickname?: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: PredictorPayload;
  try {
    body = (await request.json()) as PredictorPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const voterToken = (body.voterToken ?? request.headers.get('X-Voter-Token') ?? '').trim();
  const nickname = (body.nickname ?? '').trim().replace(/\s+/g, ' ');

  if (voterToken.length < 8) {
    return jsonResponse({ error: 'Missing voter token' }, 400);
  }
  if (nickname.length < 2 || nickname.length > 24) {
    return jsonResponse({ error: 'Nickname must be between 2 and 24 characters' }, 400);
  }

  const salt = getSessionSecret(env, request) || 'public-voter-salt';
  const voterHash = await computeVoterHash(request, voterToken, salt);

  await env.DB.prepare(
    `INSERT INTO predictors (voter_hash, nickname, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(voter_hash) DO UPDATE SET
       nickname = excluded.nickname,
       updated_at = datetime('now')`
  )
    .bind(voterHash, nickname)
    .run();

  return jsonResponse({ ok: true, nickname });
};
