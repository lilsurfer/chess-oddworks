export interface Env {
  DB: D1Database;
  ADMIN_SESSION_SECRET?: string;
}

export type BracketType = 'upper' | 'lower' | 'grand_final';
export type MatchStatus = 'upcoming' | 'live' | 'completed' | 'inactive';

export interface TeacherRow {
  id: string;
  name: string;
  title: string;
  elo: number;
  avatar_path: string;
  seed: number;
  created_at: string;
  updated_at: string;
}

export interface MatchRow {
  id: string;
  bracket: BracketType;
  round_name: string;
  round_order: number;
  slot_order: number;
  player1_id: string | null;
  player2_id: string | null;
  winner_id: string | null;
  loser_id: string | null;
  status: MatchStatus;
  voting_locked: number;
  scheduled_at: string | null;
  broadcast_started_at: string | null;
  broadcast_paused_at: string | null;
  move_interval_ms: number;
  winner_next_match_id: string | null;
  winner_next_slot: number | null;
  loser_next_match_id: string | null;
  loser_next_slot: number | null;
  is_bracket_reset: number;
  updated_at: string;
}

export interface GameRow {
  id: string;
  match_id: string;
  game_number: number;
  is_archived: number;
  white_teacher_id: string;
  black_teacher_id: string;
  white_elo_snapshot: number;
  black_elo_snapshot: number;
  pgn: string;
  result: string;
  termination: string;
  winner_id: string | null;
  total_plies: number;
  moves_json: string;
  clock_times_json: string;
  white_accuracy: number;
  black_accuracy: number;
  white_summary_json: string;
  black_summary_json: string;
  opening_name: string;
  created_at: string;
}

export interface SiteSettingRow {
  key: string;
  value: string;
  updated_at: string;
}

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: string;
  captured?: string;
  promotion?: string;
  isCheck: boolean;
  isCheckmate: boolean;
  isCastle: boolean;
  fenBefore: string;
  fenAfter: string;
  evalCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  classification: string;
  winPercentAfter: number;
  accuracy: number;
  whiteClockMs: number;
  blackClockMs: number;
}
