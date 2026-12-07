import { Chess, Move } from 'chess.js';
import {
  AnalyzedMove,
  ClassificationCounts,
  ClockPoint,
  GameRecord,
  MoveClassification,
  Teacher,
} from '../types';
import { detectOpeningName, isKnownBookPrefix } from './openingBook';
import { PvLine, StockfishClient } from './stockfishClient';

export interface SimulationProgress {
  phase: 'init' | 'simulating' | 'analyzing' | 'done';
  gameNumber: number;
  ply: number;
  totalPlies?: number;
  currentFen: string;
  message: string;
}

export interface SimulatedMatchOutput {
  games: Omit<GameRecord, 'id'>[];
  winnerId: string;
  loserId: string;
}

function emptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    miss: 0,
  };
}

/**
 * Converts side-to-move centipawn/mate score into White-perspective centipawns.
 */
function toWhiteCp(
  scoreCp: number | null,
  mateIn: number | null,
  turn: 'w' | 'b'
): { cp: number; mateWhite: number | null } {
  const sign = turn === 'w' ? 1 : -1;
  if (mateIn !== null) {
    const mateWhite = mateIn * sign;
    const cp = mateWhite > 0 ? 10000 - Math.abs(mateWhite) * 20 : -10000 + Math.abs(mateWhite) * 20;
    return { cp, mateWhite };
  }
  return {
    cp: (scoreCp ?? 0) * sign,
    mateWhite: null,
  };
}

/**
 * Chess.com-style Win% formula (from White's perspective, 0..100).
 */
function cpToWinPercent(whiteCp: number): number {
  const clamped = Math.max(-2500, Math.min(2500, whiteCp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

function moveAccuracyFromWinLoss(winLoss: number): number {
  const clamped = Math.max(0, winLoss);
  const acc = 103.1668 * Math.exp(-0.04354 * clamped) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

function pieceValue(piece: string | undefined): number {
  switch (piece) {
    case 'p':
      return 1;
    case 'n':
    case 'b':
      return 3;
    case 'r':
      return 5;
    case 'q':
      return 9;
    default:
      return 0;
  }
}

function materialBalanceWhite(chess: Chess): number {
  let score = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq) continue;
      const val = pieceValue(sq.type);
      score += sq.color === 'w' ? val : -val;
    }
  }
  return score;
}

function pickWeightedIndex(weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/**
 * Tier 1: Sub-1320 custom ELO calibration layer (e.g. 700, 1150).
 * Uses MultiPV 10 at shallow depth and selects moves with ELO-calibrated blunder rates.
 */
async function chooseLowEloMove(
  client: StockfishClient,
  chess: Chess,
  elo: number,
  ply: number
): Promise<string> {
  const legal = chess.moves({ verbose: true });
  if (legal.length <= 1) {
    const m = legal[0];
    return `${m.from}${m.to}${m.promotion ?? ''}`;
  }

  // Clamp factor t in [0, 1] between 600 and 1320
  const t = Math.max(0, Math.min(1, (elo - 600) / 720));
  const depth = elo < 900 ? 2 : 3;

  await client.setOptions({ limitStrength: false, multiPv: Math.min(10, legal.length) });
  const res = await client.searchPosition(chess.fen(), { depth });
  const lines = res.lines;

  if (lines.length === 0) {
    const fallback = legal[Math.floor(Math.random() * legal.length)];
    return `${fallback.from}${fallback.to}${fallback.promotion ?? ''}`;
  }

  // ~700 ELO occasionally plays a totally random legal move (hanging pieces / ignoring threats)
  const wildRandomProb = Math.max(0.04, 0.28 * (1 - t));
  if (ply > 2 && Math.random() < wildRandomProb) {
    const m = legal[Math.floor(Math.random() * legal.length)];
    return `${m.from}${m.to}${m.promotion ?? ''}`;
  }

  // Otherwise sample from MultiPV candidates:
  // At ~700 ELO, temperature is high (flatter distribution across top 10 moves, often dropping material).
  // At ~1150 ELO, ~55% top-3 preference, still misses 2-move tactics or plays inaccuracies.
  const bestScore = lines[0].mateIn !== null ? (lines[0].mateIn > 0 ? 1500 : -1500) : (lines[0].scoreCp ?? 0);
  const temp = 420 - t * 250; // ~360cp at 700, ~195cp at 1150

  const weights = lines.map((line: PvLine, idx: number) => {
    const s = line.mateIn !== null ? (line.mateIn > 0 ? 1500 : -1500) : (line.scoreCp ?? 0);
    const loss = Math.max(0, bestScore - s);
    // Give slight extra chance to top-3 at 1150, flatter at 700
    const rankFactor = idx < 3 ? 1 + t * 0.8 : 1;
    return Math.exp(-loss / Math.max(80, temp)) * rankFactor;
  });

  const chosen = lines[pickWeightedIndex(weights)] ?? lines[0];
  return chosen.firstMove || res.bestMove;
}

/**
 * Tier 2: 1320 - 2850 Calibrated Stockfish UCI_LimitStrength layer (and full strength at >= 2800).
 */
async function chooseCalibratedMove(
  client: StockfishClient,
  chess: Chess,
  elo: number,
  ply: number
): Promise<string> {
  const legal = chess.moves({ verbose: true });
  if (legal.length === 1) {
    const m = legal[0];
    return `${m.from}${m.to}${m.promotion ?? ''}`;
  }

  if (elo >= 2800) {
    // True Super-GM strength (Gary Wood 2850 & Emmanuel Edet 2850)
    // Add tiny opening variety in plies 0..5 among equal top moves (within 15cp)
    if (ply < 6) {
      await client.setOptions({ limitStrength: false, multiPv: Math.min(3, legal.length) });
      const res = await client.searchPosition(chess.fen(), { depth: 12, movetimeMs: 400 });
      const topScore = res.lines[0]?.scoreCp ?? 0;
      const close = res.lines.filter(
        (l) => l.mateIn === null && Math.abs((l.scoreCp ?? -9999) - topScore) <= 18
      );
      if (close.length > 1) {
        return close[Math.floor(Math.random() * close.length)].firstMove;
      }
      return res.bestMove;
    }

    await client.setOptions({ limitStrength: false, multiPv: 1 });
    const res = await client.searchPosition(chess.fen(), { depth: 14, movetimeMs: 550 });
    return res.bestMove;
  }

  // 1320..2799: UCI_LimitStrength with slight opening variety
  const multiPv = ply < 8 ? Math.min(3, legal.length) : 1;
  await client.setOptions({ limitStrength: true, uciElo: elo, multiPv });
  const depth = elo >= 2400 ? 12 : elo >= 1900 ? 10 : 8;
  const movetimeMs = elo >= 2400 ? 420 : elo >= 1900 ? 280 : 180;
  const res = await client.searchPosition(chess.fen(), { depth, movetimeMs });

  if (multiPv > 1 && res.lines.length > 1) {
    const top = res.lines[0]?.scoreCp ?? 0;
    const near = res.lines.filter(
      (l) => l.mateIn === null && Math.abs((l.scoreCp ?? -9999) - top) <= 25
    );
    if (near.length > 1 && Math.random() < 0.45) {
      return near[Math.floor(Math.random() * near.length)].firstMove;
    }
  }
  return res.bestMove;
}

function classifyMove(params: {
  inBook: boolean;
  playedUci: string;
  bestMoveUci: string | null;
  moverWinBefore: number;
  moverWinAfter: number;
  secondBestWinDelta: number | null;
  wasForced: boolean;
  materialSacrificed: boolean;
  wasMissedWin: boolean;
}): MoveClassification {
  if (params.inBook) return 'book';

  const winLoss = Math.max(0, params.moverWinBefore - params.moverWinAfter);
  const isBestMove = params.bestMoveUci !== null && params.playedUci === params.bestMoveUci;

  // Brilliant: sound sacrifice that maintains or improves strong winning chances
  if (
    params.materialSacrificed &&
    winLoss <= 2.2 &&
    params.moverWinAfter >= 52 &&
    !params.wasForced
  ) {
    return 'brilliant';
  }

  // Great: only winning/holding move (big gap to 2nd best)
  if (
    isBestMove &&
    !params.wasForced &&
    params.secondBestWinDelta !== null &&
    params.secondBestWinDelta >= 12 &&
    params.moverWinAfter >= 45
  ) {
    return 'great';
  }

  if (isBestMove || winLoss <= 0.6) return 'best';
  if (winLoss <= 2.4) return 'excellent';
  if (winLoss <= 5.5) return 'good';

  if (params.wasMissedWin && winLoss >= 9) return 'miss';
  if (winLoss <= 10.5) return 'inaccuracy';
  if (winLoss <= 20) return 'mistake';
  return 'blunder';
}

function computeThinkTimeMs(
  ply: number,
  remainingMs: number,
  elo: number,
  isCritical: boolean
): number {
  if (remainingMs <= 12000) {
    return Math.min(remainingMs - 500, 900 + Math.random() * 1400);
  }
  const base = ply < 10 ? 1800 + Math.random() * 3200 : 3500 + Math.random() * 11000;
  const thinkMultiplier = isCritical ? 1.85 : 1.0;
  const eloFactor = elo >= 2400 ? 1.15 : elo < 1200 ? 0.8 : 1.0;
  const raw = Math.round(base * thinkMultiplier * eloFactor);
  return Math.max(800, Math.min(Math.floor(remainingMs * 0.35), raw));
}

async function simulateSingleGame(params: {
  client: StockfishClient;
  matchId: string;
  gameNumber: number;
  white: Teacher;
  black: Teacher;
  onProgress?: (p: SimulationProgress) => void;
}): Promise<Omit<GameRecord, 'id'>> {
  const { client, matchId, gameNumber, white, black, onProgress } = params;
  await client.newGame();

  const chess = new Chess();
  const rawMoves: {
    move: Move;
    fenBefore: string;
    fenAfter: string;
    uci: string;
  }[] = [];

  const MAX_PLIES = 220;

  while (!chess.isGameOver() && rawMoves.length < MAX_PLIES) {
    const turn = chess.turn();
    const activeTeacher = turn === 'w' ? white : black;
    const fenBefore = chess.fen();

    const uci =
      activeTeacher.elo < 1320
        ? await chooseLowEloMove(client, chess, activeTeacher.elo, rawMoves.length)
        : await chooseCalibratedMove(client, chess, activeTeacher.elo, rawMoves.length);

    let applied: Move | null = null;
    try {
      applied = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
    } catch {
      const legal = chess.moves({ verbose: true });
      if (legal.length === 0) break;
      applied = chess.move(legal[0]);
    }

    if (!applied) break;

    rawMoves.push({
      move: applied,
      fenBefore,
      fenAfter: chess.fen(),
      uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
    });

    onProgress?.({
      phase: 'simulating',
      gameNumber,
      ply: rawMoves.length,
      currentFen: chess.fen(),
      message: `Game ${gameNumber}: Simulating ply ${rawMoves.length} (${applied.san})`,
    });
  }

  // Determine result & termination
  let result = '1/2-1/2';
  let termination = 'Draw by 220-move adjudication';
  let winnerId: string | null = null;

  if (chess.isCheckmate()) {
    const winnerColor = chess.turn() === 'w' ? 'b' : 'w';
    result = winnerColor === 'w' ? '1-0' : '0-1';
    termination = 'Checkmate';
    winnerId = winnerColor === 'w' ? white.id : black.id;
  } else if (chess.isStalemate()) {
    termination = 'Draw by stalemate';
  } else if (chess.isThreefoldRepetition()) {
    termination = 'Draw by threefold repetition';
  } else if (chess.isInsufficientMaterial()) {
    termination = 'Draw by insufficient material';
  } else if (chess.isDraw()) {
    termination = 'Draw by 50-move rule';
  }

  chess.setHeader('Event', 'Teacher Chess Championship');
  chess.setHeader('Site', 'chess.oddworks.fun');
  chess.setHeader('Round', `${matchId} (Game ${gameNumber})`);
  chess.setHeader('White', `${white.name} (${white.elo})`);
  chess.setHeader('Black', `${black.name} (${black.elo})`);
  chess.setHeader('Result', result);

  // Post-generation clean Stockfish analysis pass at full strength
  await client.newGame();
  await client.setOptions({ limitStrength: false, multiPv: 2 });

  const analyzedMoves: AnalyzedMove[] = [];
  const clockTimes: ClockPoint[] = [{ whiteMs: 600_000, blackMs: 600_000 }];
  let whiteClockMs = 600_000;
  let blackClockMs = 600_000;

  const whiteCounts = emptyCounts();
  const blackCounts = emptyCounts();
  const whiteAccList: number[] = [];
  const blackAccList: number[] = [];
  const sanHistory: string[] = [];

  // Initial eval from starting position
  let prevWhiteCp = 25;
  let prevMateWhite: number | null = null;

  for (let i = 0; i < rawMoves.length; i++) {
    const rm = rawMoves[i];
    const ply = i + 1;
    const color = rm.move.color;
    sanHistory.push(rm.move.san);

    // Evaluate position BEFORE the move with MultiPV 2 to know bestMove + 2nd best gap
    const beforeBoard = new Chess(rm.fenBefore);
    const legalCount = beforeBoard.moves().length;
    const beforeEval = await client.searchPosition(rm.fenBefore, { depth: 11, movetimeMs: 140 });
    const bestLine = beforeEval.lines[0];
    const secondLine = beforeEval.lines[1];

    const bestMoveUci = bestLine?.firstMove ?? beforeEval.bestMove ?? null;
    const beforeWhite = toWhiteCp(bestLine?.scoreCp ?? prevWhiteCp, bestLine?.mateIn ?? null, color);
    const whiteWinBefore = cpToWinPercent(beforeWhite.cp);
    const moverWinBefore = color === 'w' ? whiteWinBefore : 100 - whiteWinBefore;

    let secondBestWinDelta: number | null = null;
    if (secondLine) {
      const secWhite = toWhiteCp(secondLine.scoreCp, secondLine.mateIn, color);
      const secWinWhite = cpToWinPercent(secWhite.cp);
      const secMoverWin = color === 'w' ? secWinWhite : 100 - secWinWhite;
      secondBestWinDelta = Math.max(0, moverWinBefore - secMoverWin);
    }

    // Evaluate position AFTER the move (unless checkmate/draw already)
    const afterBoard = new Chess(rm.fenAfter);
    let afterWhiteCp = 0;
    let afterMateWhite: number | null = null;

    if (afterBoard.isCheckmate()) {
      afterMateWhite = color === 'w' ? 1 : -1;
      afterWhiteCp = color === 'w' ? 9980 : -9980;
    } else if (afterBoard.isDraw()) {
      afterWhiteCp = 0;
      afterMateWhite = null;
    } else {
      await client.setOptions({ limitStrength: false, multiPv: 1 });
      const afterEval = await client.searchPosition(rm.fenAfter, { depth: 11, movetimeMs: 140 });
      const lineAfter = afterEval.lines[0];
      const converted = toWhiteCp(
        lineAfter?.scoreCp ?? 0,
        lineAfter?.mateIn ?? null,
        afterBoard.turn()
      );
      afterWhiteCp = converted.cp;
      afterMateWhite = converted.mateWhite;
      await client.setOptions({ limitStrength: false, multiPv: 2 });
    }

    const whiteWinAfter = cpToWinPercent(afterWhiteCp);
    const moverWinAfter = color === 'w' ? whiteWinAfter : 100 - whiteWinAfter;

    // Check if material was sacrificed compared to before
    const matBefore = materialBalanceWhite(beforeBoard);
    const matAfter = materialBalanceWhite(afterBoard);
    const moverMatGain = color === 'w' ? matAfter - matBefore : matBefore - matAfter;
    const materialSacrificed = moverMatGain <= 0 && !rm.move.captured && ply > 8 && Math.abs(afterWhiteCp - beforeWhite.cp) < 90 && (rm.move.piece === 'q' || rm.move.piece === 'r' || rm.move.piece === 'b' || rm.move.piece === 'n') && afterBoard.isAttacked(rm.move.to as never, color === 'w' ? 'b' : 'w');

    const inBook = ply <= 10 && isKnownBookPrefix(sanHistory);
    const wasMissedWin =
      (beforeWhite.mateWhite !== null && (color === 'w' ? beforeWhite.mateWhite > 0 : beforeWhite.mateWhite < 0) && afterMateWhite === null) ||
      (moverWinBefore >= 80 && moverWinAfter < 62);

    const classification = classifyMove({
      inBook,
      playedUci: rm.uci,
      bestMoveUci,
      moverWinBefore,
      moverWinAfter,
      secondBestWinDelta,
      wasForced: legalCount <= 1,
      materialSacrificed,
      wasMissedWin,
    });

    const moveAcc = inBook ? 100 : moveAccuracyFromWinLoss(moverWinBefore - moverWinAfter);
    if (color === 'w') {
      whiteCounts[classification]++;
      whiteAccList.push(moveAcc);
    } else {
      blackCounts[classification]++;
      blackAccList.push(moveAcc);
    }

    // Simulated Rapid 10+0 clock deduction
    const isCritical = classification === 'brilliant' || classification === 'blunder' || Math.abs(afterWhiteCp - prevWhiteCp) > 150;
    if (color === 'w') {
      const spent = computeThinkTimeMs(ply, whiteClockMs, white.elo, isCritical);
      whiteClockMs = Math.max(1000, whiteClockMs - spent);
    } else {
      const spent = computeThinkTimeMs(ply, blackClockMs, black.elo, isCritical);
      blackClockMs = Math.max(1000, blackClockMs - spent);
    }
    clockTimes.push({ whiteMs: whiteClockMs, blackMs: blackClockMs });

    analyzedMoves.push({
      ply,
      moveNumber: Math.ceil(ply / 2),
      color,
      san: rm.move.san,
      uci: rm.uci,
      from: rm.move.from,
      to: rm.move.to,
      piece: rm.move.piece,
      captured: rm.move.captured,
      promotion: rm.move.promotion,
      isCheck: rm.move.san.includes('+') || rm.move.san.includes('#'),
      isCheckmate: rm.move.san.includes('#'),
      isCastle: rm.move.san === 'O-O' || rm.move.san === 'O-O-O',
      fenBefore: rm.fenBefore,
      fenAfter: rm.fenAfter,
      evalCp: afterMateWhite !== null ? null : afterWhiteCp,
      mateIn: afterMateWhite,
      bestMoveUci,
      classification,
      winPercentAfter: Math.round(whiteWinAfter * 10) / 10,
      accuracy: Math.round(moveAcc * 10) / 10,
      whiteClockMs,
      blackClockMs,
    });

    prevWhiteCp = afterWhiteCp;
    prevMateWhite = afterMateWhite;

    onProgress?.({
      phase: 'analyzing',
      gameNumber,
      ply,
      totalPlies: rawMoves.length,
      currentFen: rm.fenAfter,
      message: `Game ${gameNumber}: Analyzing ply ${ply}/${rawMoves.length} (${rm.move.san} — ${classification})`,
    });
  }

  void prevMateWhite;

  const avg = (arr: number[]) =>
    arr.length === 0 ? 85 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  return {
    matchId,
    gameNumber,
    whiteTeacherId: white.id,
    blackTeacherId: black.id,
    whiteEloSnapshot: white.elo,
    blackEloSnapshot: black.elo,
    pgn: chess.pgn(),
    result,
    termination,
    winnerId,
    totalPlies: analyzedMoves.length,
    moves: analyzedMoves,
    clockTimes,
    whiteAccuracy: avg(whiteAccList),
    blackAccuracy: avg(blackAccList),
    whiteSummary: whiteCounts,
    blackSummary: blackCounts,
    openingName: detectOpeningName(sanHistory),
  };
}

export async function simulateMatchSeries(params: {
  matchId: string;
  whiteTeacher: Teacher;
  blackTeacher: Teacher;
  onProgress?: (p: SimulationProgress) => void;
}): Promise<SimulatedMatchOutput> {
  const client = new StockfishClient();
  try {
    params.onProgress?.({
      phase: 'init',
      gameNumber: 1,
      ply: 0,
      currentFen: new Chess().fen(),
      message: 'Booting Stockfish WASM engine...',
    });
    await client.ensureReady();

    const games: Omit<GameRecord, 'id'>[] = [];
    let currentWhite = params.whiteTeacher;
    let currentBlack = params.blackTeacher;
    let gameNumber = 1;
    let finalWinnerId: string | null = null;

    // Loop until decisive (max 5 tiebreak games as safety ceiling)
    while (!finalWinnerId && gameNumber <= 5) {
      const game = await simulateSingleGame({
        client,
        matchId: params.matchId,
        gameNumber,
        white: currentWhite,
        black: currentBlack,
        onProgress: params.onProgress,
      });
      games.push(game);

      if (game.winnerId) {
        finalWinnerId = game.winnerId;
      } else {
        // Swap colors for tiebreak
        const tmp = currentWhite;
        currentWhite = currentBlack;
        currentBlack = tmp;
        gameNumber++;
      }
    }

    // Fallback tiebreak if 5 straight draws
    if (!finalWinnerId) {
      const last = games[games.length - 1];
      finalWinnerId =
        (last.whiteAccuracy ?? 0) >= (last.blackAccuracy ?? 0)
          ? last.whiteTeacherId
          : last.blackTeacherId;
      last.winnerId = finalWinnerId;
      last.result = finalWinnerId === last.whiteTeacherId ? '1-0' : '0-1';
      last.termination = 'Armageddon Accuracy Tiebreak';
    }

    const loserId =
      finalWinnerId === params.whiteTeacher.id ? params.blackTeacher.id : params.whiteTeacher.id;

    params.onProgress?.({
      phase: 'done',
      gameNumber: games.length,
      ply: games[games.length - 1].totalPlies,
      currentFen: games[games.length - 1].moves[games[games.length - 1].moves.length - 1]?.fenAfter ?? new Chess().fen(),
      message: 'Simulation & analysis complete!',
    });

    return {
      games,
      winnerId: finalWinnerId,
      loserId,
    };
  } finally {
    client.terminate();
  }
}
