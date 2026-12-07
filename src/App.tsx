import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MatchSummary, Teacher, TournamentPayload } from './types';
import { fetchTournament, submitVote } from './lib/api';
import { Layout, NavTab } from './components/Layout';
import { HeroCountdown } from './components/HeroCountdown';
import { TournamentBracket } from './components/TournamentBracket';
import { VoteModal } from './components/VoteModal';
import { LiveBroadcastView } from './components/LiveBroadcastView';
import { GameReviewView } from './components/GameReviewView';
import { ArchiveView } from './components/ArchiveView';
import { LeaderboardView } from './components/LeaderboardView';
import { PlayersView } from './components/PlayersView';

const ControlOverlay = lazy(() =>
  import('./components/control/ControlOverlay').then((m) => ({ default: m.ControlOverlay }))
);

type ActiveView =
  | { kind: 'tab'; tab: NavTab }
  | { kind: 'live'; matchId: string }
  | { kind: 'review'; matchId: string };

export function App() {
  const [data, setData] = useState<TournamentPayload | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [view, setView] = useState<ActiveView>({ kind: 'tab', tab: 'bracket' });
  const [voteModalMatchId, setVoteModalMatchId] = useState<string | null>(null);
  const [showControl, setShowControl] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const triggeredTargetRef = useRef<string | null>(null);
  const retryCountRef = useRef<number>(0);
  const autoEnteredLiveIdsRef = useRef<Set<string>>(new Set());
  const wasWatchingCountdownRef = useRef<string | null>(null);

  const loadTournament = useCallback(async () => {
    try {
      const payload = await fetchTournament();
      setServerOffsetMs(Date.parse(payload.serverNow) - Date.now());
      setData(payload);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tournament');
    }
  }, []);

  useEffect(() => {
    void loadTournament();
    const poll = window.setInterval(() => {
      void loadTournament();
    }, 10000);
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [loadTournament]);

  const teacherMap = useMemo(() => {
    const map = new Map<string, Teacher>();
    for (const t of data?.teachers ?? []) {
      map.set(t.id, t);
    }
    return map;
  }, [data]);

  const liveMatch = data?.matches.find((m) => m.status === 'live') ?? null;

  // Track which scheduled match is on the hero countdown, poll immediately at zero, and auto-open Live Arena
  useEffect(() => {
    if (!data) return;

    if (liveMatch) {
      if (
        view.kind === 'tab' &&
        view.tab === 'bracket' &&
        wasWatchingCountdownRef.current === liveMatch.id &&
        !autoEnteredLiveIdsRef.current.has(liveMatch.id)
      ) {
        autoEnteredLiveIdsRef.current.add(liveMatch.id);
        setView({ kind: 'live', matchId: liveMatch.id });
      }
      return;
    }

    const scheduledUpcoming = data.matches
      .filter((m) => m.status === 'upcoming' && m.player1Id && m.player2Id && m.scheduledAt)
      .sort((a, b) => Date.parse(a.scheduledAt!) - Date.parse(b.scheduledAt!));
    const nextId = data.settings.next_match_id;
    const configuredNext = data.matches.find(
      (m) => m.id === nextId && m.status === 'upcoming' && m.player1Id && m.player2Id
    );
    const nextMatch =
      (configuredNext?.scheduledAt ? configuredNext : undefined) ?? scheduledUpcoming[0];
    const targetIso = nextMatch?.scheduledAt || data.settings.next_match_at;
    if (!nextMatch || !targetIso) return;

    const targetMs = Date.parse(targetIso);
    if (Number.isNaN(targetMs)) return;

    wasWatchingCountdownRef.current = nextMatch.id;

    const alignedNow = nowMs + serverOffsetMs;
    const triggerKey = `${nextMatch.id}:${targetIso}`;
    if (triggeredTargetRef.current !== triggerKey) {
      triggeredTargetRef.current = triggerKey;
      retryCountRef.current = 0;
    }

    if (alignedNow >= targetMs && retryCountRef.current < 8) {
      retryCountRef.current += 1;
      void loadTournament();
    }
  }, [data, liveMatch, view, nowMs, serverOffsetMs, loadTournament]);

  const handleOpenMatch = (match: MatchSummary) => {
    if (match.status === 'live') {
      setView({ kind: 'live', matchId: match.id });
    } else if (match.status === 'completed') {
      setView({ kind: 'review', matchId: match.id });
    } else if (match.status === 'upcoming') {
      setVoteModalMatchId(match.id);
    }
  };

  const handleVote = async (matchId: string, teacherId: string, nickname?: string) => {
    await submitVote({ matchId, teacherId, nickname });
    await loadTournament();
  };

  const voteModalMatch = voteModalMatchId
    ? data?.matches.find((m) => m.id === voteModalMatchId) ?? null
    : null;

  const activeTab: NavTab = view.kind === 'tab' ? view.tab : 'bracket';

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={(tab) => setView({ kind: 'tab', tab })}
      announcement={data?.settings.announcement_banner}
      hasLiveMatch={Boolean(liveMatch)}
      onJumpToLive={
        liveMatch ? () => setView({ kind: 'live', matchId: liveMatch.id }) : undefined
      }
      onTriggerControl={() => setShowControl(true)}
    >
      {error && !data ? (
        <div className="rounded-xl bg-[#262421] border border-[#CA3431]/50 p-8 text-center space-y-3">
          <div className="font-display font-bold text-white">Unable to connect to tournament server</div>
          <p className="text-xs text-[#FF9B99]">{error}</p>
          <button
            onClick={() => void loadTournament()}
            className="btn-chess-green px-4 py-2 rounded-lg text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : !data ? (
        <div className="rounded-xl bg-[#262421] border border-[#3A3733] p-12 text-center text-sm text-[#BABABA]">
          Loading Teacher Chess Championship...
        </div>
      ) : view.kind === 'live' ? (
        <LiveBroadcastView
          matchId={view.matchId}
          onBack={() => {
            setView({ kind: 'tab', tab: 'bracket' });
            void loadTournament();
          }}
          onTransitionCompleted={(id) => {
            void loadTournament();
            setView({ kind: 'review', matchId: id });
          }}
        />
      ) : view.kind === 'review' ? (
        <GameReviewView
          matchId={view.matchId}
          onBack={() => setView({ kind: 'tab', tab: 'bracket' })}
        />
      ) : activeTab === 'bracket' ? (
        <div className="space-y-6">
          <HeroCountdown
            nowMs={nowMs + serverOffsetMs}
            settings={data.settings}
            matches={data.matches}
            teacherMap={teacherMap}
            userVotes={data.userVotes}
            onOpenMatch={handleOpenMatch}
            onQuickVote={(mId, tId) => void handleVote(mId, tId)}
          />
          <TournamentBracket
            matches={data.matches}
            teacherMap={teacherMap}
            userVotes={data.userVotes}
            onSelectMatch={handleOpenMatch}
          />
        </div>
      ) : activeTab === 'archive' ? (
        <ArchiveView
          matches={data.matches}
          teacherMap={teacherMap}
          onOpenReview={(id) => setView({ kind: 'review', matchId: id })}
        />
      ) : activeTab === 'leaderboard' ? (
        <LeaderboardView
          currentNickname={data.userNickname}
          matches={data.matches}
          teacherMap={teacherMap}
          userVotes={data.userVotes}
          onNicknameSaved={() => void loadTournament()}
          onOpenMatch={handleOpenMatch}
        />
      ) : (
        <PlayersView teachers={data.teachers} matches={data.matches} />
      )}

      {voteModalMatch && (
        <VoteModal
          match={voteModalMatch}
          teacherMap={teacherMap}
          userVotedTeacherId={data?.userVotes[voteModalMatch.id]}
          currentNickname={data?.userNickname ?? null}
          onClose={() => setVoteModalMatchId(null)}
          onSubmitVote={handleVote}
        />
      )}

      {showControl && (
        <Suspense fallback={null}>
          <ControlOverlay
            onClose={() => setShowControl(false)}
            onDataChanged={loadTournament}
          />
        </Suspense>
      )}
    </Layout>
  );
}
export default App;
