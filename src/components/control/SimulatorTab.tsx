import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { CalendarClock, Dices, Play, Radio, RefreshCw, Save, CheckCircle2, Sparkles } from 'lucide-react';
import { AdminMatchRecord, GameRecord, Teacher } from '../../types';
import { simulateMatchSeries, SimulationProgress, SimulatedMatchOutput } from '../../engine/simulator';
import { adminMatchAction } from '../../lib/api';
import { formatUkDateTime, isoToUkDateTimeLocal, ukDateTimeLocalToIso } from '../../lib/time';
import { ChessBoard } from '../ChessBoard';
import { GameReviewView } from '../GameReviewView';
import { TeacherAvatar } from '../TeacherAvatar';

interface SimulatorTabProps {
  matches: AdminMatchRecord[];
  teachers: Teacher[];
  defaultIntervalMs: number;
  onRefresh: () => Promise<void>;
}

export function SimulatorTab({
  matches,
  teachers,
  defaultIntervalMs,
  onRefresh,
}: SimulatorTabProps) {
  const readyMatches = useMemo(
    () => matches.filter((m) => m.player1Id && m.player2Id && m.status !== 'inactive'),
    [matches]
  );

  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    () => readyMatches.find((m) => m.status === 'upcoming')?.id ?? readyMatches[0]?.id ?? 'UB-QF1'
  );
  const [whiteChoice, setWhiteChoice] = useState<'p1' | 'p2' | 'random'>('random');
  const [moveIntervalMs, setMoveIntervalMs] = useState<number>(defaultIntervalMs || 4500);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<SimulationProgress | null>(null);
  const [preview, setPreview] = useState<SimulatedMatchOutput | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showFullPreviewReview, setShowFullPreviewReview] = useState(false);

  // Single-match schedule helper state
  const [planUkLocal, setPlanUkLocal] = useState<string>(() =>
    isoToUkDateTimeLocal(new Date(Date.now() + 5 * 60_000).toISOString())
  );

  // Batch auto-planner state
  const [batchStartUk, setBatchStartUk] = useState<string>(() =>
    isoToUkDateTimeLocal(new Date(Date.now() + 5 * 60_000).toISOString())
  );
  const [batchSpacingMins, setBatchSpacingMins] = useState<number>(15);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchBanner, setBatchBanner] = useState<string | null>(null);

  const selectedMatch = readyMatches.find((m) => m.id === selectedMatchId) ?? readyMatches[0];
  const p1 = selectedMatch?.player1Id ? teacherMap.get(selectedMatch.player1Id) : null;
  const p2 = selectedMatch?.player2Id ? teacherMap.get(selectedMatch.player2Id) : null;

  useEffect(() => {
    if (!selectedMatch) return;
    if (selectedMatch.scheduledAt && Date.parse(selectedMatch.scheduledAt) > Date.now()) {
      setPlanUkLocal(isoToUkDateTimeLocal(selectedMatch.scheduledAt));
    } else {
      setPlanUkLocal(isoToUkDateTimeLocal(new Date(Date.now() + 5 * 60_000).toISOString()));
    }
  }, [selectedMatch?.id]);

  const unsimulatedReadyMatches = useMemo(
    () =>
      readyMatches.filter((m) => m.status === 'upcoming' && !m.hasGames),
    [readyMatches]
  );

  const applyOffsetMinutes = (mins: number) => {
    setPlanUkLocal(isoToUkDateTimeLocal(new Date(Date.now() + mins * 60_000).toISOString()));
  };

  const runSimulation = async () => {
    if (!selectedMatch || !p1 || !p2) return;
    setError(null);
    setStatusMsg(null);
    setPreview(null);
    setShowFullPreviewReview(false);
    setRunning(true);

    const pickP1White =
      whiteChoice === 'p1' ? true : whiteChoice === 'p2' ? false : Math.random() < 0.5;
    const whiteTeacher = pickP1White ? p1 : p2;
    const blackTeacher = pickP1White ? p2 : p1;

    try {
      const output = await simulateMatchSeries({
        matchId: selectedMatch.id,
        whiteTeacher,
        blackTeacher,
        onProgress: (p) => setProgress(p),
      });
      setPreview(output);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stockfish simulation failed');
    } finally {
      setRunning(false);
    }
  };

  const handlePublish = async (
    publishMode: 'ready' | 'live' | 'completed',
    scheduleOptions?: { scheduledAt: string; setAsNextHero: boolean }
  ) => {
    if (!selectedMatch || !preview) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      await adminMatchAction({
        action: 'save_simulation',
        matchId: selectedMatch.id,
        games: preview.games,
        publishMode,
        moveIntervalMs,
        scheduledAt: scheduleOptions?.scheduledAt,
        setAsNextHero: scheduleOptions?.setAsNextHero,
      });
      await onRefresh();
      setStatusMsg(
        publishMode === 'live'
          ? `${selectedMatch.id} saved and LIVE broadcast started!`
          : publishMode === 'completed'
            ? `${selectedMatch.id} published as completed and bracket updated!`
            : scheduleOptions?.scheduledAt
              ? `${selectedMatch.id} saved & scheduled to auto-start at ${formatUkDateTime(scheduleOptions.scheduledAt)}!`
              : `${selectedMatch.id} simulation saved as ready!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save simulation');
    } finally {
      setSaving(false);
    }
  };

  const handleBatchPlanAll = async () => {
    if (unsimulatedReadyMatches.length === 0 || running || batchRunning) return;
    setError(null);
    setStatusMsg(null);
    setPreview(null);
    setRunning(true);
    setBatchRunning(true);

    const startIso = ukDateTimeLocalToIso(batchStartUk);
    const baseMs = Math.max(Date.now() + 60_000, Date.parse(startIso) || Date.now() + 60_000);
    const spacingMs = Math.max(1, batchSpacingMins) * 60_000;

    try {
      for (let i = 0; i < unsimulatedReadyMatches.length; i++) {
        const m = unsimulatedReadyMatches[i];
        const t1 = teacherMap.get(m.player1Id ?? '');
        const t2 = teacherMap.get(m.player2Id ?? '');
        if (!t1 || !t2) continue;

        const whiteFirst = Math.random() < 0.5;
        const whiteTeacher = whiteFirst ? t1 : t2;
        const blackTeacher = whiteFirst ? t2 : t1;
        const targetIso = new Date(baseMs + i * spacingMs).toISOString();

        setBatchBanner(
          `Match ${i + 1}/${unsimulatedReadyMatches.length} (${m.id}: ${t1.name} vs ${t2.name}) -> ${formatUkDateTime(targetIso)}`
        );

        const output = await simulateMatchSeries({
          matchId: m.id,
          whiteTeacher,
          blackTeacher,
          onProgress: (p) => setProgress(p),
        });

        await adminMatchAction({
          action: 'save_simulation',
          matchId: m.id,
          games: output.games,
          publishMode: 'ready',
          moveIntervalMs,
          scheduledAt: targetIso,
          setAsNextHero: i === 0,
        });
      }

      await onRefresh();
      setStatusMsg(
        `Planned & armed ${unsimulatedReadyMatches.length} matches starting ${formatUkDateTime(new Date(baseMs).toISOString())} (every ${batchSpacingMins} min).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch match planning failed');
    } finally {
      setBatchBanner(null);
      setBatchRunning(false);
      setRunning(false);
    }
  };

  const previewGamesWithIds: GameRecord[] = useMemo(() => {
    if (!preview) return [];
    return preview.games.map((g, i) => ({ ...g, id: `preview-${i + 1}` }));
  }, [preview]);

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-4 space-y-1.5">
          <label className="block text-xs font-bold text-[#BABABA]">Select Ready Match</label>
          <select
            value={selectedMatch?.id ?? ''}
            onChange={(e) => {
              setSelectedMatchId(e.target.value);
              setPreview(null);
              setShowFullPreviewReview(false);
              setStatusMsg(null);
            }}
            disabled={running}
            className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white focus:outline-none focus:border-[#81B64C]"
          >
            {readyMatches.map((m) => {
              const t1 = teacherMap.get(m.player1Id ?? '')?.name ?? 'TBD';
              const t2 = teacherMap.get(m.player2Id ?? '')?.name ?? 'TBD';
              return (
                <option key={m.id} value={m.id}>
                  [{m.status.toUpperCase()}] {m.id}: {t1} vs {t2}
                </option>
              );
            })}
          </select>
        </div>

        <div className="md:col-span-3 space-y-1.5">
          <label className="block text-xs font-bold text-[#BABABA]">White Pieces</label>
          <select
            value={whiteChoice}
            onChange={(e) => setWhiteChoice(e.target.value as 'p1' | 'p2' | 'random')}
            disabled={running}
            className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white focus:outline-none focus:border-[#81B64C]"
          >
            <option value="random">Randomize Colors</option>
            {p1 && <option value="p1">{p1.name} (White)</option>}
            {p2 && <option value="p2">{p2.name} (White)</option>}
          </select>
        </div>

        <div className="md:col-span-2 space-y-1.5">
          <label className="block text-xs font-bold text-[#BABABA]">Live Pace (ms)</label>
          <input
            type="number"
            min={500}
            max={30000}
            step={500}
            value={moveIntervalMs}
            onChange={(e) => setMoveIntervalMs(Number(e.target.value) || 4500)}
            disabled={running}
            className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white focus:outline-none focus:border-[#81B64C]"
          />
        </div>

        <div className="md:col-span-3">
          <button
            onClick={runSimulation}
            disabled={running || !p1 || !p2}
            className="btn-chess-green w-full py-2.5 px-4 rounded-lg font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? 'Simulating...' : preview ? 'Re-roll Simulation' : 'Simulate & Analyze'}
          </button>
        </div>
      </div>

      {/* Live Progress Board */}
      {running && progress && (
        <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-4 max-w-[260px] mx-auto w-full">
            <ChessBoard fen={progress.currentFen || new Chess().fen()} />
          </div>
          <div className="md:col-span-8 space-y-3">
            <div className="text-xs font-display font-bold uppercase tracking-wider text-[#81B64C]">
              {batchBanner
                ? `Batch Planner • ${batchBanner}`
                : progress.phase === 'analyzing'
                  ? 'Stockfish Post-Game Analysis'
                  : 'Simulating Match'}
            </div>
            <div className="font-display font-bold text-base text-white">{progress.message}</div>
            {progress.totalPlies ? (
              <div className="w-full h-2.5 bg-[#302E2B] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#81B64C] transition-all duration-150"
                  style={{
                    width: `${Math.min(100, Math.round((progress.ply / progress.totalPlies) * 100))}%`,
                  }}
                />
              </div>
            ) : null}
            <p className="text-xs text-[#8B8987]">
              Running client-side Stockfish WASM Web Worker. Draws automatically trigger color-swapped tiebreaks.
            </p>
          </div>
        </div>
      )}

      {/* Preview Sandbox */}
      {preview && !running && selectedMatch && (
        <div className="bg-[#21201D] border border-[#81B64C]/50 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <TeacherAvatar teacher={teacherMap.get(preview.winnerId)} size="md" highlight />
              <div>
                <div className="text-xs font-display font-bold uppercase tracking-wider text-[#81B64C]">
                  Sandbox Preview (Unpublished)
                </div>
                <div className="font-display font-extrabold text-lg text-white">
                  Winner: {teacherMap.get(preview.winnerId)?.name} ({preview.games.length}{' '}
                  {preview.games.length === 1 ? 'game' : 'games'})
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowFullPreviewReview((s) => !s)}
                className="btn-chess-dark px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer"
              >
                {showFullPreviewReview ? 'Hide Board Review' : 'Inspect Full Board Review'}
              </button>
              <button
                onClick={runSimulation}
                className="btn-chess-dark px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5" />
                Discard & Re-roll
              </button>
              <button
                disabled={saving}
                onClick={() => handlePublish('ready')}
                className="btn-chess-dark px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Ready
              </button>
              <button
                disabled={saving}
                onClick={() => handlePublish('live')}
                className="bg-[#CA3431] hover:bg-[#dc3c39] text-white px-4 py-2 rounded-lg text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5" />
                Save & Go Live
              </button>
              <button
                disabled={saving}
                onClick={() => handlePublish('completed')}
                className="btn-chess-green px-4 py-2 rounded-lg text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Publish Completed
              </button>
            </div>
          </div>

          <div className="bg-[#262421] border border-[#3A3733] rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-display font-bold text-white flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-[#81B64C]" />
                Plan & Auto-Start Schedule (UK Time — Europe/London)
              </div>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {[
                  { label: '+2 min', mins: 2 },
                  { label: '+5 min', mins: 5 },
                  { label: '+15 min', mins: 15 },
                  { label: '+1 hr', mins: 60 },
                ].map((opt) => (
                  <button
                    key={opt.mins}
                    type="button"
                    onClick={() => applyOffsetMinutes(opt.mins)}
                    className="px-2 py-1 rounded bg-[#21201D] hover:bg-[#34312D] border border-[#3E3B37] text-[11px] font-semibold text-[#BABABA] hover:text-white cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="datetime-local"
                value={planUkLocal}
                onChange={(e) => setPlanUkLocal(e.target.value)}
                className="px-3 py-2 rounded-lg bg-[#21201D] border border-[#3E3B37] text-xs text-white"
              />
              <button
                disabled={saving || !planUkLocal}
                onClick={() =>
                  handlePublish('ready', {
                    scheduledAt: ukDateTimeLocalToIso(planUkLocal),
                    setAsNextHero: true,
                  })
                }
                className="btn-chess-green px-4 py-2 rounded-lg text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Save & Schedule Auto-Start
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {preview.games.map((g) => (
              <div
                key={g.gameNumber}
                className="bg-[#262421] border border-[#3A3733] rounded-lg p-3 text-xs space-y-1"
              >
                <div className="flex justify-between font-display font-bold text-white">
                  <span>
                    Game {g.gameNumber}: {teacherMap.get(g.whiteTeacherId)?.name} (W) vs{' '}
                    {teacherMap.get(g.blackTeacherId)?.name} (B)
                  </span>
                  <span className="text-[#81B64C]">{g.result}</span>
                </div>
                <div className="text-[#BABABA]">
                  {g.openingName} • {g.totalPlies} plies • {g.termination}
                </div>
                <div className="text-[#8B8987]">
                  Accuracy: White {g.whiteAccuracy}% | Black {g.blackAccuracy}% • Blunders:{' '}
                  {g.whiteSummary?.blunder ?? 0} / {g.blackSummary?.blunder ?? 0}
                </div>
              </div>
            ))}
          </div>

          {showFullPreviewReview && (
            <div className="pt-2 border-t border-[#3A3733]">
              <GameReviewView
                previewData={{
                  matchId: selectedMatch.id,
                  roundName: `${selectedMatch.roundName} (Sandbox Preview)`,
                  games: previewGamesWithIds,
                  teachers,
                  winnerId: preview.winnerId,
                }}
              />
            </div>
          )}
        </div>
      )}

      {statusMsg && (
        <div className="rounded-lg bg-[#81B64C]/20 border border-[#81B64C]/50 px-4 py-2.5 text-xs font-semibold text-white">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-[#CA3431]/20 border border-[#CA3431]/50 px-4 py-2.5 text-xs text-[#FF9B99]">
          {error}
        </div>
      )}

      {/* Batch Match Auto-Planner */}
      <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#81B64C]" />
              Batch Plan & Auto-Schedule Ready Matches
            </h4>
            <p className="text-xs text-[#8B8987]">
              Pre-simulate all {unsimulatedReadyMatches.length} unsimulated ready match(es) and queue them to auto-start back-to-back.
            </p>
          </div>
          {unsimulatedReadyMatches.length > 0 && (
            <span className="px-2.5 py-1 rounded bg-[#262421] border border-[#3A3733] text-[11px] font-display font-bold text-[#81B64C]">
              {unsimulatedReadyMatches.map((m) => m.id).join(', ')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 space-y-1">
            <label className="block text-xs text-[#BABABA]">First Match Kickoff (UK Time)</label>
            <input
              type="datetime-local"
              value={batchStartUk}
              onChange={(e) => setBatchStartUk(e.target.value)}
              disabled={running}
              className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white"
            />
          </div>
          <div className="md:col-span-3 space-y-1">
            <label className="block text-xs text-[#BABABA]">Gap Between Matches (min)</label>
            <input
              type="number"
              min={1}
              max={1440}
              value={batchSpacingMins}
              onChange={(e) => setBatchSpacingMins(Number(e.target.value) || 15)}
              disabled={running}
              className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white"
            />
          </div>
          <div className="md:col-span-4">
            <button
              onClick={handleBatchPlanAll}
              disabled={running || unsimulatedReadyMatches.length === 0}
              className="btn-chess-green w-full py-2.5 px-4 rounded-lg font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <CalendarClock className="w-4 h-4" />
              {batchRunning
                ? 'Batch Simulating...'
                : unsimulatedReadyMatches.length === 0
                  ? 'All Ready Matches Simulated'
                  : `Simulate & Schedule All (${unsimulatedReadyMatches.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
