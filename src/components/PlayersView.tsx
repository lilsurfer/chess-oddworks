import { Users } from 'lucide-react';
import { MatchSummary, Teacher } from '../types';
import { TeacherAvatar } from './TeacherAvatar';

interface PlayersViewProps {
  teachers: Teacher[];
  matches: MatchSummary[];
}

export function PlayersView({ teachers, matches }: PlayersViewProps) {
  return (
    <div className="space-y-5">
      <div className="bg-[#262421] border border-[#3A3733] rounded-xl p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-[#81B64C]/15 border border-[#81B64C]/40 flex items-center justify-center text-[#81B64C]">
          <Users className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-display font-extrabold text-xl text-white">Tournament Roster</h2>
          <p className="text-xs text-[#8B8987]">
            8 Faculty Contenders • Seeded from 700 ELO Chaos Challenger to 2850 Super-GM
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {teachers.map((t) => {
          const wins = matches.filter((m) => m.status === 'completed' && m.winnerId === t.id).length;
          const losses = matches.filter((m) => m.status === 'completed' && m.loserId === t.id).length;
          const eliminated = losses >= 2;

          return (
            <div
              key={t.id}
              className={`bg-[#262421] border rounded-xl p-5 flex flex-col items-center text-center gap-3 ${
                eliminated ? 'border-[#3A3733] opacity-70' : 'border-[#3E3B37]'
              }`}
            >
              <div className="w-full flex items-center justify-between text-[11px] font-display font-bold">
                <span className="text-[#8B8987]">SEED #{t.seed}</span>
                <span className={eliminated ? 'text-[#CA3431]' : 'text-[#81B64C]'}>
                  {eliminated ? 'Eliminated' : 'Active'}
                </span>
              </div>

              <TeacherAvatar teacher={t} size="xl" showEloBadge highlight={!eliminated && wins > 0} />

              <div className="pt-1">
                <h3 className="font-display font-extrabold text-base text-white">{t.name}</h3>
                <p className="text-xs text-[#BABABA]">{t.title}</p>
              </div>

              <div className="w-full grid grid-cols-3 gap-2 pt-2 border-t border-[#302E2B] text-center">
                <div>
                  <div className="font-display font-extrabold text-sm text-white">{t.elo}</div>
                  <div className="text-[10px] text-[#8B8987] uppercase">ELO</div>
                </div>
                <div>
                  <div className="font-display font-extrabold text-sm text-[#81B64C]">{wins}</div>
                  <div className="text-[10px] text-[#8B8987] uppercase">Wins</div>
                </div>
                <div>
                  <div className="font-display font-extrabold text-sm text-[#E58F2A]">{losses}</div>
                  <div className="text-[10px] text-[#8B8987] uppercase">Losses</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
