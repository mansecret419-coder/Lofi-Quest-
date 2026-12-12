import React, { useState } from 'react';
import { ArrowLeft, Info, ShieldCheck, Sparkles, UserCheck, Wallet } from 'lucide-react';
import { useWalletConnection } from '@mysten/dapp-kit-react';
import type { WalletBindOutcome, WalletSwitchPrompt } from '../../App';
import { formatShortAddress } from '../../services/sui/dappKit';
import { beginZkLoginOAuth, getZkLoginConfigCheck } from '../../services/sui/zklogin';
import { ConfigStatusResponse } from '../../types/sui';
import { LofiCharacter, LofiWordmark, SuiDropletIcon } from '../common/LofiArtwork';
import { SuiWalletPickerModal } from '../modals/SuiWalletPickerModal';
import { soundFx } from '../../utils/audio';

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';

export interface PendingClaimSummary {
  questCount: number;
  totalCoins: number;
  totalXp: number;
}

interface LoginScreenProps {
  configStatus: ConfigStatusResponse | null;
  pendingClaimSummary?: PendingClaimSummary | null;
  onCancelClaimLogin?: () => void;
  onPlayAsGuest: () => void;
  onWalletConnected: (address: string) => Promise<WalletBindOutcome>;
  onConfirmWalletSwitch: (switchToken: string) => Promise<WalletBindOutcome>;
  onBackToLoading: () => void;
  onOpenSetupDiagnostics: () => void;
}

export function LoginScreen({
  configStatus,
  pendingClaimSummary,
  onCancelClaimLogin,
  onPlayAsGuest,
  onWalletConnected,
  onConfirmWalletSwitch,
  onBackToLoading,
  onOpenSetupDiagnostics,
}: LoginScreenProps) {
  const connection = useWalletConnection();
  const [connectOpen, setConnectOpen] = useState(false);
  const [verifyingWallet, setVerifyingWallet] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [pendingSwitch, setPendingSwitch] = useState<WalletSwitchPrompt | null>(null);
  const zkCheck = getZkLoginConfigCheck();

  const handleZkLogin = async (provider: 'google' | 'apple') => {
    soundFx.click();
    const res = await beginZkLoginOAuth(provider);
    if (!res.started) {
      setStatusNotice(res.message);
    }
  };

  const handleVerifiedWallet = async (addr: string) => {
    setVerifyingWallet(true);
    setPendingSwitch(null);
    setStatusNotice('Please sign the verification message in your Sui wallet...');
    try {
      const outcome = await onWalletConnected(addr);
      if (outcome.requiresConfirmation && outcome.switchPrompt) {
        setPendingSwitch(outcome.switchPrompt);
        setStatusNotice(null);
        return;
      }
      if (!outcome.ok) {
        setStatusNotice(outcome.message || 'Wallet verification cancelled or failed.');
      }
    } finally {
      setVerifyingWallet(false);
    }
  };

  const handleConfirmSwitch = async () => {
    if (!pendingSwitch) return;
    setVerifyingWallet(true);
    try {
      const outcome = await onConfirmWalletSwitch(pendingSwitch.switchToken);
      if (!outcome.ok) {
        setStatusNotice(outcome.message || 'Could not switch to existing wallet account.');
      }
      setPendingSwitch(null);
    } finally {
      setVerifyingWallet(false);
    }
  };

  const handleWalletClick = async () => {
    soundFx.click();
    if (connection.isConnected && connection.account?.address) {
      await handleVerifiedWallet(connection.account.address);
      return;
    }
    setConnectOpen(true);
    setStatusNotice(
      'Select an installed Sui browser wallet in the modal. If none is installed, you can install Slush / Suiet or enter immediately via Play as Guest.'
    );
  };

  return (
    <div className="relative w-full h-full overflow-hidden">
      <img
        src={STORY_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-sky-950/20 via-sky-950/25 to-[#07152b]/75" />

      {/* Top-Right Wordmark & Tagline */}
      <div className="relative z-10 flex flex-col items-end px-7 pt-5">
        <LofiWordmark size="md" />
        <span className="mt-1 font-display font-bold text-sm md:text-base text-amber-200 text-stroke-dark tracking-wide">
          Your Adventure Awaits!
        </span>
      </div>

      {/* Left Foreground Lofi with Backpack + Wooden Sui Sign */}
      <div className="hidden md:flex absolute left-6 bottom-16 z-10 items-end gap-3">
        <div className="flex flex-col items-center mb-8">
          <div className="wood-sign p-3 rounded-xl -rotate-3 flex items-center justify-center">
            <SuiDropletIcon className="w-10 h-10" />
          </div>
          <div className="w-3.5 h-16 bg-[#6d3e1e] border-x-2 border-b-2 border-[#2b180c] -mt-1" />
        </div>
        <LofiCharacter
          pose="armsFolded"
          showBackpack={true}
          className="w-56 h-72 drop-shadow-[0_14px_24px_rgba(6,18,38,0.6)]"
        />
      </div>

      {/* Main Dark Navy Auth Card */}
      <div className="relative z-20 flex items-center justify-center md:justify-end h-[calc(100%-108px)] px-4 md:pr-14 pb-6">
        <div className="navy-panel rounded-2xl w-full max-w-[390px] p-5 md:p-6 flex flex-col gap-3">
          <div className="text-center">
            <h1 className="font-display font-bold text-xl md:text-2xl tracking-wide text-white text-stroke-dark">
              {pendingClaimSummary ? 'SIGN IN TO CLAIM REWARDS' : 'WELCOME BACK, EXPLORER!'}
            </h1>
            <p className="text-xs text-sky-200/80 font-semibold mt-0.5">
              Sign in with zkLogin, connect a Sui wallet, or play offline as Guest
            </p>
          </div>

          {pendingClaimSummary && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-300/60 px-3 py-2 text-[11px] text-amber-100 leading-snug">
              <div className="font-extrabold text-amber-200">
                Pending Story Rewards: +{pendingClaimSummary.totalCoins} Coins &bull; +
                {pendingClaimSummary.totalXp} XP ({pendingClaimSummary.questCount} quest
                {pendingClaimSummary.questCount === 1 ? '' : 's'})
              </div>
              <div className="mt-0.5 text-amber-100/90">
                Connect &amp; sign with a Sui Wallet to permanently credit your pending rewards.
              </div>
            </div>
          )}

          {/* Google zkLogin */}
          <button
            type="button"
            onClick={() => handleZkLogin('google')}
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-extrabold text-sm border-2 border-[#0b1c36] shadow flex items-center justify-between transition-transform active:translate-y-0.5"
          >
            <span className="flex items-center gap-2.5">
              <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-xs font-black flex items-center justify-center">
                G
              </span>
              Continue with Google
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                zkCheck.googleReady
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {zkCheck.googleReady ? 'Client Preview' : 'Incomplete Auth'}
            </span>
          </button>

          {/* Apple zkLogin */}
          <button
            type="button"
            onClick={() => handleZkLogin('apple')}
            className="w-full py-2.5 px-4 rounded-xl bg-[#111827] hover:bg-[#1f2937] text-white font-extrabold text-sm border-2 border-sky-300/35 shadow flex items-center justify-between transition-transform active:translate-y-0.5"
          >
            <span className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-sky-300" />
              Continue with Apple
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                zkCheck.appleReady
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {zkCheck.appleReady ? 'Client Preview' : 'Incomplete Auth'}
            </span>
          </button>

          {/* Connect Sui Wallet */}
          <button
            type="button"
            disabled={verifyingWallet}
            onClick={handleWalletClick}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 disabled:opacity-65 text-slate-950 font-black text-sm border-2 border-[#0b1c36] shadow flex items-center justify-between transition-transform active:translate-y-0.5"
          >
            <span className="flex items-center gap-2.5">
              <Wallet className="w-4 h-4 stroke-[2.5]" />
              {verifyingWallet
                ? 'Verifying Wallet Signature...'
                : connection.isConnected && connection.account
                ? `Continue (${connection.account.address.slice(0, 6)}...${connection.account.address.slice(-4)})`
                : 'Connect Sui Wallet'}
            </span>
            <SuiDropletIcon className="w-4 h-5" />
          </button>

          <div className="flex items-center gap-3 my-0.5">
            <div className="flex-1 h-px bg-sky-400/30" />
            <span className="text-[11px] font-extrabold text-sky-300/80 tracking-widest">OR</span>
            <div className="flex-1 h-px bg-sky-400/30" />
          </div>

          {/* Play as Guest / Continue without claiming */}
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              if (onCancelClaimLogin) {
                onCancelClaimLogin();
              } else {
                onPlayAsGuest();
              }
            }}
            className="gold-cta w-full py-3 px-4 rounded-xl text-[#131d33] font-display font-bold text-base tracking-wide flex items-center justify-center gap-2"
          >
            <UserCheck className="w-5 h-5 stroke-[2.5]" />
            {onCancelClaimLogin ? 'Continue as Guest (Keep Pending)' : 'Play as Guest'}
          </button>

          {pendingSwitch && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-300/60 p-3 flex flex-col gap-2 text-[11px] text-amber-100">
              <div className="font-extrabold text-amber-200">
                Existing Wallet Account Detected
              </div>
              <p className="leading-snug">
                {pendingSwitch.message}
                {(pendingSwitch.guestSummary.pendingQuests ?? 0) > 0
                  ? ' Pending Guest rewards stay separate and cannot be merged into an existing wallet account.'
                  : ''}
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <div className="rounded-lg bg-[#071326] border border-sky-400/35 p-1.5">
                  <div className="font-black text-sky-200">Current Guest</div>
                  <div>Lv. {pendingSwitch.guestSummary.level} &bull; {pendingSwitch.guestSummary.coins} Coins</div>
                  {(pendingSwitch.guestSummary.pendingQuests ?? 0) > 0 && (
                    <div className="text-amber-300 font-bold">
                      +{pendingSwitch.guestSummary.pendingCoins ?? 0} Pending Coins
                    </div>
                  )}
                </div>
                <div className="rounded-lg bg-[#071326] border border-cyan-400/45 p-1.5">
                  <div className="font-black text-cyan-200">
                    {formatShortAddress(pendingSwitch.walletAddress)}
                  </div>
                  <div>Lv. {pendingSwitch.existingWalletSummary.level} &bull; {pendingSwitch.existingWalletSummary.coins} Coins</div>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={verifyingWallet}
                  onClick={() => {
                    setPendingSwitch(null);
                    setStatusNotice('Staying on current Guest account.');
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-100 font-bold"
                >
                  Stay Guest
                </button>
                <button
                  type="button"
                  disabled={verifyingWallet}
                  onClick={handleConfirmSwitch}
                  className="flex-1 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black"
                >
                  Switch Wallet
                </button>
              </div>
            </div>
          )}

          {statusNotice && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-300/50 px-3 py-2 text-[11px] font-semibold text-amber-100 leading-snug">
              {statusNotice}
            </div>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-sky-400/20 text-[11px] text-sky-200/80">
            <span className="flex items-center gap-1.5 font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
              Wallet Sig Verified &bull; zkLogin Server Auth Incomplete
            </span>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenSetupDiagnostics();
              }}
              className="flex items-center gap-1 text-cyan-300 hover:text-white font-bold underline underline-offset-2"
            >
              <Info className="w-3 h-3" />
              Setup Status
            </button>
          </div>
        </div>
      </div>

      {/* Bottom-Left Back / Close Button */}
      <button
        type="button"
        onClick={() => {
          soundFx.click();
          if (onCancelClaimLogin) {
            onCancelClaimLogin();
          } else {
            onBackToLoading();
          }
        }}
        className="absolute left-5 bottom-4 z-20 px-4 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-sm flex items-center gap-2 shadow-lg"
      >
        <ArrowLeft className="w-4 h-4" />
        {onCancelClaimLogin ? 'Close Login' : 'Back'}
      </button>

      {/* Real dApp Kit Wallet Connect Modal */}
      <SuiWalletPickerModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        onConnected={handleVerifiedWallet}
      />
    </div>
  );
}
