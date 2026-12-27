import React, { useEffect, useState } from 'react';
import { ArrowLeft, Info, Loader2, ShieldCheck, Sparkles, UserCheck, Wallet } from 'lucide-react';
import { useWalletConnection } from '@mysten/dapp-kit-react';
import {
  beginZkLoginOAuth,
  getZkLoginConfigCheck,
  prefetchSuiEpoch,
} from '../../services/sui/zklogin';
import { ConfigStatusResponse } from '../../types/sui';
import { useGameConfig } from '../../services/config/GameConfigContext';
import { LofiCharacter, LofiWordmark, SuiDropletIcon } from '../common/LofiArtwork';
import { SuiWalletPickerModal } from '../modals/SuiWalletPickerModal';
import { soundFx } from '../../utils/audio';

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';

interface LoginScreenProps {
  configStatus: ConfigStatusResponse | null;
  onPlayAsGuest: () => void;
  onWalletConnected: (address: string) => void;
  onZkLoginSuccess: (provider: 'google' | 'apple', address: string, displayName?: string) => void;
  onBackToLoading: () => void;
  onOpenSetupDiagnostics: () => void;
}

export function LoginScreen({
  configStatus,
  onPlayAsGuest,
  onWalletConnected,
  onZkLoginSuccess,
  onBackToLoading,
  onOpenSetupDiagnostics,
}: LoginScreenProps) {
  const { site } = useGameConfig();
  const connection = useWalletConnection();
  const [connectOpen, setConnectOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [needsSetupPrompt, setNeedsSetupPrompt] = useState(false);
  const [pendingProvider, setPendingProvider] = useState<'google' | 'apple' | null>(null);
  const zkCheck = getZkLoginConfigCheck(configStatus);

  useEffect(() => {
    prefetchSuiEpoch();
  }, []);

  const handleZkLogin = async (provider: 'google' | 'apple') => {
    if (pendingProvider) return;
    soundFx.click();
    setStatusNotice(null);
    setNeedsSetupPrompt(false);
    setPendingProvider(provider);
    try {
      const res = await beginZkLoginOAuth(provider, configStatus);
      if (res.ok && res.address) {
        onZkLoginSuccess(provider, res.address, res.name);
        return;
      }
      setStatusNotice(res.message);
      setNeedsSetupPrompt(Boolean(res.needsSetup));
    } finally {
      setPendingProvider(null);
    }
  };

  const handleWalletClick = () => {
    soundFx.click();
    if (connection.isConnected && connection.account?.address) {
      onWalletConnected(connection.account.address);
      return;
    }
    setConnectOpen(true);
    setNeedsSetupPrompt(false);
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
          {site.tagline}
        </span>
      </div>

      {/* Live Announcement / Maintenance Banners */}
      {((site.maintenanceEnabled && site.maintenanceNotice) ||
        (site.announcementEnabled && site.announcementBanner)) && (
        <div className="relative z-30 flex flex-col items-center gap-1 px-4 mt-1">
          {site.maintenanceEnabled && site.maintenanceNotice && (
            <div className="max-w-xl w-full rounded-xl bg-rose-600/90 border border-rose-200/70 px-3 py-1.5 text-center text-xs font-bold text-white shadow">
              {site.maintenanceNotice}
            </div>
          )}
          {site.announcementEnabled && site.announcementBanner && (
            <div className="max-w-xl w-full rounded-xl bg-amber-400/95 border border-[#0b1c36] px-3 py-1.5 text-center text-xs font-extrabold text-[#0b1c36] shadow">
              {site.announcementBanner}
            </div>
          )}
        </div>
      )}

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
              {site.loginWelcomeTitle}
            </h1>
            <p className="text-xs text-sky-200/80 font-semibold mt-0.5">
              {site.loginSubtitle}
            </p>
          </div>

          {/* Google zkLogin */}
          <button
            type="button"
            disabled={pendingProvider !== null}
            onClick={() => handleZkLogin('google')}
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-70 text-slate-900 font-extrabold text-sm border-2 border-[#0b1c36] shadow flex items-center justify-between transition-transform active:translate-y-0.5"
          >
            <span className="flex items-center gap-2.5">
              {pendingProvider === 'google' ? (
                <Loader2 className="w-5 h-5 animate-spin text-rose-500" />
              ) : (
                <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-xs font-black flex items-center justify-center">
                  G
                </span>
              )}
              {pendingProvider === 'google' ? 'Waiting for Google...' : 'Continue with Google'}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                zkCheck.googleReady
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {zkCheck.googleReady ? 'zkLogin Ready' : 'Setup Needed'}
            </span>
          </button>

          {/* Apple zkLogin */}
          <button
            type="button"
            disabled={pendingProvider !== null}
            onClick={() => handleZkLogin('apple')}
            className="w-full py-2.5 px-4 rounded-xl bg-[#111827] hover:bg-[#1f2937] disabled:opacity-70 text-white font-extrabold text-sm border-2 border-sky-300/35 shadow flex items-center justify-between transition-transform active:translate-y-0.5"
          >
            <span className="flex items-center gap-2.5">
              {pendingProvider === 'apple' ? (
                <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
              ) : (
                <Sparkles className="w-4 h-4 text-sky-300" />
              )}
              {pendingProvider === 'apple' ? 'Waiting for Apple...' : 'Continue with Apple'}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                zkCheck.appleReady
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {zkCheck.appleReady ? 'zkLogin Ready' : 'Setup Needed'}
            </span>
          </button>

          {/* Connect Sui Wallet */}
          <button
            type="button"
            onClick={handleWalletClick}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 text-slate-950 font-black text-sm border-2 border-[#0b1c36] shadow flex items-center justify-between transition-transform active:translate-y-0.5"
          >
            <span className="flex items-center gap-2.5">
              <Wallet className="w-4 h-4 stroke-[2.5]" />
              {connection.isConnected && connection.account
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

          {/* Play as Guest */}
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onPlayAsGuest();
            }}
            className="gold-cta w-full py-3 px-4 rounded-xl text-[#131d33] font-display font-bold text-base tracking-wide flex items-center justify-center gap-2"
          >
            <UserCheck className="w-5 h-5 stroke-[2.5]" />
            Play as Guest
          </button>

          {statusNotice && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-300/50 px-3 py-2 text-[11px] font-semibold text-amber-100 leading-snug flex flex-col gap-1.5">
              <span>{statusNotice}</span>
              {needsSetupPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onOpenSetupDiagnostics();
                  }}
                  className="self-start text-[11px] font-extrabold text-cyan-300 hover:text-white underline underline-offset-2"
                >
                  Open zkLogin Setup Guide &amp; Copy Callback URL
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-sky-400/20 text-[11px] text-sky-200/80">
            <span className="flex items-center gap-1.5 font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
              Secure &amp; Powered by Sui zkLogin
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
              {configStatus?.zkLogin.ready ? 'zkLogin Ready' : 'Setup Status'}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom-Left Back Button */}
      <button
        type="button"
        onClick={() => {
          soundFx.click();
          onBackToLoading();
        }}
        className="absolute left-5 bottom-4 z-20 px-4 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-sm flex items-center gap-2 shadow-lg"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      {/* Real dApp Kit Wallet Connect Modal */}
      <SuiWalletPickerModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        onConnected={onWalletConnected}
      />
    </div>
  );
}
