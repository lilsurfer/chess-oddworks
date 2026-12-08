import { useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  Download,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Settings,
  Shield,
  SkipForward,
  Trash2,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AdminStatePayload } from '../../types';
import {
  adminFetchState,
  adminLogin,
  adminLogout,
  adminMatchAction,
  adminSiteAction,
  adminUpdateTeacher,
} from '../../lib/api';
import { formatUkDateTime, isoToUkDateTimeLocal, ukDateTimeLocalToIso } from '../../lib/time';
import { SimulatorTab } from './SimulatorTab';

interface ControlOverlayProps {
  onClose: () => void;
  onDataChanged: () => Promise<void>;
}

type ControlTab = 'simulator' | 'broadcast' | 'bracket' | 'teachers' | 'site';

export function ControlOverlay({ onClose, onDataChanged }: ControlOverlayProps) {
  const [state, setState] = useState<AdminStatePayload | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ControlTab>('simulator');
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  // Schedule & Site form states
  const [schedMatchId, setSchedMatchId] = useState('UB-QF1');
  const [schedUkLocal, setSchedUkLocal] = useState('');
  const [setAsHero, setSetAsHero] = useState(true);
  const [bannerText, setBannerText] = useState('');
  const [tourneyTitle, setTourneyTitle] = useState('Teacher Chess Championship');

  // Override / Reassign states
  const [overrideMatchId, setOverrideMatchId] = useState('UB-QF1');
  const [slotP1, setSlotP1] = useState('');
  const [slotP2, setSlotP2] = useState('');

  const loadAdminState = async () => {
    try {
      const data = await adminFetchState();
      setState(data);
      setBannerText(data.settings.announcement_banner ?? '');
      setTourneyTitle(data.settings.tournament_title ?? 'Teacher Chess Championship');
      const curSched = data.matches.find((m) => m.id === schedMatchId);
      if (curSched?.scheduledAt) {
        setSchedUkLocal(isoToUkDateTimeLocal(curSched.scheduledAt));
      } else {
        setSchedUkLocal(isoToUkDateTimeLocal(data.settings.next_match_at));
      }
      const curOvr = data.matches.find((m) => m.id === overrideMatchId);
      if (curOvr) {
        setSlotP1(curOvr.player1Id ?? '');
        setSlotP2(curOvr.player2Id ?? '');
      }
    } catch {
      setState(null);
    } finally {
      setCheckingSession(false);
    }
  };

  useEffect(() => {
    void loadAdminState();
  }, []);

  const refreshAll = async () => {
    await loadAdminState();
    await onDataChanged();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingAuth) return;
    const cleaned = passcode.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!cleaned) return;
    setAuthError(null);
    setSubmittingAuth(true);
    try {
      await adminLogin(cleaned);
      setPasscode('');
      await loadAdminState();
    } catch (err) {
      if (err instanceof TypeError) {
        setAuthError('Connection blocked — disable ad blocker for this site or refresh');
      } else {
        setAuthError('Invalid verification');
      }
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    setState(null);
    onClose();
  };

  const teacherMap = useMemo(
    () => new Map((state?.teachers ?? []).map((t) => [t.id, t])),
    [state]
  );

  // If checking existing cookie
  if (checkingSession) {
    return (
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-[#262421] border border-[#3E3B37] rounded-xl px-6 py-5 text-sm text-[#BABABA]">
          Verifying session...
        </div>
      </div>
    );
  }

  // Auth Gate Modal (zero hints about password formula)
  if (!state) {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <form
          onSubmit={handleLogin}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm bg-[#262421] border border-[#3E3B37] rounded-xl shadow-2xl overflow-hidden"
        >
          <div className="bg-[#21201D] px-5 py-4 border-b border-[#3A3733] flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-display font-bold text-white">
              <Shield className="w-4 h-4 text-[#81B64C]" />
              Operator Access
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-[#8B8987] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="relative">
              <input
                type={showPasscode ? 'text' : 'password'}
                name="operator-key"
                autoComplete="off"
                spellCheck={false}
                autoFocus
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Access key"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[#21201D] border border-[#3E3B37] text-sm text-white placeholder-[#8B8987] focus:outline-none focus:border-[#81B64C]"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((v) => !v)}
                aria-label={showPasscode ? 'Hide access key' : 'Show access key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8B8987] hover:text-white cursor-pointer"
              >
                {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {authError && <div className="text-xs text-[#FF9B99]">{authError}</div>}
            <button
              type="submit"
              disabled={submittingAuth}
              className="btn-chess-green w-full py-2.5 rounded-lg font-display font-bold text-xs cursor-pointer"
            >
              {submittingAuth ? 'Verifying...' : 'Unlock'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  const runAction = async (label: string, fn: () => Promise<unknown>) => {
    setBusyMsg(label);
    try {
      await fn();
      await refreshAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleExport = async () => {
    const data = await adminSiteAction({ action: 'export_state' });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chess-oddworks-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const backup = JSON.parse(text);
      await runAction('Importing backup...', () =>
        adminSiteAction({ action: 'import_state', backup })
      );
    } catch {
      alert('Invalid JSON backup file');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5">
      <div className="w-full max-w-6xl max-h-[94vh] bg-[#262421] border border-[#3E3B37] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#21201D] px-5 py-3.5 border-b border-[#3A3733] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#81B64C]" />
            <div>
              <div className="font-display font-extrabold text-sm text-white">
                Tournament God Mode
              </div>
              <div className="text-[11px] text-[#8B8987]">
                {busyMsg ?? 'Authenticated Session (12h HttpOnly)'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleLogout}
              className="btn-chess-dark px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Lock Session
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#8B8987] hover:text-white hover:bg-[#302E2B] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-[#21201D] px-5 pb-2 flex flex-wrap gap-1.5 border-b border-[#3A3733]">
          {(
            [
              { id: 'simulator', label: 'Match Simulator', icon: Cpu },
              { id: 'broadcast', label: 'Live & Countdown', icon: Radio },
              { id: 'bracket', label: 'Bracket & Overrides', icon: RotateCcw },
              { id: 'teachers', label: 'Teachers & ELOs', icon: Users },
              { id: 'site', label: 'Votes & Site', icon: Settings },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-2 rounded-lg text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-[#81B64C] text-white'
                    : 'text-[#BABABA] hover:text-white hover:bg-[#2E2C28]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {activeTab === 'simulator' && (
            <SimulatorTab
              matches={state.matches}
              teachers={state.teachers}
              defaultIntervalMs={Number(state.settings.default_move_interval_ms) || 4500}
              onRefresh={refreshAll}
            />
          )}

          {activeTab === 'broadcast' && (
            <div className="space-y-5">
              {/* Hero Countdown Scheduler */}
              <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-4 space-y-3">
                <h3 className="font-display font-bold text-sm text-white">
                  Schedule Next Match & Hero Countdown (UK Time — Europe/London)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-4 space-y-1">
                    <label className="text-xs text-[#BABABA]">Match</label>
                    <select
                      value={schedMatchId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSchedMatchId(id);
                        const m = state.matches.find((x) => x.id === id);
                        if (m?.scheduledAt) setSchedUkLocal(isoToUkDateTimeLocal(m.scheduledAt));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white"
                    >
                      {state.matches.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id} — {m.roundName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-4 space-y-1">
                    <label className="text-xs text-[#BABABA]">UK Date & Time</label>
                    <input
                      type="datetime-local"
                      value={schedUkLocal}
                      onChange={(e) => setSchedUkLocal(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-2 pb-2">
                    <input
                      id="hero-chk"
                      type="checkbox"
                      checked={setAsHero}
                      onChange={(e) => setSetAsHero(e.target.checked)}
                    />
                    <label htmlFor="hero-chk" className="text-xs text-[#BABABA]">
                      Hero target
                    </label>
                  </div>
                  <div className="md:col-span-2">
                    <button
                      onClick={() =>
                        runAction('Saving schedule...', () =>
                          adminMatchAction({
                            action: 'schedule',
                            matchId: schedMatchId,
                            scheduledAt: ukDateTimeLocalToIso(schedUkLocal),
                            setAsNextHero: setAsHero,
                          })
                        )
                      }
                      className="btn-chess-green w-full py-2 rounded-lg text-xs font-display font-bold cursor-pointer"
                    >
                      Update Clock
                    </button>
                  </div>
                </div>
              </div>

              {/* Match Broadcast Controls */}
              <div className="space-y-2.5">
                <h3 className="font-display font-bold text-sm text-white">Match Planner & Broadcast Queue</h3>
                {state.matches
                  .filter((m) => m.player1Id && m.player2Id && m.status !== 'inactive')
                  .map((m) => {
                    const p1 = teacherMap.get(m.player1Id ?? '');
                    const p2 = teacherMap.get(m.player2Id ?? '');
                    const isArmed = m.status === 'upcoming' && m.hasGames && Boolean(m.scheduledAt);
                    return (
                      <div
                        key={m.id}
                        className="bg-[#21201D] border border-[#3A3733] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-display font-bold text-white">
                            <span>
                              [{m.status.toUpperCase()}] {m.id}: {p1?.name} vs {p2?.name}
                            </span>
                            {isArmed && (
                              <span className="px-2 py-0.5 rounded bg-[#81B64C]/20 border border-[#81B64C]/40 text-[10px] text-[#81B64C] uppercase">
                                Armed (Auto-Starts)
                              </span>
                            )}
                            {m.status === 'upcoming' && !m.hasGames && (
                              <span className="px-2 py-0.5 rounded bg-[#E58F2A]/20 border border-[#E58F2A]/40 text-[10px] text-[#E58F2A] uppercase">
                                Needs Game
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#8B8987]">
                            {m.hasGames
                              ? `${m.games.length} simulated game(s) ready${m.status === 'upcoming' && m.scheduledAt ? ` • Auto-starts at ${formatUkDateTime(m.scheduledAt)}` : ''}`
                              : 'No game simulated yet'}{' '}
                            • Pace: {m.moveIntervalMs}ms
                            {m.status !== 'upcoming' || !m.hasGames ? ` • ${formatUkDateTime(m.scheduledAt)}` : ''}
                            {m.liveState
                              ? ` • Airing G${m.liveState.currentGameNumber} Ply ${m.liveState.visiblePly}`
                              : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {m.status === 'upcoming' && !m.hasGames && (
                            <button
                              onClick={() => setActiveTab('simulator')}
                              className="btn-chess-green px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                            >
                              Simulate Game
                            </button>
                          )}

                          {m.status === 'upcoming' && m.hasGames && (
                            <button
                              onClick={() =>
                                runAction(`Starting ${m.id} live...`, () =>
                                  adminMatchAction({ action: 'start_live', matchId: m.id })
                                )
                              }
                              className="bg-[#CA3431] hover:bg-[#dc3c39] text-white px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Radio className="w-3 h-3" /> Go Live
                            </button>
                          )}

                          {m.status === 'live' && !m.broadcastPausedAt && (
                            <button
                              onClick={() =>
                                runAction('Pausing broadcast...', () =>
                                  adminMatchAction({ action: 'pause_live', matchId: m.id })
                                )
                              }
                              className="btn-chess-dark px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Pause className="w-3 h-3" /> Pause
                            </button>
                          )}

                          {m.status === 'live' && m.broadcastPausedAt && (
                            <button
                              onClick={() =>
                                runAction('Resuming broadcast...', () =>
                                  adminMatchAction({ action: 'resume_live', matchId: m.id })
                                )
                              }
                              className="btn-chess-green px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Play className="w-3 h-3" /> Resume
                            </button>
                          )}

                          {m.hasGames && m.status !== 'completed' && (
                            <button
                              onClick={() =>
                                runAction('Completing match...', () =>
                                  adminMatchAction({ action: 'skip_to_end', matchId: m.id })
                                )
                              }
                              className="btn-chess-dark px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <SkipForward className="w-3 h-3" /> Skip to Final
                            </button>
                          )}

                          <button
                            onClick={() => {
                              const next = window.prompt('Enter ms per move (500 - 30000):', String(m.moveIntervalMs));
                              if (!next) return;
                              const val = Number(next);
                              if (!Number.isFinite(val)) return;
                              void runAction('Updating pacing...', () =>
                                adminMatchAction({ action: 'set_pacing', matchId: m.id, moveIntervalMs: val })
                              );
                            }}
                            className="btn-chess-dark px-2.5 py-1.5 rounded text-xs font-semibold cursor-pointer"
                          >
                            Pace
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {activeTab === 'bracket' && (
            <div className="space-y-5">
              {/* Grand Final Reset Toggle */}
              <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-display font-bold text-sm text-white">
                    Grand Final Bracket Reset (GF2)
                  </div>
                  <div className="text-xs text-[#8B8987]">
                    When enabled, if the Lower Bracket Champion wins GF1, GF2 automatically activates.
                  </div>
                </div>
                <button
                  onClick={() =>
                    runAction('Updating Grand Final Reset...', () =>
                      adminSiteAction({
                        action: 'toggle_gf_reset',
                        enabled: state.settings.bracket_reset_enabled !== 'true',
                      })
                    )
                  }
                  className={
                    state.settings.bracket_reset_enabled === 'true'
                      ? 'btn-chess-green px-4 py-2 rounded-lg text-xs font-bold cursor-pointer'
                      : 'btn-chess-dark px-4 py-2 rounded-lg text-xs font-bold cursor-pointer'
                  }
                >
                  {state.settings.bracket_reset_enabled === 'true' ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              {/* Manual Slot Reassignment & Winner Override */}
              <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-4 space-y-4">
                <h3 className="font-display font-bold text-sm text-white">
                  Manual Slot Reassignment & Winner Override
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                  <div className="space-y-1">
                    <label className="text-xs text-[#BABABA]">Target Match</label>
                    <select
                      value={overrideMatchId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setOverrideMatchId(id);
                        const m = state.matches.find((x) => x.id === id);
                        setSlotP1(m?.player1Id ?? '');
                        setSlotP2(m?.player2Id ?? '');
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white"
                    >
                      {state.matches.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id} — {m.roundName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#BABABA]">Slot 1 Teacher</label>
                    <select
                      value={slotP1}
                      onChange={(e) => setSlotP1(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white"
                    >
                      <option value="">(Empty / TBD)</option>
                      {state.teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.elo})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#BABABA]">Slot 2 Teacher</label>
                    <select
                      value={slotP2}
                      onChange={(e) => setSlotP2(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white"
                    >
                      <option value="">(Empty / TBD)</option>
                      {state.teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.elo})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    onClick={() =>
                      runAction('Reassigning slots...', () =>
                        adminMatchAction({
                          action: 'reassign_slots',
                          matchId: overrideMatchId,
                          player1Id: slotP1 || null,
                          player2Id: slotP2 || null,
                        })
                      )
                    }
                    className="btn-chess-green py-2 px-4 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Save Slots
                  </button>
                </div>

                {/* Quick Rematch / Winner Override list */}
                <div className="space-y-2 pt-2 border-t border-[#302E2B]">
                  {state.matches
                    .filter((m) => m.player1Id && m.player2Id)
                    .map((m) => {
                      const p1 = teacherMap.get(m.player1Id ?? '');
                      const p2 = teacherMap.get(m.player2Id ?? '');
                      return (
                        <div
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-2 bg-[#262421] rounded-lg p-3 text-xs"
                        >
                          <div>
                            <span className="font-display font-bold text-[#81B64C] mr-2">{m.id}</span>
                            <span className="text-white font-semibold">
                              {p1?.name} vs {p2?.name}
                            </span>
                            {m.winnerId && (
                              <span className="ml-2 text-[#F7C631]">
                                (Winner: {teacherMap.get(m.winnerId)?.name})
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {p1 && (
                              <button
                                onClick={() =>
                                  runAction(`Setting ${p1.name} as winner...`, () =>
                                    adminMatchAction({
                                      action: 'override_winner',
                                      matchId: m.id,
                                      winnerId: p1.id,
                                    })
                                  )
                                }
                                className="btn-chess-dark px-2.5 py-1 rounded cursor-pointer"
                              >
                                Win: {p1.name.split(' ')[0]}
                              </button>
                            )}
                            {p2 && (
                              <button
                                onClick={() =>
                                  runAction(`Setting ${p2.name} as winner...`, () =>
                                    adminMatchAction({
                                      action: 'override_winner',
                                      matchId: m.id,
                                      winnerId: p2.id,
                                    })
                                  )
                                }
                                className="btn-chess-dark px-2.5 py-1 rounded cursor-pointer"
                              >
                                Win: {p2.name.split(' ')[0]}
                              </button>
                            )}
                            <button
                              onClick={() =>
                                runAction(`Resetting ${m.id} for rematch...`, () =>
                                  adminMatchAction({ action: 'rematch', matchId: m.id })
                                )
                              }
                              className="bg-[#E58F2A]/20 hover:bg-[#E58F2A]/35 text-[#E58F2A] px-2.5 py-1 rounded font-bold cursor-pointer"
                            >
                              Force Rematch
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'teachers' && (
            <div className="space-y-3">
              {state.teachers.map((t) => (
                <TeacherEditorRow key={t.id} teacher={t} onSave={async (u) => {
                  await runAction(`Updating ${t.name}...`, () => adminUpdateTeacher(u));
                }} />
              ))}
            </div>
          )}

          {activeTab === 'site' && (
            <div className="space-y-5">
              {/* Banner & Title */}
              <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-4 space-y-3">
                <h3 className="font-display font-bold text-sm text-white">Site Settings & Announcement</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs text-[#BABABA]">Tournament Title</label>
                    <input
                      type="text"
                      value={tourneyTitle}
                      onChange={(e) => setTourneyTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#BABABA]">Top Announcement Banner (leave blank to hide)</label>
                    <input
                      type="text"
                      value={bannerText}
                      onChange={(e) => setBannerText(e.target.value)}
                      placeholder="e.g. Finals Night Friday 18:00 UK!"
                      className="w-full px-3 py-2 rounded-lg bg-[#262421] border border-[#3E3B37] text-xs text-white"
                    />
                  </div>
                </div>
                <button
                  onClick={() =>
                    runAction('Saving site settings...', () =>
                      adminSiteAction({
                        action: 'update_settings',
                        settings: {
                          tournament_title: tourneyTitle,
                          announcement_banner: bannerText,
                        },
                      })
                    )
                  }
                  className="btn-chess-green px-4 py-2 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Save Settings
                </button>
              </div>

              {/* Match Vote Lock / Reset */}
              <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-4 space-y-2.5">
                <h3 className="font-display font-bold text-sm text-white">Match Voting Controls</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {state.matches
                    .filter((m) => m.status !== 'inactive')
                    .map((m) => (
                      <div
                        key={m.id}
                        className="bg-[#262421] rounded-lg p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-display font-bold text-white">{m.id}</span>
                          <span className="text-[#8B8987] ml-2">({m.votes.total} votes)</span>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() =>
                              runAction('Toggling vote lock...', () =>
                                adminMatchAction({
                                  action: 'toggle_vote_lock',
                                  matchId: m.id,
                                  votingLocked: !m.votingLocked,
                                })
                              )
                            }
                            className="btn-chess-dark px-2.5 py-1 rounded flex items-center gap-1 cursor-pointer"
                          >
                            {m.votingLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                            {m.votingLocked ? 'Unlock' : 'Lock'}
                          </button>
                          <button
                            onClick={() =>
                              runAction('Resetting votes...', () =>
                                adminMatchAction({ action: 'reset_votes', matchId: m.id })
                              )
                            }
                            className="bg-[#CA3431]/20 text-[#FF9B99] px-2.5 py-1 rounded cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Predictor Moderation */}
              <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-4 space-y-2.5">
                <h3 className="font-display font-bold text-sm text-white">
                  Predictor Leaderboard Moderation ({state.predictors.length})
                </h3>
                {state.predictors.length === 0 ? (
                  <p className="text-xs text-[#8B8987]">No registered predictor nicknames yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {state.predictors.map((p) => (
                      <div
                        key={p.voterHash}
                        className="bg-[#262421] rounded-lg px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-bold text-white">{p.nickname}</span>
                          <span className="text-[#8B8987] ml-2">({p.voteCount} votes)</span>
                        </div>
                        <button
                          onClick={() =>
                            runAction('Removing nickname...', () =>
                              adminSiteAction({ action: 'delete_predictor', voterHash: p.voterHash })
                            )
                          }
                          className="text-[#FF9B99] hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Backup / Factory Reset */}
              <div className="bg-[#21201D] border border-[#CA3431]/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleExport}
                    className="btn-chess-dark px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export JSON
                  </button>
                  <label className="btn-chess-dark px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Import JSON
                    <input type="file" accept="application/json" onChange={handleImport} className="hidden" />
                  </label>
                </div>

                <button
                  onClick={() => {
                    if (
                      window.confirm(
                        'Factory reset wipes all games, votes, predictors, and bracket results back to Round 1. Continue?'
                      )
                    ) {
                      void runAction('Factory resetting tournament...', () =>
                        adminSiteAction({ action: 'factory_reset' })
                      );
                    }
                  }}
                  className="bg-[#CA3431] hover:bg-[#dc3c39] text-white px-4 py-2 rounded-lg text-xs font-display font-bold cursor-pointer"
                >
                  Factory Reset Tournament
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TeacherEditorRow({
  teacher,
  onSave,
}: {
  teacher: AdminStatePayload['teachers'][number];
  onSave: (payload: { id: string; name: string; title: string; elo: number; avatarPath: string }) => Promise<void>;
}) {
  const [name, setName] = useState(teacher.name);
  const [title, setTitle] = useState(teacher.title);
  const [elo, setElo] = useState(teacher.elo);
  const [avatarPath, setAvatarPath] = useState(teacher.avatarPath);

  return (
    <div className="bg-[#21201D] border border-[#3A3733] rounded-xl p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
      <div className="md:col-span-3">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-[#262421] border border-[#3E3B37] text-xs text-white"
        />
      </div>
      <div className="md:col-span-3">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-[#262421] border border-[#3E3B37] text-xs text-white"
        />
      </div>
      <div className="md:col-span-2">
        <input
          type="number"
          min={200}
          max={3500}
          value={elo}
          onChange={(e) => setElo(Number(e.target.value) || 1200)}
          className="w-full px-2.5 py-1.5 rounded bg-[#262421] border border-[#3E3B37] text-xs text-white"
        />
      </div>
      <div className="md:col-span-3">
        <input
          type="text"
          value={avatarPath}
          onChange={(e) => setAvatarPath(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-[#262421] border border-[#3E3B37] text-xs text-[#BABABA]"
        />
      </div>
      <div className="md:col-span-1">
        <button
          onClick={() => onSave({ id: teacher.id, name, title, elo, avatarPath })}
          className="btn-chess-green w-full py-1.5 rounded text-xs font-bold cursor-pointer"
        >
          Save
        </button>
      </div>
    </div>
  );
}
