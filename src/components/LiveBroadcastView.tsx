import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ArrowLeft, Pause, Radio, RotateCw, Trophy } from 'lucide-react';
import { MatchDetailPayload, Teacher } from '../types';
import { fetchMatchDetail } from '../lib/api';
import { cueForMove, soundEngine } from '../lib/sound';
import { formatChessClock } from '../lib/time';
import { ChessBoard } from './ChessBoard';
import { ClassificationBadge } from './ClassificationBadge';
import { EvalBar } from './EvalBar';
import { TeacherAvatar } from './TeacherAvatar';

interface LiveBroadcastViewProps {
  matchId: string;
  onBack: () => void;
  onTransitionCompleted: (matchId: string) => void;
}

export function LiveBroadcastView({
  matchId,
  onBack,
  onTransitionCompleted,
}: LiveBroadcastViewProps) {
  const [detail, setDetail] = useState<MatchDetailPayload | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [flipped, setFlipped] = useState(false);
  const [selectedGameNum, setSelectedGameNum] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lastSoundedKeyRef = useRef<string | null>(null);
  const lowTimePlayedRef = useRef<Set<string>>(new Set());

  const loadDetail = async () => {
    try {
      const data = await fetchMatchDetail(matchId);
      setServerOffsetMs(Date.parse(data.serverNow) - Date.now());
      setDetail(data);
      setError(null);
      if (data.match.status === 'completed') {
        soundEngine.play('gameEnd');
        onTransitionCompleted(matchId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load live broadcast');
    }
  };

  useEffect(() => {
    void loadDetail();
    const poll = window.setInterval(() => {
      void loadDetail();
    }, 2500);
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 200);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [matchId]);

  const teacherMap = useMemo(() => {
    const map = new Map<string, Teacher>();
    for (const t of detail?.teachers ?? []) {
      map.set(t.id, t);
    }
    return map;
  }, [detail]);

  const games = detail?.games ?? [];
  const activeBroadcastGame =
    games.find((g) => g.gameNumber === (selectedGameNum ?? detail?.liveState?.currentGameNumber ?? 1)) ??
    games[games.length - 1];

  const moves = activeBroadcastGame?.moves ?? [];
  const latestMove = moves[moves.length - 1] ?? null;

  // Play sound cue when a new ply arrives on the live broadcast
  useEffect(() => {
    if (!activeBroadcastGame) return;
    const key = `${activeBroadcastGame.gameNumber}:${moves.length}`;
    if (lastSoundedKeyRef.current === null) {
      lastSoundedKeyRef.current = key;
      if (moves.length <= 1) {
        soundEngine.play('gameStart');
      }
      return;
    }
    if (lastSoundedKeyRef.current !== key && latestMove) {
      lastSoundedKeyRef.current = key;
      soundEngine.play(cueForMove(latestMove));
    }
  }, [activeBroadcastGame?.gameNumber, moves.length]);

  // Calculate smoothly ticking clock for the active side
  const serverNowAligned = nowMs + serverOffsetMs;
  const intervalMs = detail?.match.moveIntervalMs ?? 4500;
  const startMs = detail?.match.broadcastStartedAt
    ? Date.parse(detail.match.broadcastStartedAt)
    : serverNowAligned;
  const isPaused = Boolean(detail?.liveState?.isPaused);
  const subTickProgressMs = isPaused
    ? 0
    : Math.max(0, (serverNowAligned - startMs) % Math.max(500, intervalMs));

  const latestClock = activeBroadcastGame?.clockTimes[moves.length] ?? {
    whiteMs: 600_000,
    blackMs: 600_000,
  };
  const isWhiteTurn = moves.length % 2 === 0;
  const whiteLiveMs = isWhiteTurn
    ? Math.max(0, latestClock.whiteMs - subTickProgressMs)
    : latestClock.whiteMs;
  const blackLiveMs = !isWhiteTurn
    ? Math.max(0, latestClock.blackMs - subTickProgressMs)
    : latestClock.blackMs;

  useEffect(() => {
    if (whiteLiveMs < 60_000 && !lowTimePlayedRef.current.has('w')) {
      lowTimePlayedRef.current.add('w');
      soundEngine.play('lowTime');
    }
    if (blackLiveMs < 60_000 && !lowTimePlayedRef.current.has('b')) {
      lowTimePlayedRef.current.add('b');
      soundEngine.play('lowTime');
    }
  }, [whiteLiveMs, blackLiveMs]);

  if (error) {
    return (
      <div className="rounded-xl bg-[#262421] border border-[#CA3431]/50 p-6 text-center space-y-4">
        <p className="text-sm text-[#FF9B99]">{error}</p>
        <button onClick={onBack} className="btn-chess-dark px-4 py-2 rounded-lg text-sm cursor-pointer">
          Back to Bracket
        </button>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-xl bg-[#262421] border border-[#3A3733] p-10 text-center text-[#BABABA]">
        Syncing with live broadcast server...
      </div>
    );
  }

  const { match } = detail;
  const whiteTeacher = activeBroadcastGame
    ? teacherMap.get(activeBroadcastGame.whiteTeacherId)
    : match.player1Id
      ? teacherMap.get(match.player1Id)
      : null;
  const blackTeacher = activeBroadcastGame
    ? teacherMap.get(activeBroadcastGame.blackTeacherId)
    : match.player2Id
      ? teacherMap.get(match.player2Id)
      : null;

  const topTeacher = flipped ? whiteTeacher : blackTeacher;
  const bottomTeacher = flipped ? blackTeacher : whiteTeacher;
  const topClockMs = flipped ? whiteLiveMs : blackLiveMs;
  const bottomClockMs = flipped ? blackLiveMs : whiteLiveMs;
  const topActive = flipped ? isWhiteTurn : !isWhiteTurn;
  const bottomActive = flipped ? !isWhiteTurn : isWhiteTurn;

  const fen = latestMove?.fenAfter ?? new Chess().fen();

  const totalVotes = match.votes.total;
  const p1Pct = totalVotes > 0 ? Math.round((match.votes.player1 / totalVotes) * 100) : 50;

  // Group moves in pairs for Chess.com 2-column notation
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
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#262421] border border-[#3A3733] rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-lg bg-[#21201D] hover:bg-[#34312D] text-[#BABABA] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#CA3431] text-white text-[10px] font-display font-extrabold uppercase animate-pulse">
                <Radio className="w-3 h-3" />
                Live Broadcast
              </span>
              {isPaused && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E58F2A]/20 text-[#E58F2A] text-[10px] font-display font-bold uppercase">
                  <Pause className="w-3 h-3" />
                  Paused
                </span>
              )}
              <span className="text-xs font-display font-bold text-[#8B8987]">{match.id}</span>
            </div>
            <h2 className="font-display font-extrabold text-base sm:text-lg text-white">
              {match.roundName}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {games.length > 1 && (
            <div className="flex items-center gap-1 bg-[#21201D] p-1 rounded-lg border border-[#3A3733]">
              {games.map((g) => (
                <button
                  key={g.gameNumber}
                  onClick={() => setSelectedGameNum(g.gameNumber)}
                  className={`px-2.5 py-1 rounded text-xs font-display font-bold cursor-pointer ${
                    (activeBroadcastGame?.gameNumber ?? 1) === g.gameNumber
                      ? 'bg-[#81B64C] text-white'
                      : 'text-[#BABABA] hover:text-white'
                  }`}
                >
                  Game {g.gameNumber}
                </button>
              ))}
            </div>
          )}
          <button
            onClick={() => setFlipped((f) => !f)}
            className="btn-chess-dark px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Flip
          </button>
        </div>
      </div>

      {/* Main Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Eval Bar + Board + Player Bars */}
        <div className="lg:col-span-7 xl:col-span-7 flex flex-col gap-2.5">
          {/* Top player bar */}
          <div className="flex items-center justify-between bg-[#262421] border border-[#3A3733] rounded-lg px-3.5 py-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <TeacherAvatar teacher={topTeacher} size="sm" highlight={topActive} />
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-white truncate">
                  {topTeacher?.name ?? 'TBD'}
                </div>
                <div className="text-[11px] text-[#8B8987]">
                  {topTeacher?.elo ?? '—'} • {flipped ? 'White' : 'Black'}
                </div>
              </div>
            </div>
            <div
              className={`font-display font-extrabold text-lg tabular-nums px-3 py-1 rounded ${
                topActive
                  ? topClockMs < 60_000
                    ? 'bg-[#CA3431] text-white'
                    : 'bg-[#FFFFFF] text-[#21201D]'
                  : 'bg-[#21201D] text-[#BABABA]'
              }`}
            >
              {formatChessClock(topClockMs)}
            </div>
          </div>

          {/* Eval + Board */}
          <div className="flex items-stretch gap-2.5 w-full max-w-[600px] mx-auto">
            <div className="w-7 sm:w-8 shrink-0">
              <EvalBar
                evalCp={latestMove?.evalCp ?? 25}
                mateIn={latestMove?.mateIn ?? null}
                flipped={flipped}
              />
            </div>
            <div className="flex-1 min-w-0">
              <ChessBoard
                fen={fen}
                lastMove={latestMove ? { from: latestMove.from, to: latestMove.to } : null}
                classification={latestMove?.classification ?? null}
                flipped={flipped}
              />
            </div>
          </div>

          {/* Bottom player bar */}
          <div className="flex items-center justify-between bg-[#262421] border border-[#3A3733] rounded-lg px-3.5 py-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <TeacherAvatar teacher={bottomTeacher} size="sm" highlight={bottomActive} />
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-white truncate">
                  {bottomTeacher?.name ?? 'TBD'}
                </div>
                <div className="text-[11px] text-[#8B8987]">
                  {bottomTeacher?.elo ?? '—'} • {flipped ? 'Black' : 'White'}
                </div>
              </div>
            </div>
            <div
              className={`font-display font-extrabold text-lg tabular-nums px-3 py-1 rounded ${
                bottomActive
                  ? bottomClockMs < 60_000
                    ? 'bg-[#CA3431] text-white'
                    : 'bg-[#FFFFFF] text-[#21201D]'
                  : 'bg-[#21201D] text-[#BABABA]'
              }`}
            >
              {formatChessClock(bottomClockMs)}
            </div>
          </div>
        </div>

        {/* Right: Move Feed, Fan Poll, Opening */}
        <div className="lg:col-span-5 xl:col-span-5 space-y-4">
          {/* Fan Vote Breakdown */}
          <div className="bg-[#262421] border border-[#3A3733] rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#81B64C]">
                {teacherMap.get(match.player1Id ?? '')?.name ?? 'P1'} ({p1Pct}%)
              </span>
              <span className="text-[#8B8987]">Fan Poll ({totalVotes})</span>
              <span className="text-[#5C8BB0]">
                ({100 - p1Pct}%) {teacherMap.get(match.player2Id ?? '')?.name ?? 'P2'}
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden bg-[#302E2B] flex">
              <div className="bg-[#81B64C]" style={{ width: `${p1Pct}%` }} />
              <div className="bg-[#5C8BB0]" style={{ width: `${100 - p1Pct}%` }} />
            </div>
          </div>

          {/* Live Move List */}
          <div className="bg-[#262421] border border-[#3A3733] rounded-xl overflow-hidden flex flex-col">
            <div className="bg-[#21201D] px-4 py-3 border-b border-[#3A3733] flex items-center justify-between">
              <div>
                <div className="text-xs font-display font-bold text-white">Live Move Feed</div>
                <div className="text-[11px] text-[#8B8987]">
                  {activeBroadcastGame?.openingName || 'Standard Opening'}
                </div>
              </div>
              <span className="text-xs font-semibold text-[#BABABA]">
                Ply {moves.length}
              </span>
            </div>

            <div className="p-3 max-h-[380px] overflow-y-auto space-y-1">
              {moveRows.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#8B8987]">
                  Players are at the board. First move incoming...
                </div>
              ) : (
                moveRows.map((row) => (
                  <div
                    key={row.num}
                    className="grid grid-cols-12 items-center text-xs py-1 px-2 rounded odd:bg-[#21201D]/60"
                  >
                    <span className="col-span-2 font-display font-bold text-[#8B8987]">
                      {row.num}.
                    </span>
                    <span className="col-span-5 flex items-center gap-1.5 font-semibold text-white">
                      {row.white && (
                        <>
                          <span>{row.white.san}</span>
                          <ClassificationBadge classification={row.white.classification} size="xs" />
                        </>
                      )}
                    </span>
                    <span className="col-span-5 flex items-center gap-1.5 font-semibold text-[#EAEAEA]">
                      {row.black && (
                        <>
                          <span>{row.black.san}</span>
                          <ClassificationBadge classification={row.black.classification} size="xs" />
                        </>
                      )}
                    </span>
                  </div>
                ))
              )}
            </div>

            {activeBroadcastGame?.result && (
              <div className="bg-[#81B64C]/15 border-t border-[#81B64C]/40 px-4 py-3 flex items-center gap-2 text-xs text-white font-semibold">
                <Trophy className="w-4 h-4 text-[#F7C631] shrink-0" />
                Game {activeBroadcastGame.gameNumber} Result: {activeBroadcastGame.result} ({activeBroadcastGame.termination}) — Tiebreak starting shortly...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
