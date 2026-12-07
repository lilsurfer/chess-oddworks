export type BracketType = 'upper' | 'lower' | 'grand_final';
export type MatchStatus = 'upcoming' | 'live' | 'completed' | 'inactive';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'miss';

export interface ClassificationCounts {
  brilliant: number;
  great: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  inaccuracy: number;
  mistake: number;
  blunder: number;
  miss: number;
}

export interface Teacher {
  id: string;
  name: string;
  title: string;
  elo: number;
  avatarPath: string;
  seed: number;
}

export interface VoteTally {
  player1: number;
  player2: number;
  total: number;
}

export interface MatchSummary {
  id: string;
  bracket: BracketType;
  roundName: string;
  roundOrder: number;
  slotOrder: number;
  player1Id: string | null;
  player2Id: string | null;
  winnerId: string | null;
  loserId: string | null;
  status: MatchStatus;
  votingLocked: boolean;
  scheduledAt: string | null;
  broadcastStartedAt: string | null;
  broadcastPausedAt: string | null;
  moveIntervalMs: number;
  winnerNextMatchId: string | null;
  winnerNextSlot: number | null;
  loserNextMatchId: string | null;
  loserNextSlot: number | null;
  isBracketReset: boolean;
  hasGames: boolean;
  votes: VoteTally;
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
  classification: MoveClassification;
  winPercentAfter: number;
  accuracy: number;
  whiteClockMs: number;
  blackClockMs: number;
}

export interface ClockPoint {
  whiteMs: number;
  blackMs: number;
}

export interface GameRecord {
  id: string;
  matchId: string;
  gameNumber: number;
  whiteTeacherId: string;
  blackTeacherId: string;
  whiteEloSnapshot: number;
  blackEloSnapshot: number;
  pgn: string;
  result: string | null;
  termination: string | null;
  winnerId: string | null;
  totalPlies: number;
  moves: AnalyzedMove[];
  clockTimes: ClockPoint[];
  whiteAccuracy: number | null;
  blackAccuracy: number | null;
  whiteSummary: ClassificationCounts | null;
  blackSummary: ClassificationCounts | null;
  openingName: string;
}

export interface LiveBroadcastState {
  currentGameNumber: number;
  visiblePly: number;
  totalBroadcastTicks: number;
  elapsedTicks: number;
  isFinished: boolean;
  isPaused: boolean;
}

export interface TournamentPayload {
  serverNow: string;
  settings: Record<string, string>;
  teachers: Teacher[];
  matches: MatchSummary[];
  userVotes: Record<string, string>;
  userNickname: string | null;
}

export interface MatchDetailPayload {
  serverNow: string;
  match: MatchSummary;
  liveState: LiveBroadcastState | null;
  games: GameRecord[];
  teachers: Teacher[];
  userVotedTeacherId: string | null;
}

export interface PredictorEntry {
  rank: number;
  nickname: string;
  totalVotes: number;
  decidedVotes: number;
  correctPicks: number;
  accuracy: number;
  isSelf: boolean;
}

export interface LeaderboardPayload {
  leaderboard: PredictorEntry[];
  selfEntry: PredictorEntry | null;
}

export interface AdminMatchRecord extends MatchSummary {
  liveState: LiveBroadcastState | null;
  games: GameRecord[];
}

export interface AdminPredictorRecord {
  voterHash: string;
  nickname: string;
  createdAt: string;
  voteCount: number;
}

export interface AdminStatePayload {
  serverNow: string;
  settings: Record<string, string>;
  teachers: Teacher[];
  matches: AdminMatchRecord[];
  predictors: AdminPredictorRecord[];
}
