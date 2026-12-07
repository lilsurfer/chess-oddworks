import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Pause,
  Play,
  RotateCw,
  Trophy,
} from 'lucide-react';
import {
  ClassificationCounts,
  GameRecord,
  MatchDetailPayload,
  MoveClassification,
  Teacher,
} from '../types';
import { fetchMatchDetail } from '../lib/api';
import { cueForMove, soundEngine } from '../lib/sound';
import { formatChessClock } from '../lib/time';
import { ChessBoard } from './ChessBoard';
import { CLASSIFICATION_META, ClassificationBadge } from './ClassificationBadge';
import { EvalBar } from './EvalBar';
import { EvalGraph } from './EvalGraph';
import { TeacherAvatar } from './TeacherAvatar';

interface GameReviewViewProps {
  matchId?: string;
  previewData?: {
    roundName: string;
    matchId: string;
    games: GameRecord[];
    teachers: Teacher[];
    winnerId: string | null;
  };
  onBack?: () => void;
}

const SUMMARY_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'blunder',
  'miss',
];

export function GameReviewView({ matchId, previewData, onBack }: GameReviewViewProps) {
  const [detail, setDetail] = useState<MatchDetailPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gameIndex, setGameIndex] = useState(0);
  const [ply, setPly] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [sandboxFen, setSandboxFen] = useState<string | null>(null);

  useEffect(() => {
    if (previewData || !matchId) return;
    let cancelled = false;
    fetchMatchDetail(matchId)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        setGameIndex(0);
        setPly(res.games[0]?.moves.length ?? 0);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load game review');
      });
    return () => {
      cancelled = true;
    };
  }, [matchId, previewData]);

  useEffect(() => {
    if (previewData) {
      setGameIndex(0);
      setPly(previewData.games[0]?.moves.length ?? 0);
    }
  }, [previewData]);

  const games = previewData ? previewData.games : (detail?.games ?? []);
  const teachers = previewData ? previewData.teachers : (detail?.teachers ?? []);
  const activeGame = games[gameIndex] ?? null;
  const moves = activeGame?.moves ?? [];

  const teacherMap = useMemo(() => {
    const map = new Map<string, Teacher>();
    for (const t of teachers) map.set(t.id, t);
    return map;
  }, [teachers]);

  const goToPly = (nextPly: number, playAudio = true) => {
    const clamped = Math.max(0, Math.min(moves.length, nextPly));
    setSandboxFen(null);
    setPly(clamped);
    if (playAudio && clamped > 0 && clamped !== ply) {
      const m = moves[clamped - 1];
      if (m) soundEngine.play(cueForMove(m));
    }
  };

  // Auto-play timer
  useEffect(() => {
    if (!autoPlaying) return;
    if (ply >= moves.length) {
      setAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      goToPly(ply + 1, true);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [autoPlaying, ply, moves.length]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setAutoPlaying(false);
        goToPly(ply - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setAutoPlaying(false);
        goToPly(ply + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setAutoPlaying(false);
        goToPly(0, false);
      } else if (e.key === 'End') {
        e.preventDefault();
        setAutoPlaying(false);
        goToPly(moves.length, false);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlaying((a) => !a);
      } else if (e.key.toLowerCase() === 'f') {
        setFlipped((fl) => !fl);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [ply, moves.length]);

  if (error) {
    return (
      <div className="rounded-xl bg-[#262421] border border-[#CA3431]/50 p-6 text-center space-y-3">
        <p className="text-sm text-[#FF9B99]">{error}</p>
        {onBack && (
          <button onClick={onBack} className="btn-chess-dark px-4 py-2 rounded-lg text-sm cursor-pointer">
            Back
          </button>
        )}
      </div>
    );
  }

  if (!activeGame) {
    return (
      <div className="rounded-xl bg-[#262421] border border-[#3A3733] p-10 text-center text-[#BABABA]">
        {detail ? 'No analyzed game records available for this match yet.' : 'Loading Game Review...'}
      </div>
    );
  }

  const currentMove = ply > 0 ? moves[ply - 1] : null;
  const fen = sandboxFen ?? currentMove?.fenAfter ?? new Chess().fen();
  const whiteTeacher = teacherMap.get(activeGame.whiteTeacherId);
  const blackTeacher = teacherMap.get(activeGame.blackTeacherId);
  const topTeacher = flipped ? whiteTeacher : blackTeacher;
  const bottomTeacher = flipped ? blackTeacher : whiteTeacher;
  const clockPoint = activeGame.clockTimes[ply] ?? { whiteMs: 600_000, blackMs: 600_000 };
  const topClock = flipped ? clockPoint.whiteMs : clockPoint.blackMs;
  const bottomClock = flipped ? clockPoint.blackMs : clockPoint.whiteMs;

  const winnerId = previewData ? previewData.winnerId : detail?.match.winnerId ?? activeGame.winnerId;
  const winnerTeacher = winnerId ? teacherMap.get(winnerId) : null;

  const handleSandboxMove = (uci: string) => {
    try {
      const board = new Chess(fen);
      const res = board.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      if (res) {
        setSandboxFen(board.fen());
        soundEngine.play(
          res.san.includes('#')
            ? 'gameEnd'
            : res.san.includes('+')
              ? 'check'
              : res.captured
                ? 'capture'
                : 'move'
        );
      }
    } catch {
      // invalid move
    }
  };

  const handleCopyPgn = async () => {
    try {
      await navigator.clipboard.writeText(activeGame.pgn);
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadPgn = () => {
    const blob = new Blob([activeGame.pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeGame.matchId}-game-${activeGame.gameNumber}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const whiteSummary = activeGame.whiteSummary as ClassificationCounts | null;
  const blackSummary = activeGame.blackSummary as ClassificationCounts | null;

  const moveRows: { num: number; white?: (typeof moves)[number]; black?: (typeof moves)[number] }[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    moveRows.push({
      num: Math.floor(i / 2) + 1,
      white: moves[i],
      black: moves[i + 1],
    });
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#262421] border border-[#3A3733] rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="p-2 rounded-lg bg-[#21201D] hover:bg-[#34312D] text-[#BABABA] hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-display font-bold uppercase tracking-wider text-[#81B64C]">
                Game Review • {previewData ? previewData.matchId : detail?.match.id}
              </span>
              {activeGame.result && (
                <span className="px-2 py-0.5 rounded bg-[#21201D] text-xs font-display font-bold text-white">
                  {activeGame.result}
                </span>
              )}
            </div>
            <h2 className="font-display font-extrabold text-base sm:text-lg text-white">
              {previewData ? previewData.roundName : detail?.match.roundName}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {games.length > 1 && (
            <div className="flex items-center gap-1 bg-[#21201D] p-1 rounded-lg border border-[#3A3733]">
              {games.map((g, idx) => (
                <button
                  key={g.gameNumber}
                  onClick={() => {
                    setAutoPlaying(false);
                    setSandboxFen(null);
                    setGameIndex(idx);
                    setPly(g.moves.length);
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-display font-bold cursor-pointer ${
                    gameIndex === idx ? 'bg-[#81B64C] text-white' : 'text-[#BABABA] hover:text-white'
                  }`}
                >
                  Game {g.gameNumber} {g.result ? `(${g.result})` : ''}
                </button>
              ))}
            </div>
          )}

          <button
            onClick={handleCopyPgn}
            className="btn-chess-dark px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            {copiedPgn ? 'Copied PGN' : 'Copy PGN'}
          </button>
          <button
            onClick={handleDownloadPgn}
            className="btn-chess-dark px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            .pgn
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Board Column */}
        <div className="lg:col-span-7 flex flex-col gap-2.5">
          {/* Top player */}
          <div className="flex items-center justify-between bg-[#262421] border border-[#3A3733] rounded-lg px-3.5 py-2">
            <div className="flex items-center gap-3 min-w-0">
              <TeacherAvatar teacher={topTeacher} size="sm" />
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-white truncate">
                  {topTeacher?.name ?? 'Unknown'}{' '}
                  <span className="text-xs font-normal text-[#8B8987]">
                    ({flipped ? activeGame.whiteEloSnapshot : activeGame.blackEloSnapshot})
                  </span>
                </div>
              </div>
            </div>
            <div className="font-display font-bold text-sm tabular-nums px-2.5 py-1 rounded bg-[#21201D] text-[#BABABA]">
              {formatChessClock(topClock)}
            </div>
          </div>

          <div className="flex items-stretch gap-2.5 w-full max-w-[580px] mx-auto">
            <div className="w-7 sm:w-8 shrink-0">
              <EvalBar
                evalCp={currentMove ? currentMove.evalCp : 25}
                mateIn={currentMove ? currentMove.mateIn : null}
                flipped={flipped}
              />
            </div>
            <div className="flex-1 min-w-0">
              <ChessBoard
                fen={fen}
                lastMove={
                  !sandboxFen && currentMove
                    ? { from: currentMove.from, to: currentMove.to }
                    : null
                }
                classification={!sandboxFen && currentMove ? currentMove.classification : null}
                bestMoveUci={!sandboxFen && currentMove ? currentMove.bestMoveUci : null}
                showBestMoveArrow={!sandboxFen}
                flipped={flipped}
                interactive
                onUserMove={handleSandboxMove}
              />
            </div>
          </div>

          {/* Bottom player */}
          <div className="flex items-center justify-between bg-[#262421] border border-[#3A3733] rounded-lg px-3.5 py-2">
            <div className="flex items-center gap-3 min-w-0">
              <TeacherAvatar teacher={bottomTeacher} size="sm" />
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-white truncate">
                  {bottomTeacher?.name ?? 'Unknown'}{' '}
                  <span className="text-xs font-normal text-[#8B8987]">
                    ({flipped ? activeGame.blackEloSnapshot : activeGame.whiteEloSnapshot})
                  </span>
                </div>
              </div>
            </div>
            <div className="font-display font-bold text-sm tabular-nums px-2.5 py-1 rounded bg-[#21201D] text-[#BABABA]">
              {formatChessClock(bottomClock)}
            </div>
          </div>

          {/* Playback Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#262421] border border-[#3A3733] rounded-lg p-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  setAutoPlaying(false);
                  goToPly(0, false);
                }}
                title="First move (Home)"
                className="btn-chess-dark p-2 rounded cursor-pointer"
              >
                <ChevronFirst className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  setAutoPlaying(false);
                  goToPly(ply - 1);
                }}
                title="Previous move (Left arrow)"
                className="btn-chess-dark p-2 rounded cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  if (ply >= moves.length) goToPly(0, false);
                  setAutoPlaying((a) => !a);
                }}
                title="Play / Pause (Space)"
                className="btn-chess-green px-4 py-2 rounded font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {autoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {autoPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                onClick={() => {
                  setAutoPlaying(false);
                  goToPly(ply + 1);
                }}
                title="Next move (Right arrow)"
                className="btn-chess-dark p-2 rounded cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  setAutoPlaying(false);
                  goToPly(moves.length, false);
                }}
                title="Last move (End)"
                className="btn-chess-dark p-2 rounded cursor-pointer"
              >
                <ChevronLast className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {sandboxFen && (
                <button
                  onClick={() => setSandboxFen(null)}
                  className="px-2.5 py-1.5 rounded bg-[#E58F2A]/20 text-[#E58F2A] text-xs font-bold cursor-pointer"
                >
                  Return to Game
                </button>
              )}
              <button
                onClick={() => setFlipped((f) => !f)}
                title="Flip board (F)"
                className="btn-chess-dark px-3 py-2 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Flip
              </button>
            </div>
          </div>
        </div>

        {/* Review Sidebar */}
        <div className="lg:col-span-5 space-y-4">
          {/* Winner Banner + Accuracy Scores */}
          <div className="bg-[#262421] border border-[#3A3733] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-display font-bold text-[#81B64C]">
                  {activeGame.openingName}
                </div>
                <div className="text-xs text-[#BABABA]">{activeGame.termination}</div>
              </div>
              {winnerTeacher && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7C631]/15 border border-[#F7C631]/40 text-xs font-display font-bold text-[#F7C631]">
                  <Trophy className="w-3.5 h-3.5" />
                  {winnerTeacher.name}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#21201D] border border-[#3A3733] rounded-lg p-3 text-center">
                <div className="text-[11px] text-[#BABABA] truncate">{whiteTeacher?.name} (White)</div>
                <div className="font-display font-black text-2xl text-white mt-0.5">
                  {activeGame.whiteAccuracy !== null ? `${activeGame.whiteAccuracy.toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#8B8987]">Accuracy</div>
              </div>
              <div className="bg-[#21201D] border border-[#3A3733] rounded-lg p-3 text-center">
                <div className="text-[11px] text-[#BABABA] truncate">{blackTeacher?.name} (Black)</div>
                <div className="font-display font-black text-2xl text-white mt-0.5">
                  {activeGame.blackAccuracy !== null ? `${activeGame.blackAccuracy.toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#8B8987]">Accuracy</div>
              </div>
            </div>

            <EvalGraph moves={moves} currentPly={ply} onSelectPly={(p) => goToPly(p, false)} />
          </div>

          {/* Move List */}
          <div className="bg-[#262421] border border-[#3A3733] rounded-xl overflow-hidden">
            <div className="bg-[#21201D] px-4 py-2.5 border-b border-[#3A3733] flex items-center justify-between">
              <span className="text-xs font-display font-bold text-white">Moves</span>
              <span className="text-[11px] text-[#8B8987]">
                {ply} / {moves.length} plies
              </span>
            </div>
            <div className="p-2.5 max-h-[240px] overflow-y-auto space-y-1">
              {moveRows.map((row) => (
                <div key={row.num} className="grid grid-cols-12 items-center text-xs">
                  <span className="col-span-2 text-[#8B8987] font-display font-bold px-2">
                    {row.num}.
                  </span>
                  {row.white ? (
                    <button
                      onClick={() => {
                        setAutoPlaying(false);
                        goToPly(row.white!.ply, true);
                      }}
                      className={`col-span-5 flex items-center gap-1.5 px-2 py-1 rounded text-left cursor-pointer ${
                        ply === row.white.ply
                          ? 'bg-[#81B64C]/25 text-white font-bold'
                          : 'text-[#EAEAEA] hover:bg-[#302E2B]'
                      }`}
                    >
                      <span>{row.white.san}</span>
                      <ClassificationBadge classification={row.white.classification} size="xs" />
                    </button>
                  ) : (
                    <span className="col-span-5" />
                  )}
                  {row.black ? (
                    <button
                      onClick={() => {
                        setAutoPlaying(false);
                        goToPly(row.black!.ply, true);
                      }}
                      className={`col-span-5 flex items-center gap-1.5 px-2 py-1 rounded text-left cursor-pointer ${
                        ply === row.black.ply
                          ? 'bg-[#81B64C]/25 text-white font-bold'
                          : 'text-[#EAEAEA] hover:bg-[#302E2B]'
                      }`}
                    >
                      <span>{row.black.san}</span>
                      <ClassificationBadge classification={row.black.classification} size="xs" />
                    </button>
                  ) : (
                    <span className="col-span-5" />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Classification Breakdown */}
          {whiteSummary && blackSummary && (
            <div className="bg-[#262421] border border-[#3A3733] rounded-xl p-4">
              <h4 className="text-xs font-display font-bold uppercase tracking-wider text-[#BABABA] mb-2.5">
                Move Breakdown
              </h4>
              <div className="grid grid-cols-12 text-[11px] font-semibold text-[#8B8987] pb-1.5 border-b border-[#3A3733]">
                <span className="col-span-3 text-center">White</span>
                <span className="col-span-6 text-center">Category</span>
                <span className="col-span-3 text-center">Black</span>
              </div>
              <div className="divide-y divide-[#302E2B]">
                {SUMMARY_ORDER.map((cat) => {
                  const meta = CLASSIFICATION_META[cat];
                  const wc = whiteSummary[cat] ?? 0;
                  const bc = blackSummary[cat] ?? 0;
                  return (
                    <div key={cat} className="grid grid-cols-12 items-center py-1.5 text-xs">
                      <span className="col-span-3 text-center font-display font-bold text-white">
                        {wc}
                      </span>
                      <span className="col-span-6 flex items-center justify-center gap-1.5">
                        <ClassificationBadge classification={cat} size="xs" />
                        <span style={{ color: meta.color }} className="font-semibold">
                          {meta.label}
                        </span>
                      </span>
                      <span className="col-span-3 text-center font-display font-bold text-white">
                        {bc}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
