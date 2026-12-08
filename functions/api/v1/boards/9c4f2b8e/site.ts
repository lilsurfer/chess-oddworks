import { requireAdminSession } from '../../../../_lib/adminAuth';
import { jsonResponse } from '../../../../_lib/crypto';
import { Env } from '../../../../_lib/types';

interface SitePayload {
  action: 'update_settings' | 'delete_predictor' | 'toggle_gf_reset' | 'export_state' | 'import_state' | 'factory_reset';
  settings?: Record<string, string>;
  voterHash?: string;
  enabled?: boolean;
  backup?: {
    teachers?: Array<{ id: string; name: string; title: string; elo: number; avatar_path: string; seed: number }>;
    matches?: Array<Record<string, unknown>>;
    games?: Array<Record<string, unknown>>;
    site_settings?: Array<{ key: string; value: string }>;
  };
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAdminSession(request, env);
  if (!auth.ok) return auth.response;

  let body: SitePayload;
  try {
    body = (await request.json()) as SitePayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const nowIso = new Date().toISOString();

  if (body.action === 'update_settings' && body.settings) {
    for (const [key, value] of Object.entries(body.settings)) {
      await env.DB.prepare(
        `INSERT INTO site_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
        .bind(key, String(value), nowIso)
        .run();
    }
    return jsonResponse({ ok: true });
  }

  if (body.action === 'toggle_gf_reset') {
    const enabled = Boolean(body.enabled);
    await env.DB.prepare(
      `INSERT INTO site_settings (key, value, updated_at)
       VALUES ('bracket_reset_enabled', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
      .bind(enabled ? 'true' : 'false', nowIso)
      .run();

    const gf1 = await env.DB.prepare(`SELECT * FROM matches WHERE id = 'GF1'`).first<{
      status: string;
      player1_id: string | null;
      player2_id: string | null;
      winner_id: string | null;
    }>();

    if (enabled && gf1 && gf1.status === 'completed' && gf1.winner_id === gf1.player2_id && gf1.player1_id && gf1.player2_id) {
      await env.DB.prepare(
        `UPDATE matches SET player1_id = ?, player2_id = ?, status = 'upcoming', voting_locked = 0, updated_at = ? WHERE id = 'GF2'`
      )
        .bind(gf1.player1_id, gf1.player2_id, nowIso)
        .run();
    } else if (!enabled) {
      await env.DB.prepare(
        `UPDATE matches SET status = 'inactive', voting_locked = 1, player1_id = NULL, player2_id = NULL, winner_id = NULL, loser_id = NULL, updated_at = ? WHERE id = 'GF2'`
      )
        .bind(nowIso)
        .run();
    }
    return jsonResponse({ ok: true });
  }

  if (body.action === 'delete_predictor' && body.voterHash) {
    await env.DB.prepare(`DELETE FROM predictors WHERE voter_hash = ?`)
      .bind(body.voterHash)
      .run();
    return jsonResponse({ ok: true });
  }

  if (body.action === 'export_state') {
    const [teachers, matches, games, settings, predictors, votes] = await Promise.all([
      env.DB.prepare(`SELECT * FROM teachers`).all(),
      env.DB.prepare(`SELECT * FROM matches`).all(),
      env.DB.prepare(`SELECT * FROM games`).all(),
      env.DB.prepare(`SELECT * FROM site_settings`).all(),
      env.DB.prepare(`SELECT * FROM predictors`).all(),
      env.DB.prepare(`SELECT * FROM votes`).all(),
    ]);
    return jsonResponse({
      exportedAt: nowIso,
      teachers: teachers.results,
      matches: matches.results,
      games: games.results,
      site_settings: settings.results,
      predictors: predictors.results,
      votes: votes.results,
    });
  }

  if (body.action === 'import_state' && body.backup) {
    const b = body.backup;
    if (Array.isArray(b.teachers)) {
      for (const t of b.teachers) {
        await env.DB.prepare(
          `INSERT INTO teachers (id, name, title, elo, avatar_path, seed)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name, title = excluded.title, elo = excluded.elo,
             avatar_path = excluded.avatar_path, seed = excluded.seed, updated_at = ?`
        )
          .bind(t.id, t.name, t.title, t.elo, t.avatar_path, t.seed, nowIso)
          .run();
      }
    }
    if (Array.isArray(b.site_settings)) {
      for (const s of b.site_settings) {
        await env.DB.prepare(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        )
          .bind(s.key, s.value, nowIso)
          .run();
      }
    }
    if (Array.isArray(b.matches)) {
      for (const m of b.matches) {
        await env.DB.prepare(
          `UPDATE matches SET
             player1_id = ?, player2_id = ?, winner_id = ?, loser_id = ?,
             status = ?, voting_locked = ?, scheduled_at = ?,
             broadcast_started_at = ?, broadcast_paused_at = ?, move_interval_ms = ?,
             updated_at = ?
           WHERE id = ?`
        )
          .bind(
            (m.player1_id as string | null) ?? null,
            (m.player2_id as string | null) ?? null,
            (m.winner_id as string | null) ?? null,
            (m.loser_id as string | null) ?? null,
            (m.status as string) ?? 'upcoming',
            Number(m.voting_locked ?? 0),
            (m.scheduled_at as string | null) ?? null,
            (m.broadcast_started_at as string | null) ?? null,
            (m.broadcast_paused_at as string | null) ?? null,
            Number(m.move_interval_ms ?? 4500),
            nowIso,
            String(m.id)
          )
          .run();
      }
    }
    if (Array.isArray(b.games)) {
      await env.DB.prepare(`DELETE FROM games`).run();
      for (const g of b.games) {
        await env.DB.prepare(
          `INSERT INTO games (
             id, match_id, game_number, is_archived,
             white_teacher_id, black_teacher_id, white_elo_snapshot, black_elo_snapshot,
             pgn, result, termination, winner_id, total_plies,
             moves_json, clock_times_json, white_accuracy, black_accuracy,
             white_summary_json, black_summary_json, opening_name
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            String(g.id),
            String(g.match_id),
            Number(g.game_number ?? 1),
            Number(g.is_archived ?? 0),
            String(g.white_teacher_id),
            String(g.black_teacher_id),
            Number(g.white_elo_snapshot),
            Number(g.black_elo_snapshot),
            String(g.pgn),
            String(g.result),
            String(g.termination),
            (g.winner_id as string | null) ?? null,
            Number(g.total_plies ?? 0),
            String(g.moves_json),
            String(g.clock_times_json),
            Number(g.white_accuracy ?? 0),
            Number(g.black_accuracy ?? 0),
            String(g.white_summary_json),
            String(g.black_summary_json),
            String(g.opening_name ?? 'Standard Opening')
          )
          .run();
      }
    }
    return jsonResponse({ ok: true });
  }

  if (body.action === 'factory_reset') {
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM votes`),
      env.DB.prepare(`DELETE FROM predictors`),
      env.DB.prepare(`DELETE FROM games`),
      env.DB.prepare(`DELETE FROM matches`),
      env.DB.prepare(`DELETE FROM teachers`),
      env.DB.prepare(`DELETE FROM site_settings`),
      env.DB.prepare(
        `INSERT INTO teachers (id, name, title, elo, avatar_path, seed) VALUES
          ('gary-wood', 'Gary Wood', 'Faculty Grandmaster', 2850, '/assets/teachers/gary-wood.png', 1),
          ('emmanuel-edet', 'Emmanuel Edet', 'Faculty Grandmaster', 2850, '/assets/teachers/emmanuel-edet.png', 2),
          ('pete-mitchell', 'Pete Mitchell', 'International Master', 2600, '/assets/teachers/pete-mitchell.png', 3),
          ('christopher-hardy', 'Christopher Hardy', 'Candidate Master', 2000, '/assets/teachers/christopher-hardy.png', 4),
          ('michael-deavile', 'Michael Deavile', 'Club Tactician', 1700, '/assets/teachers/michael-deavile.png', 5),
          ('sophie-weir', 'Sophie Weir', 'Positional Specialist', 1400, '/assets/teachers/sophie-weir.png', 6),
          ('bill-humphreys', 'Bill Humphreys', 'Rising Contender', 1150, '/assets/teachers/bill-humphreys.png', 7),
          ('robert-blunden', 'Robert Blunden', 'Chaos Challenger', 700, '/assets/teachers/robert-blunden.png', 8)`
      ),
      env.DB.prepare(
        `INSERT INTO matches (
          id, bracket, round_name, round_order, slot_order,
          player1_id, player2_id, status, voting_locked, scheduled_at,
          move_interval_ms, winner_next_match_id, winner_next_slot,
          loser_next_match_id, loser_next_slot, is_bracket_reset
        ) VALUES
          ('UB-QF1', 'upper', 'Upper Quarterfinal 1', 1, 1, 'robert-blunden', 'bill-humphreys', 'upcoming', 0, '2026-12-11T16:00:00Z', 4500, 'UB-SF1', 1, 'LB-R1M1', 1, 0),
          ('UB-QF2', 'upper', 'Upper Quarterfinal 2', 1, 2, 'gary-wood', 'emmanuel-edet', 'upcoming', 0, '2026-12-11T17:00:00Z', 4500, 'UB-SF1', 2, 'LB-R1M1', 2, 0),
          ('UB-QF3', 'upper', 'Upper Quarterfinal 3', 1, 3, 'michael-deavile', 'sophie-weir', 'upcoming', 0, '2026-12-11T18:00:00Z', 4500, 'UB-SF2', 1, 'LB-R1M2', 1, 0),
          ('UB-QF4', 'upper', 'Upper Quarterfinal 4', 1, 4, 'christopher-hardy', 'pete-mitchell', 'upcoming', 0, '2026-12-11T19:00:00Z', 4500, 'UB-SF2', 2, 'LB-R1M2', 2, 0),
          ('UB-SF1', 'upper', 'Upper Semifinal 1', 2, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'UB-F', 1, 'LB-QF2', 2, 0),
          ('UB-SF2', 'upper', 'Upper Semifinal 2', 2, 2, NULL, NULL, 'upcoming', 0, NULL, 4500, 'UB-F', 2, 'LB-QF1', 2, 0),
          ('UB-F', 'upper', 'Upper Bracket Final', 3, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'GF1', 1, 'LB-F', 2, 0),
          ('LB-R1M1', 'lower', 'Lower Round 1 - Match 1', 1, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-QF1', 1, NULL, NULL, 0),
          ('LB-R1M2', 'lower', 'Lower Round 1 - Match 2', 1, 2, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-QF2', 1, NULL, NULL, 0),
          ('LB-QF1', 'lower', 'Lower Quarterfinal 1', 2, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-SF', 1, NULL, NULL, 0),
          ('LB-QF2', 'lower', 'Lower Quarterfinal 2', 2, 2, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-SF', 2, NULL, NULL, 0),
          ('LB-SF', 'lower', 'Lower Semifinal', 3, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-F', 1, NULL, NULL, 0),
          ('LB-F', 'lower', 'Lower Bracket Final', 4, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'GF1', 2, NULL, NULL, 0),
          ('GF1', 'grand_final', 'Grand Final', 5, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, NULL, NULL, NULL, NULL, 0),
          ('GF2', 'grand_final', 'Grand Final Reset', 6, 1, NULL, NULL, 'inactive', 1, NULL, 4500, NULL, NULL, NULL, NULL, 1)`
      ),
      env.DB.prepare(
        `INSERT INTO site_settings (key, value) VALUES
          ('tournament_title', 'Teacher Chess Championship'),
          ('next_match_id', 'UB-QF1'),
          ('next_match_at', '2026-12-11T16:00:00Z'),
          ('announcement_banner', ''),
          ('bracket_reset_enabled', 'true'),
          ('default_move_interval_ms', '4500')`
      ),
    ]);
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'Invalid site action' }, 400);
};
