import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Link2,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import { useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { SuiWalletPickerModal } from './SuiWalletPickerModal';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { formatShortAddress } from '../../services/sui/dappKit';
import { loadKioskListings } from '../../services/sui/kiosk';
import { beginZkLoginOAuth } from '../../services/sui/zklogin';
import { uploadSaveToWalrus } from '../../services/storage/walrus';
import { CloudSyncStatus, LeaderboardEntry, PlayerProfile, PlayerSettings } from '../../types/game';
import { ConfigStatusResponse, KioskListingItem } from '../../types/sui';
import { GoldCoinIcon, SuiDropletIcon } from '../common/LofiArtwork';
import { soundFx } from '../../utils/audio';

/* ------------------------------------------------------------------ */
/* 1. MARKETPLACE MODAL (Local Cosmetics + Sui Kiosk Truthful View)   */
/* ------------------------------------------------------------------ */
export function MarketplaceModal({
  profile,
  onUnlockLocalCosmetic,
  onOpenSetupDiagnostics,
  onClose,
}: {
  profile: PlayerProfile;
  onUnlockLocalCosmetic: (skinId: string) => { success: boolean; message: string };
  onOpenSetupDiagnostics: () => void;
  onClose: () => void;
}) {
  const [kioskConfigured, setKioskConfigured] = useState(false);
  const [missingEnv, setMissingEnv] = useState<string[]>([]);
  const [listings, setListings] = useState<KioskListingItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadKioskListings().then((res) => {
      if (!active) return;
      setKioskConfigured(res.configured);
      setMissingEnv(res.missing);
      setListings(res.listings);
      if (res.error) setNotice(res.error);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-sky-400/30">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-cyan-300" />
            <div>
              <h2 className="font-display font-bold text-2xl text-white leading-none">
                MARKETPLACE &amp; SUI KIOSK
              </h2>
              <p className="text-[11px] text-sky-200/75 font-semibold mt-0.5">
                Unlock local outfits with gameplay Coins or browse Sui Kiosk collectibles
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close marketplace"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          {/* Local Coin Shop Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">
                Explorer Coin Outfitter (Offchain Gameplay Coins)
              </h3>
              <span className="font-mono-num text-xs font-bold text-white flex items-center gap-1">
                <GoldCoinIcon className="w-4 h-4" />
                {profile.coins} Coins
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {COSMETIC_CATALOG.filter((c) => c.source === 'local' && (c.priceCoins ?? 0) > 0).map((skin) => {
                const owned = profile.unlockedCosmeticIds.includes(skin.id);
                const equipped = profile.equippedCosmeticId === skin.id;
                return (
                  <div
                    key={skin.id}
                    className="rounded-xl bg-[#071326] border border-amber-400/35 p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-sm text-white">{skin.name}</div>
                      <div className="text-[11px] text-sky-200/70">{skin.description}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        const res = onUnlockLocalCosmetic(skin.id);
                        setNotice(res.message);
                      }}
                      className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs"
                    >
                      {equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `${skin.priceCoins} COINS`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sui Kiosk Onchain Marketplace Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <SuiDropletIcon className="w-4 h-5" />
                Sui Kiosk Collectibles
              </h3>
              <button
                type="button"
                onClick={onOpenSetupDiagnostics}
                className="text-[11px] font-bold text-cyan-300 hover:text-white underline"
              >
                {kioskConfigured ? 'Onchain Active' : 'Setup Checklist'}
              </button>
            </div>

            {!kioskConfigured && (
              <div className="rounded-xl bg-amber-500/12 border border-amber-300/45 p-3 mb-2.5 text-xs text-amber-100">
                <div className="font-extrabold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                  Kiosk Onchain Trading Not Configured (Preview Catalog Shown)
                </div>
                <p className="mt-1 text-[11px] text-amber-100/85">
                  To query and purchase real Kiosk items with SUI, deploy the Move package &amp; TransferPolicy and set:{' '}
                  <span className="font-mono-num">{missingEnv.join(', ')}</span>.
                </p>
              </div>
            )}

            {loading ? (
              <div className="text-xs text-sky-200/80 py-4 text-center">Querying Sui Kiosk...</div>
            ) : listings.length === 0 ? (
              <div className="rounded-xl bg-[#071326] border border-sky-400/30 p-4 text-xs text-sky-200/80 text-center">
                No active Kiosk listings found on the configured Kiosk ID.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {listings.map((item) => (
                  <div
                    key={item.itemId}
                    className="rounded-xl bg-[#071326] border border-sky-400/35 p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-white">{item.name}</span>
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-sky-500/20 text-cyan-200">
                          {item.source === 'onchain' ? 'ONCHAIN' : 'PREVIEW'}
                        </span>
                      </div>
                      <p className="text-[11px] text-sky-200/70 mt-1">{item.description}</p>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono-num font-black text-xs text-cyan-300">
                        {item.priceSuiDisplay}
                      </span>
                      <button
                        type="button"
                        disabled={!kioskConfigured}
                        onClick={() => {
                          setNotice(
                            kioskConfigured
                              ? 'Live Kiosk purchasing requires wiring Move TransferPolicy transaction building and wallet signing in dApp Kit.'
                              : 'Purchase transactions require a connected Sui Wallet signed via dApp Kit and deployed TransferPolicy.'
                          );
                        }}
                        className="px-3 py-1 rounded-lg bg-cyan-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-black text-xs"
                      >
                        {kioskConfigured ? 'Buy with SUI' : 'Needs Move Setup'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {notice && (
            <div className="rounded-xl bg-sky-500/15 border border-cyan-300/45 px-3 py-2 text-xs font-bold text-cyan-100">
              {notice}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. LEADERBOARD MODAL (Backed by /api/leaderboard)                  */
/* ------------------------------------------------------------------ */
export function LeaderboardModal({ onClose }: { onClose: () => void }) {
  const [modeFilter, setModeFilter] = useState<'all' | 'story' | 'rescue'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchBoard = async (mode: 'all' | 'story' | 'rescue') => {
    setLoading(true);
    try {
      const qs = mode === 'all' ? '' : `?mode=${mode}`;
      const res = await fetch(`/api/leaderboard${qs}`);
      const json = (await res.json()) as { entries?: LeaderboardEntry[] };
      setEntries(Array.isArray(json.entries) ? json.entries : []);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBoard(modeFilter);
  }, [modeFilter]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display font-bold text-2xl text-white leading-none">
                EXPLORER LEADERBOARD
              </h2>
              <p className="text-[11px] text-cyan-200/80 font-semibold mt-0.5">
                Offchain Leaderboard (client-submitted)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {(['all', 'story', 'rescue'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`px-3 py-1 rounded-lg text-xs font-black uppercase ${
                  modeFilter === m
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-[#071326] text-sky-200 border border-sky-400/35'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => fetchBoard(modeFilter)}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-sky-200 flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto flex flex-col gap-2">
          {loading ? (
            <div className="text-center py-8 text-xs text-sky-200/80">Loading runs...</div>
          ) : entries.length === 0 ? (
            <div className="rounded-xl bg-[#071326] border border-sky-400/30 p-6 text-center text-xs text-sky-200/80">
              No runs recorded yet. Complete Story Mode or Rescue Mode and submit your run score to claim Rank #1!
            </div>
          ) : (
            entries.map((entry, idx) => (
              <div
                key={entry.id}
                className="rounded-xl bg-[#071326] border border-sky-400/35 px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-amber-400/20 border border-amber-300/50 text-amber-300 font-mono-num font-black text-xs flex items-center justify-center shrink-0">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-white truncate">{entry.playerName}</div>
                    <div className="text-[10px] text-sky-200/75 uppercase">
                      {entry.mode} &bull; {entry.durationSec}s &bull; {entry.verification}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num font-black text-base text-cyan-300 shrink-0">
                  {entry.score} pts
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. SETTINGS MODAL (Audio, Controls, Account Upgrade, Walrus)       */
/* ------------------------------------------------------------------ */
export function SettingsModal({
  profile,
  syncStatus = 'local',
  isAdmin = false,
  onUpdateSettings,
  onOpenAccountLink,
  onOpenSetupDiagnostics,
  onOpenAdmin,
  onForceCloudSync,
  onDisconnectAccount,
  onClose,
}: {
  profile: PlayerProfile;
  syncStatus?: CloudSyncStatus;
  isAdmin?: boolean;
  onUpdateSettings: (next: PlayerSettings) => void;
  onOpenAccountLink: () => void;
  onOpenSetupDiagnostics: () => void;
  onOpenAdmin?: () => void;
  onForceCloudSync?: () => void;
  onDisconnectAccount: () => void;
  onClose: () => void;
}) {
  const [walrusMsg, setWalrusMsg] = useState<string | null>(null);
  const s = profile.settings;
  const activeAddr = profile.walletAddress || profile.zkLoginAddress;
  const hasCloudAccount = Boolean(profile.uid && profile.playerId);
  const syncLabel =
    syncStatus === 'synced'
      ? 'Cloud Synced'
      : syncStatus === 'syncing'
        ? 'Syncing...'
        : syncStatus === 'offline'
          ? 'Offline (Queued)'
          : syncStatus === 'suspended'
            ? 'Suspended'
            : syncStatus === 'error'
              ? 'Sync Retry Needed'
              : 'Local Save Only';

  const handleWalrusBackup = async () => {
    soundFx.click();
    const res = await uploadSaveToWalrus({
      name: profile.name,
      level: profile.level,
      xp: profile.xp,
      coins: profile.coins,
      completedLevelIds: profile.completedLevelIds,
    });
    setWalrusMsg(res.message);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-cyan-300" />
            <h2 className="font-display font-bold text-2xl text-white">SETTINGS</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Audio Toggle + SFX Slider */}
        <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-white">Sound Effects</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...s, soundEnabled: !s.soundEnabled })}
              className={`px-3 py-1 rounded-lg text-xs font-black ${
                s.soundEnabled ? 'bg-emerald-400 text-slate-950' : 'bg-slate-700 text-slate-200'
              }`}
            >
              {s.soundEnabled ? 'ON' : 'MUTED'}
            </button>
          </div>
          <label className="flex items-center justify-between gap-3 text-xs font-bold text-sky-200/80">
            <span>SFX Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.sfxVolume}
              onChange={(e) => onUpdateSettings({ ...s, sfxVolume: Number(e.target.value) })}
              className="w-36 accent-cyan-400"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-xs font-bold text-sky-200/80">
            <span>Music Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.musicVolume}
              onChange={(e) => onUpdateSettings({ ...s, musicVolume: Number(e.target.value) })}
              className="w-36 accent-cyan-400"
            />
          </label>
        </div>

        {/* Gameplay Controls & Accessibility */}
        <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-white">On-Screen Touch Pad</span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...s,
                  showTouchControls: s.showTouchControls === 'keyboard_only' ? 'auto' : 'keyboard_only',
                })
              }
              className="px-3 py-1 rounded-lg bg-sky-500/25 border border-sky-300/45 text-xs font-extrabold text-cyan-200"
            >
              {s.showTouchControls === 'keyboard_only' ? 'Hidden (KB Only)' : 'Visible'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-white">Reduced Motion</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...s, reducedMotion: !s.reducedMotion })}
              className={`px-3 py-1 rounded-lg text-xs font-black ${
                s.reducedMotion ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 text-sky-200'
              }`}
            >
              {s.reducedMotion ? 'ENABLED' : 'STANDARD'}
            </button>
          </div>
        </div>

        {/* Account, Cloud Save & Optional Walrus */}
        <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-extrabold text-white">Player Account</span>
            <span className="font-mono-num text-cyan-300 font-bold truncate">
              {hasCloudAccount ? profile.playerId : profile.guestId || 'Guest'}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] gap-2">
            <span className="text-sky-200/75 font-semibold">Save Status</span>
            <span
              className={`font-bold ${
                syncStatus === 'synced'
                  ? 'text-emerald-300'
                  : syncStatus === 'suspended' || syncStatus === 'error'
                    ? 'text-rose-300'
                    : syncStatus === 'offline'
                      ? 'text-amber-300'
                      : 'text-sky-200'
              }`}
            >
              {syncLabel}
            </span>
          </div>

          {activeAddr && (
            <div className="flex items-center justify-between text-[11px] gap-2">
              <span className="text-sky-200/75 font-semibold">Sui Wallet</span>
              <span className="font-mono-num text-cyan-200 font-bold">
                {formatShortAddress(activeAddr)}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={onOpenAccountLink}
              className="py-1.5 px-2.5 rounded-lg bg-cyan-400/20 hover:bg-cyan-400/35 border border-cyan-300/50 text-xs font-extrabold text-cyan-100 flex items-center justify-center gap-1"
            >
              <Link2 className="w-3.5 h-3.5" />
              {hasCloudAccount ? 'Manage Wallet' : 'Upgrade Guest'}
            </button>

            {hasCloudAccount && onForceCloudSync ? (
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onForceCloudSync();
                }}
                className="py-1.5 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-xs font-extrabold text-emerald-100 flex items-center justify-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sync Now
              </button>
            ) : (
              <button
                type="button"
                onClick={handleWalrusBackup}
                className="py-1.5 px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-extrabold text-sky-100 flex items-center justify-center gap-1"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                Walrus Backup
              </button>
            )}
          </div>

          {walrusMsg && <p className="text-[11px] text-amber-200 leading-snug">{walrusMsg}</p>}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onOpenSetupDiagnostics}
                className="text-[11px] font-bold text-cyan-300 underline"
              >
                Sui Status
              </button>
              {isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onOpenAdmin();
                  }}
                  className="text-[11px] font-bold text-amber-300 underline flex items-center gap-1"
                >
                  <ShieldCheck className="w-3 h-3" />
                  Admin Console
                </button>
              )}
            </div>
            {(hasCloudAccount || activeAddr) && (
              <button
                type="button"
                onClick={onDisconnectAccount}
                className="text-[11px] font-bold text-rose-300 hover:text-rose-200"
              >
                {hasCloudAccount ? 'Sign Out' : 'Disconnect Wallet'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. NON-DESTRUCTIVE ACCOUNT LINK / UPGRADE MODAL                    */
/* ------------------------------------------------------------------ */
export function AccountLinkModal({
  profile,
  configStatus,
  onSignInGoogle,
  onUpgradeToWallet,
  onUpgradeToZkLogin,
  onOpenSetupDiagnostics,
  onClose,
}: {
  profile: PlayerProfile;
  configStatus?: ConfigStatusResponse | null;
  onSignInGoogle?: () => Promise<{ ok: boolean; error?: string }>;
  onUpgradeToWallet: (address: string) => void;
  onUpgradeToZkLogin?: (address: string, displayName?: string) => void;
  onOpenSetupDiagnostics?: () => void;
  onClose: () => void;
}) {
  const connection = useWalletConnection();
  const dAppKit = useDAppKit();
  const [connectOpen, setConnectOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [pendingAction, setPendingAction] = useState<'google' | 'zklogin' | null>(null);

  const hasCloudAccount = Boolean(profile.uid && profile.playerId);

  const handleLinkGoogle = async () => {
    if (!onSignInGoogle || pendingAction) return;
    soundFx.click();
    setMessage(null);
    setNeedsSetup(false);
    setPendingAction('google');
    try {
      const res = await onSignInGoogle();
      if (res.ok) {
        onClose();
        return;
      }
      if (res.error) setMessage(res.error);
    } finally {
      setPendingAction(null);
    }
  };

  const handleLinkWallet = () => {
    soundFx.click();
    if (connection.isConnected && connection.account?.address) {
      onUpgradeToWallet(connection.account.address);
      onClose();
      return;
    }
    setConnectOpen(true);
  };

  const handleLinkZkLogin = async () => {
    if (pendingAction) return;
    soundFx.click();
    setMessage(null);
    setNeedsSetup(false);
    setPendingAction('zklogin');
    try {
      const res = await beginZkLoginOAuth(configStatus);
      if (res.ok && res.address) {
        onUpgradeToZkLogin?.(res.address, res.name);
        onClose();
        return;
      }
      setMessage(res.message);
      setNeedsSetup(Boolean(res.needsSetup));
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-2xl text-white">
            {hasCloudAccount ? 'LINK SUI WALLET' : 'UPGRADE ACCOUNT'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-sky-200/85 leading-relaxed">
          Upgrading preserves all your XP (Lv. {profile.level}),{' '}
          <span className="font-mono-num font-bold text-amber-300">{profile.coins} Coins</span>, relics, and unlocked stages.
          Google sign-in and Sui wallet connections work independently.
        </p>

        {!hasCloudAccount && onSignInGoogle && (
          <button
            type="button"
            disabled={pendingAction !== null}
            onClick={() => void handleLinkGoogle()}
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-70 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 border-2 border-[#0b1c36]"
          >
            <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">
              G
            </span>
            {pendingAction === 'google' ? 'Signing in...' : 'Continue with Google (Cloud Save)'}
          </button>
        )}

        <button
          type="button"
          disabled={pendingAction !== null}
          onClick={() => void handleLinkZkLogin()}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 disabled:opacity-70 text-slate-950 font-black text-sm flex items-center justify-center gap-2"
        >
          <SuiDropletIcon className="w-4 h-4" />
          {pendingAction === 'zklogin'
            ? 'Waiting for Google zkLogin...'
            : profile.zkLoginAddress
              ? `Re-verify zkLogin (${formatShortAddress(profile.zkLoginAddress)})`
              : 'Connect / Create Sui Wallet (Google zkLogin)'}
        </button>

        <button
          type="button"
          onClick={handleLinkWallet}
          className="w-full py-2 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-400/40 text-sky-100 font-extrabold text-xs flex items-center justify-center gap-2"
        >
          <Wallet className="w-4 h-4 text-cyan-300" />
          {connection.isConnected && connection.account
            ? `Bind Browser Wallet (${formatShortAddress(connection.account.address)})`
            : 'Or Connect Installed Sui Wallet'}
        </button>

        {connection.isConnected && (
          <button
            type="button"
            onClick={async () => {
              await dAppKit.disconnectWallet();
              setMessage('Wallet disconnected.');
            }}
            className="text-xs text-rose-300 font-bold underline self-end"
          >
            Disconnect Wallet Extension
          </button>
        )}

        {message && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-300/45 p-2.5 text-[11px] text-amber-100 flex flex-col gap-1.5">
            <span>{message}</span>
            {needsSetup && onOpenSetupDiagnostics && (
              <button
                type="button"
                onClick={onOpenSetupDiagnostics}
                className="self-start text-[11px] font-extrabold text-cyan-300 hover:text-white underline"
              >
                Open zkLogin Setup Guide
              </button>
            )}
          </div>
        )}

        <SuiWalletPickerModal
          open={connectOpen}
          onClose={() => setConnectOpen(false)}
          onConnected={(addr) => {
            onUpgradeToWallet(addr);
            onClose();
          }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. SUI SETUP & INTEGRATION STATUS DIAGNOSTICS MODAL                */
/* ------------------------------------------------------------------ */
export function SuiDiagnosticsModal({
  configStatus,
  onClose,
}: {
  configStatus: ConfigStatusResponse | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const callbackUrl =
    configStatus?.zkLogin.redirectUri ||
    (typeof window !== 'undefined' ? `${window.location.origin}/auth/zklogin/callback` : '');

  const handleCopyCallback = async () => {
    if (!callbackUrl) return;
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const rows = configStatus
    ? [
        {
          label: 'Sui Network & dApp Kit RPC',
          ready: true,
          detail: `Connected target: ${configStatus.network.toUpperCase()} via SuiGrpcClient`,
        },
        {
          label: 'zkLogin (Google OAuth)',
          ready: configStatus.zkLogin.ready,
          detail: configStatus.zkLogin.ready
            ? 'Google OAuth Client + Prover/Salt configured'
            : `Missing: ${configStatus.zkLogin.missing.join(', ')}`,
        },
        {
          label: 'Sui Kiosk & TransferPolicy',
          ready: configStatus.kiosk.ready,
          detail: configStatus.kiosk.ready
            ? 'Move Package, Kiosk ID & TransferPolicy active'
            : `Missing: ${configStatus.kiosk.missing.join(', ')}`,
        },
        {
          label: 'Sponsored Gas Endpoint (/api/sponsor)',
          ready: configStatus.sponsor.configured,
          detail: configStatus.sponsor.configured
            ? `Cap: ${configStatus.sponsor.maxGasBudget} MIST`
            : `Missing: ${configStatus.sponsor.missing.join(', ')}`,
        },
        {
          label: 'Walrus Blob Storage (Optional)',
          ready: configStatus.walrus.configured,
          detail: configStatus.walrus.configured
            ? 'Publisher & Aggregator URLs configured'
            : `Optional — missing: ${configStatus.walrus.missing.join(', ')}`,
        },
      ]
    : [];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-cyan-300" />
            <h2 className="font-display font-bold text-2xl text-white">SUI CONFIGURATION STATUS</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup diagnostics"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-sky-200/80">
          LOFI QUEST runs real-time platforming and Guest progression locally, while strictly gating onchain Sui features behind real credentials and Move contract IDs.
        </p>

        {callbackUrl && (
          <div className="rounded-xl bg-[#071326] border border-cyan-400/35 p-3 flex flex-col gap-1.5">
            <div className="text-[11px] font-extrabold text-cyan-200">
              zkLogin Authorized Redirect / Callback URL
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-[11px] font-mono-num text-sky-100 bg-slate-950/80 border border-sky-400/25 rounded-lg px-2.5 py-1.5 truncate">
                {callbackUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyCallback()}
                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-[11px]"
              >
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {rows.map((row) => (
            <div
              key={row.label}
              className="rounded-xl bg-[#071326] border border-sky-400/35 p-3 flex items-start gap-2.5"
            >
              {row.ready ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-xs font-extrabold text-white">{row.label}</div>
                <div className="text-[11px] font-mono-num text-sky-200/75 mt-0.5">{row.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
