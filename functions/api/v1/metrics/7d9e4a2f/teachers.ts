import { requireAdminSession } from '../../../../_lib/adminAuth';
import { jsonResponse } from '../../../../_lib/crypto';
import { Env } from '../../../../_lib/types';

interface UpdateTeacherPayload {
  id: string;
  name?: string;
  title?: string;
  elo?: number;
  avatarPath?: string;
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAdminSession(request, env);
  if (!auth.ok) return auth.response;

  let body: UpdateTeacherPayload;
  try {
    body = (await request.json()) as UpdateTeacherPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  if (!body.id) {
    return jsonResponse({ error: 'Missing teacher id' }, 400);
  }

  const existing = await env.DB.prepare(`SELECT * FROM teachers WHERE id = ?`)
    .bind(body.id)
    .first<{ id: string; name: string; title: string; elo: number; avatar_path: string }>();

  if (!existing) {
    return jsonResponse({ error: 'Teacher not found' }, 404);
  }

  const nextName = body.name?.trim() || existing.name;
  const nextTitle = body.title?.trim() || existing.title;
  const nextElo =
    typeof body.elo === 'number' && Number.isFinite(body.elo)
      ? Math.max(200, Math.min(3500, Math.round(body.elo)))
      : existing.elo;
  const nextAvatar = body.avatarPath?.trim() || existing.avatar_path;

  await env.DB.prepare(
    `UPDATE teachers
     SET name = ?, title = ?, elo = ?, avatar_path = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(nextName, nextTitle, nextElo, nextAvatar, body.id)
    .run();

  return jsonResponse({ ok: true });
};
