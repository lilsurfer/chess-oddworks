-- Teacher Chess Championship (chess.oddworks.fun)
-- Cloudflare D1 (SQLite) Schema & Initial Seed Data

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS teachers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Faculty Master',
  elo INTEGER NOT NULL,
  avatar_path TEXT NOT NULL,
  seed INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  bracket TEXT NOT NULL CHECK (bracket IN ('upper', 'lower', 'grand_final')),
  round_name TEXT NOT NULL,
  round_order INTEGER NOT NULL,
  slot_order INTEGER NOT NULL,
  player1_id TEXT REFERENCES teachers(id),
  player2_id TEXT REFERENCES teachers(id),
  winner_id TEXT REFERENCES teachers(id),
  loser_id TEXT REFERENCES teachers(id),
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'live', 'completed', 'inactive')),
  voting_locked INTEGER NOT NULL DEFAULT 0,
  scheduled_at TEXT,
  broadcast_started_at TEXT,
  broadcast_paused_at TEXT,
  move_interval_ms INTEGER NOT NULL DEFAULT 4500,
  winner_next_match_id TEXT,
  winner_next_slot INTEGER,
  loser_next_match_id TEXT,
  loser_next_slot INTEGER,
  is_bracket_reset INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  game_number INTEGER NOT NULL DEFAULT 1,
  is_archived INTEGER NOT NULL DEFAULT 0,
  white_teacher_id TEXT NOT NULL REFERENCES teachers(id),
  black_teacher_id TEXT NOT NULL REFERENCES teachers(id),
  white_elo_snapshot INTEGER NOT NULL,
  black_elo_snapshot INTEGER NOT NULL,
  pgn TEXT NOT NULL,
  result TEXT NOT NULL,
  termination TEXT NOT NULL,
  winner_id TEXT REFERENCES teachers(id),
  total_plies INTEGER NOT NULL,
  moves_json TEXT NOT NULL,
  clock_times_json TEXT NOT NULL,
  white_accuracy REAL NOT NULL,
  black_accuracy REAL NOT NULL,
  white_summary_json TEXT NOT NULL,
  black_summary_json TEXT NOT NULL,
  opening_name TEXT NOT NULL DEFAULT 'Standard Opening',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS predictors (
  voter_hash TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS votes (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  voter_hash TEXT NOT NULL,
  voted_teacher_id TEXT NOT NULL REFERENCES teachers(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (match_id, voter_hash)
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  ip_hash TEXT PRIMARY KEY,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  locked_until TEXT
);

CREATE INDEX IF NOT EXISTS idx_games_match_active ON games(match_id, is_archived, game_number);
CREATE INDEX IF NOT EXISTS idx_votes_match ON votes(match_id);
CREATE INDEX IF NOT EXISTS idx_votes_voter ON votes(voter_hash);
CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status);

-- Seed 8 Teachers
INSERT OR IGNORE INTO teachers (id, name, title, elo, avatar_path, seed) VALUES
  ('gary-wood', 'Gary Wood', 'Faculty Grandmaster', 2850, '/assets/teachers/gary-wood.png', 1),
  ('emmanuel-edet', 'Emmanuel Edet', 'Faculty Grandmaster', 2850, '/assets/teachers/emmanuel-edet.png', 2),
  ('pete-mitchell', 'Pete Mitchell', 'International Master', 2600, '/assets/teachers/pete-mitchell.png', 3),
  ('christopher-hardy', 'Christopher Hardy', 'Candidate Master', 2000, '/assets/teachers/christopher-hardy.png', 4),
  ('michael-deavile', 'Michael Deavile', 'Club Tactician', 1700, '/assets/teachers/michael-deavile.png', 5),
  ('sophie-weir', 'Sophie Weir', 'Positional Specialist', 1400, '/assets/teachers/sophie-weir.png', 6),
  ('bill-humphreys', 'Bill Humphreys', 'Rising Contender', 1150, '/assets/teachers/bill-humphreys.png', 7),
  ('robert-blunden', 'Robert Blunden', 'Chaos Challenger', 700, '/assets/teachers/robert-blunden.png', 8);

-- Seed 8-Player Double Elimination Bracket (15 matches including optional GF2 Bracket Reset)
INSERT OR IGNORE INTO matches (
  id, bracket, round_name, round_order, slot_order,
  player1_id, player2_id, status, voting_locked, scheduled_at,
  move_interval_ms, winner_next_match_id, winner_next_slot,
  loser_next_match_id, loser_next_slot, is_bracket_reset
) VALUES
  -- Upper Bracket Quarterfinals (Round 1)
  ('UB-QF1', 'upper', 'Upper Quarterfinal 1', 1, 1, 'robert-blunden', 'bill-humphreys', 'upcoming', 0, '2026-12-11T16:00:00Z', 4500, 'UB-SF1', 1, 'LB-R1M1', 1, 0),
  ('UB-QF2', 'upper', 'Upper Quarterfinal 2', 1, 2, 'gary-wood', 'emmanuel-edet', 'upcoming', 0, '2026-12-11T17:00:00Z', 4500, 'UB-SF1', 2, 'LB-R1M1', 2, 0),
  ('UB-QF3', 'upper', 'Upper Quarterfinal 3', 1, 3, 'michael-deavile', 'sophie-weir', 'upcoming', 0, '2026-12-11T18:00:00Z', 4500, 'UB-SF2', 1, 'LB-R1M2', 1, 0),
  ('UB-QF4', 'upper', 'Upper Quarterfinal 4', 1, 4, 'christopher-hardy', 'pete-mitchell', 'upcoming', 0, '2026-12-11T19:00:00Z', 4500, 'UB-SF2', 2, 'LB-R1M2', 2, 0),

  -- Upper Bracket Semifinals (crossed losers to avoid immediate rematches)
  ('UB-SF1', 'upper', 'Upper Semifinal 1', 2, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'UB-F', 1, 'LB-QF2', 2, 0),
  ('UB-SF2', 'upper', 'Upper Semifinal 2', 2, 2, NULL, NULL, 'upcoming', 0, NULL, 4500, 'UB-F', 2, 'LB-QF1', 2, 0),

  -- Upper Bracket Final
  ('UB-F', 'upper', 'Upper Bracket Final', 3, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'GF1', 1, 'LB-F', 2, 0),

  -- Lower Bracket Round 1
  ('LB-R1M1', 'lower', 'Lower Round 1 - Match 1', 1, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-QF1', 1, NULL, NULL, 0),
  ('LB-R1M2', 'lower', 'Lower Round 1 - Match 2', 1, 2, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-QF2', 1, NULL, NULL, 0),

  -- Lower Bracket Quarterfinals
  ('LB-QF1', 'lower', 'Lower Quarterfinal 1', 2, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-SF', 1, NULL, NULL, 0),
  ('LB-QF2', 'lower', 'Lower Quarterfinal 2', 2, 2, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-SF', 2, NULL, NULL, 0),

  -- Lower Bracket Semifinal
  ('LB-SF', 'lower', 'Lower Semifinal', 3, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'LB-F', 1, NULL, NULL, 0),

  -- Lower Bracket Final
  ('LB-F', 'lower', 'Lower Bracket Final', 4, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, 'GF1', 2, NULL, NULL, 0),

  -- Grand Final & Optional Bracket Reset
  ('GF1', 'grand_final', 'Grand Final', 5, 1, NULL, NULL, 'upcoming', 0, NULL, 4500, NULL, NULL, NULL, NULL, 0),
  ('GF2', 'grand_final', 'Grand Final Reset', 6, 1, NULL, NULL, 'inactive', 1, NULL, 4500, NULL, NULL, NULL, NULL, 1);

-- Seed Default Site Settings
INSERT OR IGNORE INTO site_settings (key, value) VALUES
  ('tournament_title', 'Teacher Chess Championship'),
  ('next_match_id', 'UB-QF1'),
  ('next_match_at', '2026-12-11T16:00:00Z'),
  ('announcement_banner', ''),
  ('bracket_reset_enabled', 'true'),
  ('default_move_interval_ms', '4500');
