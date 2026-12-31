import React, { useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Gift,
  Globe,
  Link2,
  LogOut,
  Map,
  Palette,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { useGameConfig } from '../../services/config/GameConfigContext';
import {
  AdminCosmeticsTab,
  AdminEventsTab,
  AdminKioskAndLinksTab,
  AdminLeaderboardTab,
  AdminLevelsTab,
  AdminUsersTab,
} from '../admin/AdminCatalogTabs';
import { AdminPlayersTab } from '../admin/AdminPlayersTab';
import { AdminSiteTab } from '../admin/AdminSiteTab';

type AdminTabId =
  | 'site'
  | 'players'
  | 'events'
  | 'cosmetics'
  | 'levels'
  | 'rewards'
  | 'links'
  | 'leaderboard'
  | 'admins';

const TABS: { id: AdminTabId; label: string; icon: React.ReactNode }[] = [
  { id: 'site', label: 'Site & Banners', icon: <Globe className="w-3.5 h-3.5" /> },
  { id: 'players', label: 'Players', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'events', label: 'Events', icon: <CalendarDays className="w-3.5 h-3.5" /> },
  { id: 'cosmetics', label: 'Outfits', icon: <Palette className="w-3.5 h-3.5" /> },
  { id: 'levels', label: 'Levels', icon: <Map className="w-3.5 h-3.5" /> },
  { id: 'rewards', label: 'Daily & Tips', icon: <Gift className="w-3.5 h-3.5" /> },
  { id: 'links', label: 'Kiosk & Links', icon: <Link2 className="w-3.5 h-3.5" /> },
  { id: 'leaderboard', label: 'Leaderboard', icon: <Trophy className="w-3.5 h-3.5" /> },
  { id: 'admins', label: 'Admins', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
];

export function AdminScreen({ onBack }: { onBack: () => void }) {
  const {
    authReady,
    firebaseUser,
    isAdmin,
    adminChecking,
    site,
    cosmetics,
    kioskItems,
    levels,
    events,
    communityLinks,
    officialLeaderboard,
    hiddenScores,
    signInAdmin,
    signOutAdmin,
    refreshConfig,
  } = useGameConfig();

  const [tab, setTab] = useState<AdminTabId>('site');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const handleSaved = async (msg: string) => {
    setNotice({ kind: 'ok', text: msg });
    await refreshConfig(true);
  };

  const handleError = (msg: string) => {
    setNotice({ kind: 'err', text: msg });
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setNotice(null);
    const res = await signInAdmin();
    setSigningIn(false);
    if (!res.ok && res.error) {
      setNotice({ kind: 'err', text: res.error });
    }
  };

  return (
    <div className="w-full h-full bg-gradient-to-br from-[#061224] via-[#091c38] to-[#040c18] text-white flex flex-col overflow-hidden">
      {/* Header */}
      <header className="shrink-0 px-4 sm:px-6 py-3 border-b border-sky-400/30 bg-[#07152b]/90 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/35 text-xs font-bold text-sky-100 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Game
          </button>
          <div>
            <h1 className="font-display font-bold text-lg sm:text-xl text-white leading-none">
              LOFI QUEST ADMIN
            </h1>
            <p className="text-[11px] text-cyan-200/80">
              Manage live text, outfits, levels, events, rewards &amp; links
            </p>
          </div>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-[11px] font-bold text-emerald-300">
              {firebaseUser?.email}
            </span>
            <button
              type="button"
              onClick={() => {
                void refreshConfig(true).then(() =>
                  setNotice({ kind: 'ok', text: 'Synced latest live data.' })
                );
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200"
              title="Refresh data"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void signOutAdmin()}
              className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-xs font-bold text-rose-100 flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        )}
      </header>

      {/* Body */}
      {!authReady || adminChecking ? (
        <div className="flex-1 flex items-center justify-center text-sm text-sky-200">
          Checking admin access...
        </div>
      ) : !isAdmin ? (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-md w-full p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-cyan-400/20 border border-cyan-300/50 mx-auto flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-cyan-300" />
            </div>
            <div>
              <h2 className="font-display font-bold text-2xl text-white">Admin Sign-In</h2>
              <p className="text-xs text-sky-200/80 mt-1">
                Sign in with your authorized Google account to add, edit, or remove game content live.
              </p>
            </div>

            {notice && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-3 text-xs text-rose-100">
                {notice.text}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={handleSignIn}
              className="gold-cta w-full py-2.5 rounded-xl font-display font-bold text-base text-[#131d33] disabled:opacity-60"
            >
              {signingIn ? 'Signing in...' : 'Continue with Google'}
            </button>

            {firebaseUser && (
              <button
                type="button"
                onClick={() => void signOutAdmin()}
                className="text-xs font-bold text-sky-300 underline"
              >
                Signed in as {firebaseUser.email} — Switch account
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Tabs */}
          <nav className="shrink-0 px-4 sm:px-6 py-2.5 border-b border-sky-400/20 bg-[#07152b]/60 flex items-center gap-1.5 overflow-x-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setNotice(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                  tab === t.id
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-[#071326] text-sky-200 hover:bg-[#0e2240] border border-sky-400/25'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </nav>

          {/* Main scrollable editor */}
          <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
            {notice && (
              <div
                className={`rounded-xl px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2 border ${
                  notice.kind === 'ok'
                    ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-400/45 text-rose-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  {notice.kind === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  {notice.text}
                </span>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="text-[11px] underline opacity-80"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="max-w-5xl mx-auto pb-8">
              {(tab === 'site' || tab === 'rewards') && (
                <AdminSiteTab
                  site={site}
                  section={tab}
                  onSaved={handleSaved}
                  onError={handleError}
                />
              )}
              {tab === 'players' && (
                <AdminPlayersTab onSaved={handleSaved} onError={handleError} />
              )}
              {tab === 'events' && (
                <AdminEventsTab
                  events={events}
                  site={site}
                  onSaved={handleSaved}
                  onError={handleError}
                />
              )}
              {tab === 'cosmetics' && (
                <AdminCosmeticsTab
                  cosmetics={cosmetics}
                  site={site}
                  onSaved={handleSaved}
                  onError={handleError}
                />
              )}
              {tab === 'levels' && (
                <AdminLevelsTab
                  levels={levels}
                  site={site}
                  onSaved={handleSaved}
                  onError={handleError}
                />
              )}
              {tab === 'links' && (
                <AdminKioskAndLinksTab
                  kioskItems={kioskItems}
                  communityLinks={communityLinks}
                  site={site}
                  onSaved={handleSaved}
                  onError={handleError}
                />
              )}
              {tab === 'leaderboard' && (
                <AdminLeaderboardTab
                  officialEntries={officialLeaderboard}
                  hiddenScores={hiddenScores}
                  onSaved={handleSaved}
                  onError={handleError}
                />
              )}
              {tab === 'admins' && <AdminUsersTab onSaved={handleSaved} onError={handleError} />}
            </div>
          </main>
        </div>
      )}
    </div>
  );
}
