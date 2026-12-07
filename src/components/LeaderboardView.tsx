import { useEffect, useState } from 'react';
import { Award, Medal, UserCheck } from 'lucide-react';
import { LeaderboardPayload, MatchSummary, Teacher } from '../types';
import {
  fetchLeaderboard,
  getSavedNickname,
  savePredictorNickname,
  setSavedNickname,
} from '../lib/api';

interface LeaderboardViewProps {
  currentNickname: string | null;
  matches: MatchSummary[];
  teacherMap: Map<string, Teacher>;
  userVotes: Record<string, string>;
  onNicknameSaved: (nickname: string) => void;
  onOpenMatch: (m: MatchSummary) => void;
}

export function LeaderboardView({
  currentNickname,
  matches,
  teacherMap,
  userVotes,
  onNicknameSaved,
  onOpenMatch,
}: LeaderboardViewProps) {
  const [data, setData] = useState<LeaderboardPayload | null>(null);
  const [nickname, setNickname] = useState(currentNickname || getSavedNickname());
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await fetchLeaderboard();
      setData(res);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const clean = nickname.trim();
    if (clean.length < 2) {
      setStatusMsg('Nickname must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const res = await savePredictorNickname(clean);
      setSavedNickname(res.nickname);
      onNicknameSaved(res.nickname);
      setStatusMsg('Predictor nickname saved!');
      await load();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save nickname');
    } finally {
      setSaving(false);
    }
  };

  const openMatches = matches.filter(
    (m) => m.status === 'upcoming' && !m.votingLocked && m.player1Id && m.player2Id
  );

  return (
    <div className="space-y-6">
      {/* Header + Nickname Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#262421] border border-[#3A3733] rounded-xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#F7C631]/15 border border-[#F7C631]/40 flex items-center justify-center text-[#F7C631] shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display font-extrabold text-xl text-white">Best Predictors Leaderboard</h2>
            <p className="text-xs text-[#BABABA] mt-0.5">
              Vote on upcoming bracket matches before they go live to climb the standings.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveNickname}
          className="lg:col-span-5 bg-[#262421] border border-[#3A3733] rounded-xl p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <label className="text-xs font-display font-bold text-white flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[#81B64C]" />
              Your Predictor Name
            </label>
            {data?.selfEntry && (
              <span className="text-[11px] font-semibold text-[#81B64C]">
                Rank #{data.selfEntry.rank} ({data.selfEntry.correctPicks}/{data.selfEntry.decidedVotes})
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={24}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Enter display nickname..."
              className="flex-1 px-3 py-2 rounded-lg bg-[#21201D] border border-[#3E3B37] text-xs text-white placeholder-[#8B8987] focus:outline-none focus:border-[#81B64C]"
            />
            <button
              type="submit"
              disabled={saving}
              className="btn-chess-green px-4 py-2 rounded-lg text-xs font-display font-bold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
          {statusMsg && <div className="text-[11px] text-[#81B64C]">{statusMsg}</div>}
        </form>
      </div>

      {/* Leaderboard Table */}
      <div className="bg-[#262421] border border-[#3A3733] rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#21201D] border-b border-[#3A3733] text-[11px] font-display font-bold uppercase tracking-wider text-[#8B8987]">
                <th className="py-3 px-4 w-16">Rank</th>
                <th className="py-3 px-4">Predictor</th>
                <th className="py-3 px-4 text-center">Correct Picks</th>
                <th className="py-3 px-4 text-center">Decided</th>
                <th className="py-3 px-4 text-center">Total Votes</th>
                <th className="py-3 px-4 text-right">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#302E2B] text-sm">
              {!data || data.leaderboard.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[#8B8987]">
                    No predictors registered yet. Set a nickname above and cast your first vote!
                  </td>
                </tr>
              ) : (
                data.leaderboard.map((row) => (
                  <tr
                    key={`${row.rank}-${row.nickname}`}
                    className={row.isSelf ? 'bg-[#81B64C]/12' : 'hover:bg-[#2E2C28]'}
                  >
                    <td className="py-3 px-4 font-display font-extrabold text-white">
                      <span className="inline-flex items-center gap-1">
                        {row.rank <= 3 && (
                          <Medal
                            className={`w-4 h-4 ${
                              row.rank === 1
                                ? 'text-[#F7C631]'
                                : row.rank === 2
                                  ? 'text-[#D0D0D0]'
                                  : 'text-[#CD7F32]'
                            }`}
                          />
                        )}
                        #{row.rank}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-white">
                      {row.nickname}
                      {row.isSelf && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-[#81B64C]/25 text-[#81B64C] text-[10px] font-bold">
                          YOU
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center font-display font-bold text-[#81B64C]">
                      {row.correctPicks}
                    </td>
                    <td className="py-3 px-4 text-center text-[#BABABA]">{row.decidedVotes}</td>
                    <td className="py-3 px-4 text-center text-[#8B8987]">{row.totalVotes}</td>
                    <td className="py-3 px-4 text-right font-display font-bold text-white">
                      {row.decidedVotes > 0 ? `${row.accuracy.toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Open Matches Quick Vote */}
      {openMatches.length > 0 && (
        <div className="bg-[#262421] border border-[#3A3733] rounded-xl p-5 space-y-3">
          <h3 className="font-display font-bold text-sm text-white">Open Matches Available for Voting</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {openMatches.map((m) => {
              const p1 = teacherMap.get(m.player1Id ?? '');
              const p2 = teacherMap.get(m.player2Id ?? '');
              const picked = userVotes[m.id];
              return (
                <button
                  key={m.id}
                  onClick={() => onOpenMatch(m)}
                  className="text-left rounded-lg bg-[#21201D] border border-[#3A3733] hover:border-[#81B64C] p-3 space-y-1.5 cursor-pointer transition"
                >
                  <div className="flex items-center justify-between text-[11px] font-display font-bold">
                    <span className="text-[#81B64C]">{m.id}</span>
                    <span className="text-[#8B8987]">{picked ? 'Voted' : 'Open'}</span>
                  </div>
                  <div className="text-xs font-semibold text-white truncate">
                    {p1?.name} vs {p2?.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
