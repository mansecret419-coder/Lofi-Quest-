import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Backpack,
  CheckCircle2,
  Clock,
  Gift,
  Heart,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  FROSTPEAK_NPC_REGISTRY,
  FROSTPEAK_RESCUE_AREAS,
} from '../../data/rescueNpcRegistry';
import { PlayerProfile } from '../../types/game';
import {
  RESCUE_ATTEMPTS_PER_ENTRY,
  RESCUE_ENTRY_COST_COINS,
  RescueEventStatus,
  RescueExpeditionState,
  RescueNpcAssetMap,
  RescueRewardConfig,
} from '../../types/rescue';
import { soundFx } from '../../utils/audio';
import { GoldCoinIcon } from '../common/LofiArtwork';
import { RescueNpcPortrait } from '../common/RescueNpcPortrait';
import { TopHudBar } from '../common/TopHudBar';

const RESCUE_NIGHT_BG = '/src/assets/images/rescue_night_backdrop_1796431188976.jpg';

interface FrostpeakRescueEntryScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  event: RescueEventStatus | null;
  rescueState: RescueExpeditionState | null;
  rewardConfig: RescueRewardConfig | null;
  npcAssets: Partial<RescueNpcAssetMap>;
  onRename: (name: string) => void;
  onRefreshStatus: () => Promise<void>;
  onPurchaseEntry: () => Promise<{ ok: boolean; message: string }>;
  onRequireAuthForRescue?: () => void;
  onOpenBriefing: () => void;
  onStartExpedition: () => void;
  onOpenFieldKit: () => void;
  onPlayStoryMode: () => void;
  onOpenDailyRewards: () => void;
  onOpenMarketplace: () => void;
  onOpenSettings: () => void;
  onOpenAccountUpgrade: () => void;
  onBack: () => void;
}

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSec / 86_400);
  const hours = Math.floor((totalSec % 86_400) / 3_600);
  const mins = Math.floor((totalSec % 3_600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
}

const EventWindowCountdown = React.memo(function EventWindowCountdown({
  event,
  serverSkewMs,
  onExpired,
}: {
  event: RescueEventStatus | null;
  serverSkewMs: number;
  onExpired: () => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!event?.active) return;
    const id = window.setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      if (event.endTimestamp - (nextNow + serverSkewMs) <= 0) {
        onExpired();
        window.clearInterval(id);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [event?.active, event?.endTimestamp, serverSkewMs, onExpired]);

  if (!event) return <>Syncing...</>;
  const remainingMs = Math.max(0, event.endTimestamp - (nowMs + serverSkewMs));
  if (!event.active || remainingMs <= 0) return <>0d 00h 00m 00s</>;
  return <>{formatCountdown(remainingMs)}</>;
});

export function FrostpeakRescueEntryScreen({
  profile,
  liveSuiBalance,
  event,
  rescueState,
  rewardConfig,
  npcAssets,
  onRename,
  onRefreshStatus,
  onPurchaseEntry,
  onRequireAuthForRescue,
  onOpenBriefing,
  onStartExpedition,
  onOpenFieldKit,
  onPlayStoryMode,
  onOpenDailyRewards,
  onOpenMarketplace,
  onOpenSettings,
  onOpenAccountUpgrade,
  onBack,
}: FrostpeakRescueEntryScreenProps) {
  const [purchasing, setPurchasing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [windowExpired, setWindowExpired] = useState(false);

  // Compute server-clock skew offset so local clock tampering cannot extend the 5-day event
  const serverSkewMs = useMemo(() => {
    if (!event) return 0;
    return event.serverNow - Date.now();
  }, [event]);

  useEffect(() => {
    if (!event) {
      setWindowExpired(false);
      return;
    }
    const initialRemaining = event.endTimestamp - (Date.now() + serverSkewMs);
    setWindowExpired(!event.active || initialRemaining <= 0);
  }, [event, serverSkewMs]);

  const handleWindowExpired = React.useCallback(() => {
    setWindowExpired(true);
  }, []);

  const isGuest = profile.authProvider === 'guest';
  const eventActive = Boolean(event?.active && !windowExpired);
  const attempts = rescueState?.rescueAttempts ?? 0;
  const canPurchaseEntry =
    !isGuest && eventActive && attempts === 0 && profile.coins >= RESCUE_ENTRY_COST_COINS;
  const coinShortfall = Math.max(0, RESCUE_ENTRY_COST_COINS - profile.coins);
  const completedSet = new Set(rescueState?.completedAreas || []);
  const unlockedSet = new Set(rescueState?.unlockedAreas || ['blocked_mountain_pass']);

  const handleBuyEntry = async () => {
    if (isGuest) {
      soundFx.click();
      if (onRequireAuthForRescue) {
        onRequireAuthForRescue();
      } else {
        onOpenAccountUpgrade();
      }
      return;
    }
    if (purchasing || !eventActive || attempts !== 0) return;
    soundFx.click();
    setPurchasing(true);
    setNotice(null);
    try {
      const res = await onPurchaseEntry();
      setNotice({ kind: res.ok ? 'info' : 'error', text: res.message });
    } finally {
      setPurchasing(false);
    }
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    soundFx.click();
    setRefreshing(true);
    try {
      await onRefreshStatus();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between">
      <img
        src={RESCUE_NIGHT_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07152b]/75 via-[#07152b]/65 to-[#061124]/92" />

      <TopHudBar
        profile={profile}
        liveSuiBalance={liveSuiBalance}
        onRename={onRename}
        onOpenSettings={onOpenSettings}
        onOpenMarketplace={onOpenMarketplace}
        onOpenRewards={onOpenDailyRewards}
        onOpenAccountUpgrade={onOpenAccountUpgrade}
      />

      {/* Main Content Grid */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 md:px-7 py-2.5">
        <div className="max-w-5xl mx-auto flex flex-col gap-3">
          {/* Header & Primary Action Split */}
          <section className="navy-panel rounded-2xl p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Overview (7 cols) */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-cyan-200/85">
                  <span>Limited 5-Day Event</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>5 Connected Areas</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>{eventActive ? 'Event Open' : 'Event Closed'}</span>
                </div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-white text-stroke-dark mt-1">
                  RESCUE MODE &mdash; Frostpeak Island
                </h1>
                <p className="text-xs sm:text-sm text-sky-100/85 leading-relaxed mt-1.5 max-w-2xl">
                  An unnatural crystalline frost and landslide have trapped Frostpeak villagers across five connected zones. Spend 200 Gameplay Coins for 3 Rescue Attempts and guide every survivor to safe shelter.
                </p>
              </div>

              {/* Event Countdown + Attempts + Coin Ledger Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div className="rounded-xl bg-[#071326] border border-sky-400/35 px-3 py-2.5">
                  <div className="text-[11px] font-bold text-sky-200/75 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                    <span>Event Window</span>
                  </div>
                  <div className="font-mono-num font-black text-base text-white mt-0.5">
                    <EventWindowCountdown
                      event={event}
                      serverSkewMs={serverSkewMs}
                      onExpired={handleWindowExpired}
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-[#071326] border border-sky-400/35 px-3 py-2.5">
                  <div className="text-[11px] font-bold text-sky-200/75 flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>Rescue Attempts</span>
                  </div>
                  <div className="font-mono-num font-black text-base text-cyan-200 mt-0.5">
                    {attempts} / {RESCUE_ATTEMPTS_PER_ENTRY} Remaining
                  </div>
                </div>

                <div className="rounded-xl bg-[#071326] border border-sky-400/35 px-3 py-2.5">
                  <div className="text-[11px] font-bold text-sky-200/75 flex items-center gap-1.5">
                    <GoldCoinIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Server Balance</span>
                  </div>
                  <div className="font-mono-num font-black text-base text-amber-300 mt-0.5">
                    {profile.coins} Coins
                  </div>
                </div>
              </div>
            </div>

            {/* Right Entry / Briefing Control Card (5 cols) */}
            <div className="lg:col-span-5 rounded-xl bg-[#071326] border border-sky-400/40 p-4 flex flex-col justify-between gap-3">
              {!eventActive ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-rose-300 font-extrabold text-sm">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Frostpeak Event Closed</span>
                  </div>
                  <p className="text-xs text-sky-200/80 leading-relaxed">
                    The 5-day rescue window has expired. Entry purchases are locked and unused Rescue Attempts have expired without refunds or carryover.
                  </p>
                </div>
              ) : attempts > 0 ? (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2 text-emerald-300 font-extrabold text-sm">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Entry Active ({attempts} Rescue Attempts)</span>
                  </div>
                  <p className="text-xs text-sky-200/85 leading-relaxed">
                    Meet The Village Elder for your Mission Briefing before entering Blocked Mountain Pass. Re-entry purchases stay locked until attempts reach 0.
                  </p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        onStartExpedition();
                      }}
                      className="gold-cta min-h-[44px] w-full px-4 py-2.5 rounded-xl font-display font-bold text-base text-slate-950 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Play Continuous Expedition</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.click();
                          onOpenBriefing();
                        }}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-cyan-300/45 font-display font-bold text-xs text-white flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Elder Briefing</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.click();
                          onOpenFieldKit();
                        }}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-[#0b1f3f] hover:bg-sky-500/20 border border-sky-400/40 font-display font-bold text-xs text-sky-100 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Backpack className="w-3.5 h-3.5" />
                        <span>Field Kit Tools</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-amber-200">
                    <span>Entry Fee: {RESCUE_ENTRY_COST_COINS} Coins</span>
                    <span className="font-mono-num text-cyan-200">Grants {RESCUE_ATTEMPTS_PER_ENTRY} Attempts</span>
                  </div>
                  <p className="text-xs text-sky-200/80 leading-relaxed">
                    {isGuest
                      ? 'Guests can preview Rescue Mode details, but signing in is required before spending 200 Gameplay Coins for 3 Rescue Attempts.'
                      : rescueState && rescueState.entryPurchaseCount > 0
                      ? 'Your previous 3 attempts are spent. Purchase another set of 3 Rescue Attempts to continue from your saved expedition progress.'
                      : 'There is no free entry. Spend 200 Gameplay Coins from your server balance to unlock 3 Rescue Attempts.'}
                  </p>

                  {isGuest ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        if (onRequireAuthForRescue) {
                          onRequireAuthForRescue();
                        } else {
                          onOpenAccountUpgrade();
                        }
                      }}
                      className="gold-cta min-h-[44px] w-full px-4 py-2.5 rounded-xl font-display font-bold text-sm sm:text-base text-slate-950 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>Sign In to Enter Rescue Mode</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canPurchaseEntry || purchasing}
                      onClick={handleBuyEntry}
                      className="gold-cta disabled:opacity-50 min-h-[44px] w-full px-4 py-2.5 rounded-xl font-display font-bold text-sm sm:text-base text-slate-950 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <GoldCoinIcon className="w-4 h-4 shrink-0" />
                      <span>
                        {purchasing
                          ? 'Processing Entry...'
                          : `Enter Rescue Mode (${RESCUE_ENTRY_COST_COINS} Coins)`}
                      </span>
                    </button>
                  )}

                  {coinShortfall > 0 && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <div className="text-[11px] font-bold text-amber-200">
                        Need {coinShortfall} more Gameplay Coins from Story Mode or Daily Rewards:
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.click();
                            onPlayStoryMode();
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-300/45 text-xs font-extrabold text-white whitespace-nowrap"
                        >
                          Play Story Mode
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.click();
                            onOpenDailyRewards();
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/45 text-xs font-extrabold text-amber-200 whitespace-nowrap"
                        >
                          Daily Rewards
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {notice && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs font-bold border ${
                    notice.kind === 'error'
                      ? 'bg-rose-500/15 border-rose-400/50 text-rose-200'
                      : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  }`}
                >
                  {notice.text}
                </div>
              )}
            </div>
          </section>

          {/* Lower 2-Column Section: 5-Area Expedition + Rewards & NPC Registry */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Connected 5-Area Sequence (6 cols) */}
            <section className="lg:col-span-6 navy-panel rounded-2xl p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-lg text-white">
                  5-Part Continuous Expedition
                </h2>
                <span className="text-xs font-mono-num text-sky-200/80">
                  {completedSet.size} / 5 Cleared
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {FROSTPEAK_RESCUE_AREAS.map((area) => {
                  const completed = completedSet.has(area.id);
                  const unlocked = unlockedSet.has(area.id);
                  const isCurrent = rescueState?.currentArea === area.id;
                  return (
                    <div
                      key={area.id}
                      className={`rounded-xl px-3 py-2.5 border flex items-start justify-between gap-3 ${
                        completed
                          ? 'bg-emerald-950/35 border-emerald-400/45'
                          : isCurrent
                          ? 'bg-[#0c2345] border-cyan-300/60'
                          : 'bg-[#071326] border-sky-400/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold text-white">
                          {area.stepNumber}. {area.title}
                        </div>
                        <div className="text-[11px] text-sky-200/75 mt-0.5">{area.summary}</div>
                      </div>
                      <span className="text-[11px] font-bold shrink-0 text-right font-mono-num text-cyan-200">
                        {completed ? 'Cleared' : isCurrent ? 'Active' : unlocked ? 'Unlocked' : 'Locked'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Configurable Rewards + Decoupled 5-NPC Registry (6 cols) */}
            <div className="lg:col-span-6 flex flex-col gap-3">
              {/* Configurable Off-Chain Rewards Preview */}
              <section className="navy-panel rounded-2xl p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Gift className="w-4 h-4 text-amber-300 shrink-0" />
                    <h2 className="font-display font-bold text-lg text-white">
                      Off-Chain Event Rewards
                    </h2>
                  </div>
                  <span className="text-[11px] font-bold text-cyan-200/80">No SUI Payouts</span>
                </div>

                <p className="text-xs text-sky-200/80 leading-relaxed">
                  {rewardConfig?.note ||
                    'Each of the 5 areas grants a small permanent reward, plus a guaranteed identical main reward upon completing all 5 parts.'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(rewardConfig?.tiers || []).map((tier) => (
                    <div
                      key={tier.key}
                      className="rounded-xl bg-[#071326] border border-sky-400/30 px-3 py-2"
                    >
                      <div className="text-xs font-extrabold text-white">
                        {tier.scope === 'operation_complete'
                          ? '5-Part Main Reward'
                          : tier.area?.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </div>
                      <div className="text-[11px] text-amber-200/85 mt-0.5">
                        {tier.configured
                          ? `${tier.coins ?? 0} Coins · ${tier.xp ?? 0} XP`
                          : 'Configurable · Pending Founder Approval'}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* 5 Approved NPCs Asset Registry */}
              <section className="navy-panel rounded-2xl p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-cyan-300 shrink-0" />
                    <h2 className="font-display font-bold text-lg text-white">
                      Frostpeak Cast Registry
                    </h2>
                  </div>
                  <span className="text-[11px] text-sky-200/75">5 Approved NPCs</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FROSTPEAK_NPC_REGISTRY.map((npc) => {
                    const loaded = Boolean(npcAssets[npc.id]);
                    return (
                      <div
                        key={npc.id}
                        className="rounded-xl bg-[#071326] border border-sky-400/30 p-2.5 flex items-center gap-2.5"
                      >
                        <RescueNpcPortrait npcId={npc.id} assetAvailable={loaded} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">
                            {npc.displayName}
                          </div>
                          <div className="text-[11px] text-sky-200/75 truncate">
                            {npc.shelterLocation}
                          </div>
                          <div className="text-[10px] font-bold text-amber-200/85">
                            {loaded ? 'Original PNG Ready' : 'Awaiting Original PNG'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Bar */}
      <footer className="relative z-10 px-3 sm:px-5 md:px-7 pb-2.5 pt-1 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundFx.click();
            onBack();
          }}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Modes</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-sky-200/75">
            <ShieldAlert className="w-3.5 h-3.5 text-cyan-300" />
            <span>Phase 4 Backpack, Journal &amp; Combine Active</span>
          </span>
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0b1d3a]/90 border border-sky-400/45 hover:border-cyan-300 text-xs font-extrabold text-cyan-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync Status</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
