import { useState } from 'react';
import { X, Lock, CheckCircle2, Clock } from 'lucide-react';
import { MatchSummary, Teacher } from '../types';
import { formatUkDateTime } from '../lib/time';
import { getSavedNickname, setSavedNickname } from '../lib/api';
import { TeacherAvatar } from './TeacherAvatar';

interface VoteModalProps {
  match: MatchSummary;
  teacherMap: Map<string, Teacher>;
  userVotedTeacherId?: string;
  currentNickname: string | null;
  onClose: () => void;
  onSubmitVote: (matchId: string, teacherId: string, nickname?: string) => Promise<void>;
}

export function VoteModal({
  match,
  teacherMap,
  userVotedTeacherId,
  currentNickname,
  onClose,
  onSubmitVote,
}: VoteModalProps) {
  const [nickname, setNickname] = useState(currentNickname || getSavedNickname());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const p1 = match.player1Id ? teacherMap.get(match.player1Id) : null;
  const p2 = match.player2Id ? teacherMap.get(match.player2Id) : null;

  const totalVotes = match.votes.total;
  const p1Pct = totalVotes > 0 ? Math.round((match.votes.player1 / totalVotes) * 100) : 50;
  const p2Pct = 100 - p1Pct;

  const canVote =
    match.status === 'upcoming' &&
    !match.votingLocked &&
    Boolean(p1 && p2) &&
    !userVotedTeacherId;

  const handleVote = async (teacherId: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const cleanNick = nickname.trim();
      if (cleanNick.length >= 2) {
        setSavedNickname(cleanNick);
      }
      await onSubmitVote(match.id, teacherId, cleanNick || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cast vote');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-[#262421] border border-[#3E3B37] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#21201D] px-5 py-4 flex items-center justify-between border-b border-[#3A3733]">
          <div>
            <div className="text-[11px] font-display font-bold uppercase tracking-wider text-[#81B64C]">
              {match.id} • Fan Prediction
            </div>
            <h3 className="font-display font-extrabold text-lg text-white">{match.roundName}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8B8987] hover:text-white hover:bg-[#302E2B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-center gap-2 text-xs text-[#BABABA]">
            <Clock className="w-4 h-4 text-[#8B8987]" />
            <span>Scheduled: {formatUkDateTime(match.scheduledAt)}</span>
          </div>

          {/* Matchup Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { teacher: p1, votes: match.votes.player1, pct: p1Pct, color: '#81B64C' },
              { teacher: p2, votes: match.votes.player2, pct: p2Pct, color: '#5C8BB0' },
            ].map((side, idx) => {
              const t = side.teacher;
              const isPicked = Boolean(t && userVotedTeacherId === t.id);
              return (
                <div
                  key={idx}
                  className={`rounded-xl p-4 bg-[#21201D] border flex flex-col items-center text-center gap-2.5 ${
                    isPicked ? 'border-[#81B64C] ring-1 ring-[#81B64C]/40' : 'border-[#3A3733]'
                  }`}
                >
                  <TeacherAvatar teacher={t} size="lg" showEloBadge highlight={isPicked} />
                  <div>
                    <div className="font-display font-bold text-white text-sm">
                      {t?.name ?? 'TBD'}
                    </div>
                    <div className="text-[11px] text-[#8B8987]">{t?.title ?? 'Awaiting slot'}</div>
                  </div>
                  <div className="text-xs font-semibold text-[#BABABA]">
                    {side.votes} votes ({side.pct}%)
                  </div>
                  {t && canVote && (
                    <button
                      disabled={submitting}
                      onClick={() => handleVote(t.id)}
                      className={
                        idx === 0
                          ? 'btn-chess-green w-full py-2 rounded-lg text-xs font-display font-bold cursor-pointer'
                          : 'w-full py-2 rounded-lg text-xs font-display font-bold bg-[#5C8BB0] hover:bg-[#6A9AC0] shadow-[0_3px_0_0_#3A5B75] text-white cursor-pointer transition'
                      }
                    >
                      {submitting ? 'Submitting...' : `Pick ${t.name.split(' ')[0]}`}
                    </button>
                  )}
                  {isPicked && (
                    <div className="inline-flex items-center gap-1 text-xs font-bold text-[#81B64C]">
                      <CheckCircle2 className="w-4 h-4" />
                      Your Pick
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Split Bar */}
          <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#302E2B] flex">
            <div className="bg-[#81B64C] transition-all duration-300" style={{ width: `${p1Pct}%` }} />
            <div className="bg-[#5C8BB0] transition-all duration-300" style={{ width: `${p2Pct}%` }} />
          </div>

          {/* Optional Predictor Nickname */}
          {canVote && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#BABABA]">
                Predictor Leaderboard Nickname (optional)
              </label>
              <input
                type="text"
                maxLength={24}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. PawnStar_99"
                className="w-full px-3 py-2 rounded-lg bg-[#21201D] border border-[#3E3B37] text-sm text-white placeholder-[#8B8987] focus:outline-none focus:border-[#81B64C]"
              />
            </div>
          )}

          {match.votingLocked && (
            <div className="flex items-center gap-2 rounded-lg bg-[#21201D] border border-[#3A3733] px-3.5 py-2.5 text-xs text-[#BABABA]">
              <Lock className="w-4 h-4 text-[#E58F2A] shrink-0" />
              Voting is locked for this match.
            </div>
          )}

          {!p1 || !p2 ? (
            <div className="text-xs text-center text-[#8B8987]">
              Voting opens once both teachers advance into this bracket slot.
            </div>
          ) : null}

          {error && (
            <div className="rounded-lg bg-[#CA3431]/20 border border-[#CA3431]/50 px-3 py-2 text-xs text-[#FF9B99]">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
