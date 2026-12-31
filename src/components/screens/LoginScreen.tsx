import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, ShieldCheck, UserCheck } from 'lucide-react';
import { useGameConfig } from '../../services/config/GameConfigContext';
import { LofiCharacter, LofiWordmark, SuiDropletIcon } from '../common/LofiArtwork';
import { soundFx } from '../../utils/audio';

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';
const DEFAULT_LOGIN_SUBTITLE = 'Sign in with Google to save progress, or play right away as Guest';

interface LoginScreenProps {
  onGoogleSignIn: () => Promise<{ ok: boolean; canRetryRedirect?: boolean; error?: string }>;
  onGoogleRedirectSignIn?: () => Promise<{ ok: boolean; error?: string }>;
  redirectAuthError?: string | null;
  onPlayAsGuest: () => void;
  onBackToLoading: () => void;
}

export function LoginScreen({
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  redirectAuthError,
  onPlayAsGuest,
  onBackToLoading,
}: LoginScreenProps) {
  const { site } = useGameConfig();
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [canRetryRedirect, setCanRetryRedirect] = useState(false);
  const [pendingGoogle, setPendingGoogle] = useState(false);

  // Temporarily avoid showing legacy zkLogin / Sui wallet subtitle copy pulled from remote config
  const rawSubtitle = (site.loginSubtitle || '').trim();
  const displaySubtitle =
    !rawSubtitle || /zklogin|sui\s*wallet/i.test(rawSubtitle)
      ? DEFAULT_LOGIN_SUBTITLE
      : rawSubtitle;

  useEffect(() => {
    if (redirectAuthError) {
      setStatusNotice(redirectAuthError);
    }
  }, [redirectAuthError]);

  const handleGoogleAuth = async () => {
    if (pendingGoogle) return;
    soundFx.click();
    setStatusNotice(null);
    setCanRetryRedirect(false);
    setPendingGoogle(true);
    try {
      const res = await onGoogleSignIn();
      if (!res.ok && res.error) {
        setStatusNotice(res.error);
        setCanRetryRedirect(Boolean(res.canRetryRedirect));
      }
    } finally {
      setPendingGoogle(false);
    }
  };

  const handleGoogleRedirect = async () => {
    if (!onGoogleRedirectSignIn || pendingGoogle) return;
    soundFx.click();
    setStatusNotice(null);
    setCanRetryRedirect(false);
    setPendingGoogle(true);
    try {
      const res = await onGoogleRedirectSignIn();
      if (!res.ok && res.error) {
        setStatusNotice(res.error);
      }
    } finally {
      setPendingGoogle(false);
    }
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

      {/* Left Foreground Lofi with Backpack + Wooden Sign */}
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

      {/* Main Dark Navy Auth Card — Google Sign-In & Guest Mode */}
      <div className="relative z-20 flex items-center justify-center md:justify-end h-[calc(100%-108px)] px-4 md:pr-14 pb-6">
        <div className="navy-panel rounded-2xl w-full max-w-[390px] p-6 md:p-7 flex flex-col gap-4">
          <div className="text-center space-y-1">
            <h1 className="font-display font-bold text-xl md:text-2xl tracking-wide text-white text-stroke-dark">
              {site.loginWelcomeTitle}
            </h1>
            <p className="text-xs text-sky-200/85 font-semibold leading-snug">
              {displaySubtitle}
            </p>
          </div>

          {/* 1. Continue with Google */}
          <button
            type="button"
            disabled={pendingGoogle}
            onClick={() => void handleGoogleAuth()}
            className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-70 text-slate-900 font-extrabold text-sm border-2 border-[#0b1c36] shadow flex items-center justify-between transition-transform active:translate-y-0.5"
          >
            <span className="flex items-center gap-2.5">
              {pendingGoogle ? (
                <Loader2 className="w-5 h-5 animate-spin text-rose-500" />
              ) : (
                <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-xs font-black flex items-center justify-center">
                  G
                </span>
              )}
              {pendingGoogle ? 'Signing in...' : 'Continue with Google'}
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
              Cloud Save
            </span>
          </button>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-sky-400/30" />
            <span className="text-[11px] font-extrabold text-sky-300/80 tracking-widest">OR</span>
            <div className="flex-1 h-px bg-sky-400/30" />
          </div>

          {/* 2. Continue as Guest */}
          <button
            type="button"
            disabled={pendingGoogle}
            onClick={() => {
              soundFx.click();
              onPlayAsGuest();
            }}
            className="gold-cta w-full py-3 px-4 rounded-xl text-[#131d33] font-display font-bold text-base tracking-wide flex items-center justify-center gap-2 disabled:opacity-70"
          >
            <UserCheck className="w-5 h-5 stroke-[2.5]" />
            Continue as Guest
          </button>

          <p className="text-[11px] text-sky-200/75 text-center leading-snug -mt-1">
            Guest progress is saved on this device only. Sign in with Google anytime to back up progress with your permanent Player ID.
          </p>

          {statusNotice && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-300/50 px-3 py-2 text-[11px] font-semibold text-amber-100 leading-snug flex flex-col gap-1.5">
              <span>{statusNotice}</span>
              {canRetryRedirect && onGoogleRedirectSignIn && (
                <button
                  type="button"
                  onClick={() => void handleGoogleRedirect()}
                  className="self-start text-[11px] font-extrabold text-cyan-300 hover:text-white underline underline-offset-2"
                >
                  Try Redirect Sign-In
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-center pt-2 border-t border-sky-400/20 text-[11px] text-sky-200/80">
            <span className="flex items-center gap-1.5 font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
              Secure Sign-In &amp; Cloud Sync via Google
            </span>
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
    </div>
  );
}
