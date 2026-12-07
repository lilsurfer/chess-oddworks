import { Lock, Radio, Trophy, CheckCircle2, Swords } from 'lucide-react';
import { MatchSummary, Teacher } from '../types';
import { formatUkDateTime } from '../lib/time';
import { TeacherAvatar } from './TeacherAvatar';

interface TournamentBracketProps {
  matches: MatchSummary[];
  teacherMap: Map<string, Teacher>;
  userVotes: Record<string, string>;
  onSelectMatch: (match: MatchSummary) => void;
}

function MatchCard({
  match,
  teacherMap,
  userPick,
  onSelect,
}: {
  match: MatchSummary;
  teacherMap: Map<string, Teacher>;
  userPick?: string;
  onSelect: (m: MatchSummary) => void;
}) {
  const p1 = match.player1Id ? teacherMap.get(match.player1Id) : null;
  const p2 = match.player2Id ? teacherMap.get(match.player2Id) : null;
  const isLive = match.status === 'live';
  const isCompleted = match.status === 'completed';
  const isInactive = match.status === 'inactive';

  const totalVotes = match.votes.total;
  const p1Pct = totalVotes > 0 ? Math.round((match.votes.player1 / totalVotes) * 100) : 50;

  const renderPlayerRow = (
    teacher: Teacher | null | undefined,
    isWinner: boolean,
    isLoser: boolean,
    picked: boolean
  ) => (
    <div
      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded transition ${
        isWinner
          ? 'bg-[#81B64C]/18 border border-[#81B64C]/40'
          : isLoser
            ? 'bg-[#21201D]/60 opacity-60'
            : 'bg-[#21201D]'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <TeacherAvatar teacher={teacher} size="xs" highlight={isWinner} />
        <span
          className={`text-xs font-semibold truncate ${
            teacher ? (isWinner ? 'text-white font-bold' : 'text-[#EAEAEA]') : 'text-[#8B8987] italic'
          }`}
        >
          {teacher?.name ?? 'TBD'}
        </span>
        {picked && (
          <span title="Your vote">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#81B64C] shrink-0" />
          </span>
        )}
      </div>
      <span className="text-[11px] font-display font-bold text-[#8B8987] shrink-0">
        {teacher ? teacher.elo : '—'}
      </span>
    </div>
  );

  return (
    <button
      type="button"
      onClick={() => !isInactive && onSelect(match)}
      disabled={isInactive}
      className={`w-full text-left rounded-lg p-2.5 border transition-all ${
        isInactive
          ? 'bg-[#21201D]/40 border-[#34312D] opacity-45 cursor-default'
          : isLive
            ? 'bg-[#262421] border-[#CA3431] shadow-[0_0_20px_rgba(202,52,49,0.2)] hover:border-[#e64b48] cursor-pointer'
            : isCompleted
              ? 'bg-[#262421] border-[#3E3B37] hover:border-[#81B64C] cursor-pointer'
              : 'bg-[#262421] border-[#3A3733] hover:border-[#81B64C]/80 cursor-pointer'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="font-display font-extrabold text-[11px] tracking-wide text-[#BABABA]">
          {match.id}
        </span>
        {isLive ? (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#CA3431] text-white text-[10px] font-display font-bold uppercase animate-pulse">
            <Radio className="w-2.5 h-2.5" />
            Live
          </span>
        ) : isCompleted ? (
          <span className="text-[10px] font-display font-bold uppercase px-1.5 py-0.5 rounded bg-[#81B64C]/20 text-[#81B64C]">
            Review
          </span>
        ) : isInactive ? (
          <span className="text-[10px] font-semibold text-[#8B8987]">If Needed</span>
        ) : match.votingLocked ? (
          <span className="inline-flex items-center gap-1 text-[10px] text-[#8B8987]">
            <Lock className="w-2.5 h-2.5" />
            Locked
          </span>
        ) : (
          <span className="text-[10px] text-[#8B8987]">
            {match.scheduledAt ? formatUkDateTime(match.scheduledAt).replace(' UK', '') : 'Vote Open'}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        {renderPlayerRow(
          p1,
          isCompleted && Boolean(p1) && match.winnerId === p1?.id,
          isCompleted && Boolean(p1) && match.loserId === p1?.id,
          Boolean(p1 && userPick === p1.id)
        )}
        {renderPlayerRow(
          p2,
          isCompleted && Boolean(p2) && match.winnerId === p2?.id,
          isCompleted && Boolean(p2) && match.loserId === p2?.id,
          Boolean(p2 && userPick === p2.id)
        )}
      </div>

      {/* Tiny vote split bar */}
      {!isInactive && p1 && p2 && totalVotes > 0 && (
        <div className="mt-2">
          <div className="h-1 w-full rounded-full overflow-hidden bg-[#302E2B] flex">
            <div className="bg-[#81B64C]" style={{ width: `${p1Pct}%` }} />
            <div className="bg-[#5C8BB0]" style={{ width: `${100 - p1Pct}%` }} />
          </div>
        </div>
      )}
    </button>
  );
}

export function TournamentBracket({
  matches,
  teacherMap,
  userVotes,
  onSelectMatch,
}: TournamentBracketProps) {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const get = (id: string) => byId.get(id);

  const ubQf = ['UB-QF1', 'UB-QF2', 'UB-QF3', 'UB-QF4'].map(get).filter(Boolean) as MatchSummary[];
  const ubSf = ['UB-SF1', 'UB-SF2'].map(get).filter(Boolean) as MatchSummary[];
  const ubF = get('UB-F');

  const lbR1 = ['LB-R1M1', 'LB-R1M2'].map(get).filter(Boolean) as MatchSummary[];
  const lbQf = ['LB-QF1', 'LB-QF2'].map(get).filter(Boolean) as MatchSummary[];
  const lbSf = get('LB-SF');
  const lbF = get('LB-F');

  const gf1 = get('GF1');
  const gf2 = get('GF2');

  const championId =
    gf2 && gf2.status === 'completed'
      ? gf2.winnerId
      : gf1 && gf1.status === 'completed' && (!gf2 || gf2.status === 'inactive')
        ? gf1.winnerId
        : null;
  const champion = championId ? teacherMap.get(championId) : null;

  return (
    <div className="space-y-6">
      {/* Upper Bracket + Grand Final */}
      <div className="rounded-xl bg-[#262421] border border-[#3A3733] p-4 sm:p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#81B64C]" />
            <h3 className="font-display text-lg font-extrabold text-white tracking-tight">
              Upper Bracket & Grand Final
            </h3>
          </div>
          <span className="text-xs text-[#8B8987]">
            Click any match to vote, watch live, or inspect Game Review
          </span>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="min-w-[920px] grid grid-cols-4 gap-5 items-stretch">
            {/* Column 1: Upper Quarterfinals */}
            <div className="flex flex-col justify-between gap-4">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-[#8B8987] px-1">
                Quarterfinals
              </div>
              <div className="flex flex-col justify-around gap-4 flex-1">
                {ubQf.map((m) => (
                  <MatchCard
                    key={m.id}
                    match={m}
                    teacherMap={teacherMap}
                    userPick={userVotes[m.id]}
                    onSelect={onSelectMatch}
                  />
                ))}
              </div>
            </div>

            {/* Column 2: Upper Semifinals */}
            <div className="flex flex-col justify-between gap-4">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-[#8B8987] px-1">
                Semifinals
              </div>
              <div className="flex flex-col justify-around gap-8 flex-1">
                {ubSf.map((m) => (
                  <MatchCard
                    key={m.id}
                    match={m}
                    teacherMap={teacherMap}
                    userPick={userVotes[m.id]}
                    onSelect={onSelectMatch}
                  />
                ))}
              </div>
            </div>

            {/* Column 3: Upper Final */}
            <div className="flex flex-col justify-between gap-4">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-[#8B8987] px-1">
                Upper Final
              </div>
              <div className="flex flex-col justify-center flex-1">
                {ubF && (
                  <MatchCard
                    match={ubF}
                    teacherMap={teacherMap}
                    userPick={userVotes[ubF.id]}
                    onSelect={onSelectMatch}
                  />
                )}
              </div>
            </div>

            {/* Column 4: Grand Final + Reset + Champion */}
            <div className="flex flex-col justify-between gap-4">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-[#F7C631] px-1 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" />
                Grand Final
              </div>
              <div className="flex flex-col justify-center gap-4 flex-1">
                {gf1 && (
                  <MatchCard
                    match={gf1}
                    teacherMap={teacherMap}
                    userPick={userVotes[gf1.id]}
                    onSelect={onSelectMatch}
                  />
                )}
                {gf2 && (
                  <MatchCard
                    match={gf2}
                    teacherMap={teacherMap}
                    userPick={userVotes[gf2.id]}
                    onSelect={onSelectMatch}
                  />
                )}

                <div className="rounded-lg bg-[#21201D] border border-[#F7C631]/30 p-3 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#F7C631]/15 flex items-center justify-center text-[#F7C631] shrink-0">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-display font-bold uppercase tracking-wider text-[#F7C631]">
                      Champion
                    </div>
                    <div className="text-xs font-display font-bold text-white truncate">
                      {champion ? champion.name : 'To Be Crowned'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Lower Bracket */}
      <div className="rounded-xl bg-[#262421] border border-[#3A3733] p-4 sm:p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div className="flex items-center gap-2.5">
            <Swords className="w-4 h-4 text-[#E58F2A]" />
            <h3 className="font-display text-lg font-extrabold text-white tracking-tight">
              Lower Bracket (Elimination)
            </h3>
          </div>
          <span className="text-xs text-[#8B8987]">
            Crossed seeding prevents immediate rematches • One loss here eliminates
          </span>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="min-w-[920px] grid grid-cols-4 gap-5 items-stretch">
            <div className="flex flex-col justify-between gap-4">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-[#8B8987] px-1">
                Lower Round 1
              </div>
              <div className="flex flex-col justify-around gap-4 flex-1">
                {lbR1.map((m) => (
                  <MatchCard
                    key={m.id}
                    match={m}
                    teacherMap={teacherMap}
                    userPick={userVotes[m.id]}
                    onSelect={onSelectMatch}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-[#8B8987] px-1">
                Lower Quarterfinals
              </div>
              <div className="flex flex-col justify-around gap-4 flex-1">
                {lbQf.map((m) => (
                  <MatchCard
                    key={m.id}
                    match={m}
                    teacherMap={teacherMap}
                    userPick={userVotes[m.id]}
                    onSelect={onSelectMatch}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-[#8B8987] px-1">
                Lower Semifinal
              </div>
              <div className="flex flex-col justify-center flex-1">
                {lbSf && (
                  <MatchCard
                    match={lbSf}
                    teacherMap={teacherMap}
                    userPick={userVotes[lbSf.id]}
                    onSelect={onSelectMatch}
                  />
                )}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-[#E58F2A] px-1">
                Lower Final
              </div>
              <div className="flex flex-col justify-center flex-1">
                {lbF && (
                  <MatchCard
                    match={lbF}
                    teacherMap={teacherMap}
                    userPick={userVotes[lbF.id]}
                    onSelect={onSelectMatch}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
