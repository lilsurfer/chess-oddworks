import { useState } from 'react';
import { Archive, Trophy, Search } from 'lucide-react';
import { MatchSummary, Teacher } from '../types';
import { formatUkDateTime } from '../lib/time';
import { TeacherAvatar } from './TeacherAvatar';

interface ArchiveViewProps {
  matches: MatchSummary[];
  teacherMap: Map<string, Teacher>;
  onOpenReview: (matchId: string) => void;
}

export function ArchiveView({ matches, teacherMap, onOpenReview }: ArchiveViewProps) {
  const [filter, setFilter] = useState<'all' | 'upper' | 'lower' | 'grand_final'>('all');
  const [query, setQuery] = useState('');

  const completed = matches.filter((m) => {
    if (m.status !== 'completed') return false;
    if (filter !== 'all' && m.bracket !== filter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      const p1 = m.player1Id ? teacherMap.get(m.player1Id)?.name.toLowerCase() ?? '' : '';
      const p2 = m.player2Id ? teacherMap.get(m.player2Id)?.name.toLowerCase() ?? '' : '';
      return m.roundName.toLowerCase().includes(q) || m.id.toLowerCase().includes(q) || p1.includes(q) || p2.includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="bg-[#262421] border border-[#3A3733] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#81B64C]/15 border border-[#81B64C]/40 flex items-center justify-center text-[#81B64C]">
            <Archive className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-extrabold text-xl text-white">Past Games Archive</h2>
            <p className="text-xs text-[#8B8987]">
              Full move-by-move Stockfish Game Reviews and downloadable PGNs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8B8987] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search teacher or round..."
              className="pl-9 pr-3 py-1.5 rounded-lg bg-[#21201D] border border-[#3E3B37] text-xs text-white placeholder-[#8B8987] focus:outline-none focus:border-[#81B64C]"
            />
          </div>

          <div className="flex bg-[#21201D] p-1 rounded-lg border border-[#3A3733] text-xs">
            {(['all', 'upper', 'lower', 'grand_final'] as const).map((b) => (
              <button
                key={b}
                onClick={() => setFilter(b)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  filter === b ? 'bg-[#81B64C] text-white' : 'text-[#BABABA] hover:text-white'
                }`}
              >
                {b === 'all' ? 'All' : b === 'upper' ? 'Upper' : b === 'lower' ? 'Lower' : 'Final'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {completed.length === 0 ? (
        <div className="bg-[#262421] border border-[#3A3733] rounded-xl p-12 text-center space-y-2">
          <div className="font-display font-bold text-base text-white">No completed matches yet</div>
          <p className="text-xs text-[#8B8987]">
            Completed matches will appear here automatically once their live broadcast finishes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {completed.map((m) => {
            const p1 = m.player1Id ? teacherMap.get(m.player1Id) : null;
            const p2 = m.player2Id ? teacherMap.get(m.player2Id) : null;
            const winner = m.winnerId ? teacherMap.get(m.winnerId) : null;

            return (
              <div
                key={m.id}
                className="bg-[#262421] border border-[#3A3733] hover:border-[#81B64C]/70 rounded-xl p-4 flex flex-col justify-between gap-4 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-display font-bold uppercase tracking-wider text-[#81B64C]">
                      {m.id}
                    </span>
                    <h3 className="font-display font-bold text-base text-white">{m.roundName}</h3>
                  </div>
                  {winner && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F7C631]/15 text-[#F7C631] text-xs font-display font-bold">
                      <Trophy className="w-3.5 h-3.5" />
                      {winner.name}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 bg-[#21201D] rounded-lg p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TeacherAvatar teacher={p1} size="sm" highlight={m.winnerId === p1?.id} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{p1?.name ?? 'TBD'}</div>
                      <div className="text-[11px] text-[#8B8987]">{p1?.elo}</div>
                    </div>
                  </div>
                  <span className="text-xs font-display font-black text-[#8B8987]">VS</span>
                  <div className="flex items-center gap-2.5 min-w-0 text-right">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{p2?.name ?? 'TBD'}</div>
                      <div className="text-[11px] text-[#8B8987]">{p2?.elo}</div>
                    </div>
                    <TeacherAvatar teacher={p2} size="sm" highlight={m.winnerId === p2?.id} />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#8B8987]">{formatUkDateTime(m.scheduledAt)}</span>
                  <button
                    onClick={() => onOpenReview(m.id)}
                    className="btn-chess-green px-4 py-1.5 rounded-lg text-xs font-display font-bold cursor-pointer"
                  >
                    Open Game Review
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
