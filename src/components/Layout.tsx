import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Award,
  Crown,
  Megaphone,
  Radio,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatUkClockNow } from '../lib/time';
import { soundEngine } from '../lib/sound';

export type NavTab = 'bracket' | 'archive' | 'leaderboard' | 'players';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  announcement?: string;
  hasLiveMatch: boolean;
  onJumpToLive?: () => void;
  onTriggerControl: () => void;
  children: React.ReactNode;
}

export function Layout({
  activeTab,
  onSelectTab,
  announcement,
  hasLiveMatch,
  onJumpToLive,
  onTriggerControl,
  children,
}: LayoutProps) {
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [ukClock, setUkClock] = useState(() => formatUkClockNow(Date.now()));
  const clickTimestampsRef = useRef<number[]>([]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setUkClock(formatUkClockNow(Date.now()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Stealth keyboard chord: Ctrl + Shift + Alt + K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onTriggerControl();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onTriggerControl]);

  // Stealth 7-clicks within 3 seconds on top-left logo
  const handleLogoClick = () => {
    const now = Date.now();
    const recent = clickTimestampsRef.current.filter((ts) => now - ts <= 3000);
    recent.push(now);
    clickTimestampsRef.current = recent;
    if (recent.length >= 7) {
      clickTimestampsRef.current = [];
      onTriggerControl();
    } else {
      onSelectTab('bracket');
    }
  };

  const toggleMute = () => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  };

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'bracket', label: 'Bracket', icon: Trophy },
    { id: 'archive', label: 'Archive', icon: Archive },
    { id: 'leaderboard', label: 'Predictors', icon: Award },
    { id: 'players', label: 'Teachers', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-[#302E2B] text-white flex flex-col md:flex-row">
      {/* Desktop Left Navigation Rail (Chess.com style) */}
      <aside className="hidden md:flex md:w-56 md:flex-col md:fixed md:inset-y-0 bg-[#21201D] border-r border-[#34312D] z-30">
        <button
          type="button"
          onClick={handleLogoClick}
          className="px-4 py-5 flex items-center gap-2.5 border-b border-[#302E2B] text-left cursor-pointer select-none"
        >
          <div className="w-9 h-9 rounded-lg bg-[#81B64C] shadow-[0_3px_0_0_#45753C] flex items-center justify-center text-white shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-black text-sm tracking-tight text-white leading-tight">
              ODDWORKS
            </div>
            <div className="text-[10px] font-display font-bold uppercase tracking-wider text-[#81B64C]">
              Teacher Chess
            </div>
          </div>
        </button>

        <nav className="flex-1 px-3 py-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#302E2B] text-white border-l-4 border-[#81B64C]'
                    : 'text-[#BABABA] hover:text-white hover:bg-[#2A2825]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#81B64C]' : 'text-[#8B8987]'}`} />
                {item.label}
              </button>
            );
          })}

          {hasLiveMatch && onJumpToLive && (
            <button
              onClick={onJumpToLive}
              className="w-full mt-4 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#CA3431] hover:bg-[#dc3c39] text-white text-xs font-display font-extrabold uppercase tracking-wider animate-pulse cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" />
              Watch Live
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-[#302E2B] text-[11px] text-[#8B8987] space-y-1">
          <div className="font-display font-bold text-[#BABABA]">chess.oddworks.fun</div>
          <div>UK Time: {ukClock}</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-56 flex flex-col min-h-screen pb-16 md:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-[#21201D]/95 backdrop-blur border-b border-[#34312D] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile Logo */}
            <button
              type="button"
              onClick={handleLogoClick}
              className="md:hidden w-8 h-8 rounded-lg bg-[#81B64C] shadow-[0_2px_0_0_#45753C] flex items-center justify-center text-white shrink-0 cursor-pointer"
            >
              <Crown className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display font-black text-sm sm:text-base text-white truncate">
                Teacher Chess Championship
              </h1>
              <div className="text-[11px] text-[#8B8987] hidden sm:block">
                8-Player Double Elimination • 10+0 Rapid • Europe/London
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {hasLiveMatch && onJumpToLive && (
              <button
                onClick={onJumpToLive}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#CA3431] text-white text-[11px] font-display font-extrabold uppercase animate-pulse cursor-pointer"
              >
                <Radio className="w-3 h-3" />
                Live
              </button>
            )}

            <div className="hidden sm:flex items-center px-2.5 py-1.5 rounded-lg bg-[#262421] border border-[#3A3733] text-xs font-display font-bold text-[#BABABA] tabular-nums">
              {ukClock} UK
            </div>

            <button
              onClick={toggleMute}
              title={muted ? 'Unmute chess sounds' : 'Mute chess sounds'}
              className="p-2 rounded-lg bg-[#262421] border border-[#3A3733] text-[#BABABA] hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#CA3431]" /> : <Volume2 className="w-4 h-4 text-[#81B64C]" />}
            </button>
          </div>
        </header>

        {/* Optional Admin Announcement Banner */}
        {announcement && announcement.trim().length > 0 && (
          <div className="bg-[#81B64C]/20 border-b border-[#81B64C]/40 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs font-semibold text-white">
            <Megaphone className="w-4 h-4 text-[#81B64C] shrink-0" />
            <span>{announcement}</span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-[#21201D] border-t border-[#34312D] z-30 grid grid-cols-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`py-2.5 flex flex-col items-center gap-1 text-[10px] font-semibold cursor-pointer ${
                active ? 'text-[#81B64C]' : 'text-[#8B8987]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
