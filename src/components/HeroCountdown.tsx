import { Radio, Clock, Trophy, CheckCircle2, Lock } from 'lucide-react';
import { MatchSummary, Teacher } from '../types';
import { formatUkDateTime, getCountdownParts } from '../lib/time';
import { TeacherAvatar } from './TeacherAvatar';

interface HeroCountdownProps {
  nowMs: number;
  settings: Record<string, string>;
  matches: MatchSummary[];
  teacherMap: Map<string, Teacher>;
  userVotes: Record<string, string>;
  onOpenMatch: (match: MatchSummary) => void;
  onQuickVote: (matchId: string, teacherId: string) => void;
}

export function HeroCountdown({
  nowMs,
  settings,
  matches,
  teacherMap,
  userVotes,
  onOpenMatch,
  onQuickVote,
}: HeroCountdownProps) {
  const liveMatch = matches.find((m) => m.status === 'live');
  const gf2 = matches.find((m) => m.id === 'GF2');
  const gf1 = matches.find((m) => m.id === 'GF1');

  const championId =
    gf2 && gf2.status === 'completed'
      ? gf2.winnerId
      : gf1 && gf1.status === 'completed' && (!gf2 || gf2.status === 'inactive')
        ? gf1.winnerId
        : null;
  const champion = championId ? teacherMap.get(championId) : null;

  // If a match is LIVE NOW, show pulsing live hero broadcast banner
  if (liveMatch) {
    const p1 = liveMatch.player1Id ? teacherMap.get(liveMatch.player1Id) : null;
    const p2 = liveMatch.player2Id ? teacherMap.get(liveMatch.player2Id) : null;
    const totalVotes = liveMatch.votes.total;
    const p1Pct = totalVotes > 0 ? Math.round((liveMatch.votes.player1 / totalVotes) * 100) : 50;
    const p2Pct = 100 - p1Pct;

    return (
      <section className="rounded-xl bg-[#262421] border border-[#CA3431]/50 shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-[#CA3431]/25 via-[#262421] to-[#262421] px-5 py-4 sm:px-7 sm:py-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#CA3431] text-white text-xs font-display font-extrabold tracking-wider uppercase animate-pulse">
              <Radio className="w-3.5 h-3.5" />
              Live Broadcast Now
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              {liveMatch.roundName}
            </h2>
            <p className="text-sm text-[#BABABA]">
              Globally synced spoiler-free broadcast • 10+0 Rapid • Voting locked
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
            <div className="flex items-center gap-3">
              <TeacherAvatar teacher={p1} size="lg" showEloBadge highlight />
              <div className="text-left">
                <div className="font-display font-bold text-white text-base">{p1?.name ?? 'TBD'}</div>
                <div className="text-xs text-[#8B8987]">{p1Pct}% Fan Vote</div>
              </div>
            </div>

            <span className="font-display font-black text-lg text-[#8B8987]">VS</span>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="font-display font-bold text-white text-base">{p2?.name ?? 'TBD'}</div>
                <div className="text-xs text-[#8B8987]">{p2Pct}% Fan Vote</div>
              </div>
              <TeacherAvatar teacher={p2} size="lg" showEloBadge highlight />
            </div>

            <button
              onClick={() => onOpenMatch(liveMatch)}
              className="btn-chess-green px-6 py-3 rounded-lg font-display font-extrabold text-sm tracking-wide uppercase cursor-pointer whitespace-nowrap"
            >
              Watch Live Match
            </button>
          </div>
        </div>
      </section>
    );
  }

  // If tournament is crowned
  if (champion) {
    return (
      <section className="rounded-xl bg-[#262421] border border-[#F7C631]/40 shadow-xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-[#F7C631]/15 border border-[#F7C631]/40 flex items-center justify-center text-[#F7C631] shrink-0">
            <Trophy className="w-9 h-9" />
          </div>
          <div>
            <div className="text-xs font-display font-extrabold uppercase tracking-widest text-[#F7C631]">
              Tournament Champion
            </div>
            <h2 className="font-display text-2xl sm:text-4xl font-black text-white mt-0.5">
              {champion.name}
            </h2>
            <p className="text-sm text-[#BABABA] mt-1">
              {champion.title} • {champion.elo} ELO • Teacher Chess Championship Winner
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <TeacherAvatar teacher={champion} size="xl" showEloBadge highlight />
          {(gf2?.status === 'completed' ? gf2 : gf1) && (
            <button
              onClick={() => onOpenMatch((gf2?.status === 'completed' ? gf2 : gf1)!)}
              className="btn-chess-green px-5 py-3 rounded-lg font-display font-bold text-sm cursor-pointer"
            >
              Review Grand Final
            </button>
          )}
        </div>
      </section>
    );
  }

  // Find next upcoming match (prioritize configured next_match_id if upcoming & scheduled, else earliest scheduled)
  const scheduledUpcoming = matches
    .filter((m) => m.status === 'upcoming' && m.player1Id && m.player2Id && m.scheduledAt)
    .sort((a, b) => Date.parse(a.scheduledAt!) - Date.parse(b.scheduledAt!));
  const nextId = settings.next_match_id;
  const configuredNext = matches.find(
    (m) => m.id === nextId && m.status === 'upcoming' && m.player1Id && m.player2Id
  );
  const nextMatch =
    (configuredNext?.scheduledAt ? configuredNext : undefined) ??
    scheduledUpcoming[0] ??
    configuredNext ??
    matches.find((m) => m.status === 'upcoming' && m.player1Id && m.player2Id) ??
    matches[0];

  const targetIso = nextMatch?.scheduledAt || settings.next_match_at;
  const countdown = getCountdownParts(targetIso, nowMs);

  const p1 = nextMatch?.player1Id ? teacherMap.get(nextMatch.player1Id) : null;
  const p2 = nextMatch?.player2Id ? teacherMap.get(nextMatch.player2Id) : null;
  const userPick = nextMatch ? userVotes[nextMatch.id] : undefined;
  const totalVotes = nextMatch?.votes.total ?? 0;
  const p1Pct =
    totalVotes > 0 && nextMatch ? Math.round((nextMatch.votes.player1 / totalVotes) * 100) : 50;
  const p2Pct = 100 - p1Pct;
  const canVote =
    Boolean(nextMatch) &&
    nextMatch.status === 'upcoming' &&
    !nextMatch.votingLocked &&
    Boolean(p1 && p2) &&
    !userPick;

  return (
    <section className="rounded-xl bg-[#262421] border border-[#3A3733] shadow-xl overflow-hidden">
      <div className="p-5 sm:p-7 grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
        {/* Left: Countdown Clock */}
        <div className="xl:col-span-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[#81B64C]">
              <Clock className="w-4 h-4" />
              Next Match • {formatUkDateTime(targetIso)}
            </div>
            {nextMatch?.hasGames && nextMatch.scheduledAt && !countdown.isExpired && (
              <span className="px-2 py-0.5 rounded bg-[#81B64C]/20 border border-[#81B64C]/40 text-[10px] font-display font-bold uppercase text-[#81B64C]">
                Scheduled & Armed
              </span>
            )}
          </div>

          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
            {nextMatch ? `${nextMatch.roundName} (${nextMatch.id})` : 'Upcoming Match'}
          </h2>

          <div className="grid grid-cols-4 gap-2 sm:gap-3 pt-1 max-w-md">
            {[
              { label: 'Days', val: countdown.days },
              { label: 'Hours', val: countdown.hours },
              { label: 'Mins', val: countdown.minutes },
              { label: 'Secs', val: countdown.seconds },
            ].map((item) => (
              <div
                key={item.label}
                className="bg-[#21201D] border border-[#3A3733] rounded-lg py-2.5 px-2 text-center"
              >
                <div className="font-display font-black text-2xl sm:text-3xl text-white tabular-nums">
                  {String(item.val).padStart(2, '0')}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#8B8987] font-semibold mt-0.5">
                  {item.label}
                </div>
              </div>
            ))}
          </div>

          {countdown.isExpired && nextMatch?.status === 'upcoming' && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#E58F2A]/15 border border-[#E58F2A]/40 text-xs font-display font-bold text-[#E58F2A] animate-pulse">
              Match Imminent — Awaiting Broadcast
            </div>
          )}
        </div>

        {/* Right: Featured Matchup + Inline Fan Vote */}
        <div className="xl:col-span-7 bg-[#21201D] border border-[#3A3733] rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <TeacherAvatar
                teacher={p1}
                size="lg"
                showEloBadge
                highlight={Boolean(p1 && userPick === p1.id)}
              />
              <div className="min-w-0">
                <div className="font-display font-bold text-white text-base sm:text-lg truncate">
                  {p1?.name ?? 'TBD'}
                </div>
                <div className="text-xs text-[#8B8987] truncate">{p1?.title ?? 'Awaiting opponent'}</div>
              </div>
            </div>

            <div className="px-3 py-1 rounded bg-[#262421] border border-[#3A3733] font-display font-black text-xs text-[#BABABA]">
              VS
            </div>

            <div className="flex items-center gap-3 flex-1 min-w-0 sm:flex-row-reverse sm:text-right">
              <TeacherAvatar
                teacher={p2}
                size="lg"
                showEloBadge
                highlight={Boolean(p2 && userPick === p2.id)}
              />
              <div className="min-w-0">
                <div className="font-display font-bold text-white text-base sm:text-lg truncate">
                  {p2?.name ?? 'TBD'}
                </div>
                <div className="text-xs text-[#8B8987] truncate">{p2?.title ?? 'Awaiting opponent'}</div>
              </div>
            </div>
          </div>

          {/* Vote progress split bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#81B64C]">
                {p1?.name ?? 'Player 1'} ({p1Pct}%)
              </span>
              <span className="text-[#8B8987]">{totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}</span>
              <span className="text-[#5C8BB0]">
                ({p2Pct}%) {p2?.name ?? 'Player 2'}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#302E2B] flex">
              <div
                className="bg-[#81B64C] transition-all duration-300"
                style={{ width: `${p1Pct}%` }}
              />
              <div
                className="bg-[#5C8BB0] transition-all duration-300"
                style={{ width: `${p2Pct}%` }}
              />
            </div>
          </div>

          {/* Inline quick vote buttons */}
          {p1 && p2 && nextMatch && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {userPick ? (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#81B64C]">
                  <CheckCircle2 className="w-4 h-4" />
                  Picked {teacherMap.get(userPick)?.name}
                </div>
              ) : nextMatch.votingLocked ? (
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B8987]">
                  <Lock className="w-3.5 h-3.5" />
                  Voting Locked
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={!canVote}
                    onClick={() => onQuickVote(nextMatch.id, p1.id)}
                    className="btn-chess-green px-3.5 py-1.5 rounded-md text-xs font-display font-bold cursor-pointer"
                  >
                    Vote {p1.name.split(' ')[0]}
                  </button>
                  <button
                    disabled={!canVote}
                    onClick={() => onQuickVote(nextMatch.id, p2.id)}
                    className="bg-[#5C8BB0] hover:bg-[#6B9AC0] shadow-[0_3px_0_0_#3A5B75] active:translate-y-0.5 text-white px-3.5 py-1.5 rounded-md text-xs font-display font-bold cursor-pointer transition"
                  >
                    Vote {p2.name.split(' ')[0]}
                  </button>
                </div>
              )}

              <button
                onClick={() => onOpenMatch(nextMatch)}
                className="text-xs font-semibold text-[#BABABA] hover:text-white underline underline-offset-4 cursor-pointer"
              >
                Match Details & Nickname
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
