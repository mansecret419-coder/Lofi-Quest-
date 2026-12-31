import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  CheckCircle2,
  Coins,
  Gamepad2,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  AdminPlayerDetail,
  fetchAdminPlayerDetail,
  fetchAdminPlayers,
  formatFirestoreTimestamp,
  PlayerAccountRecord,
  searchAdminPlayers,
  setPlayerAccountStatus,
} from '../../services/firebase/playerService';
import { formatShortAddress } from '../../services/sui/dappKit';

export function AdminPlayersTab({
  onSaved,
  onError,
}: {
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [players, setPlayers] = useState<PlayerAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminPlayerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [subTab, setSubTab] = useState<'overview' | 'activity' | 'matches' | 'transactions'>('overview');
  const [statusReason, setStatusReason] = useState('');
  const [statusPending, setStatusPending] = useState(false);

  const loadPlayers = useCallback(
    async (queryText = '') => {
      setLoading(true);
      try {
        const list = queryText.trim()
          ? await searchAdminPlayers(queryText)
          : await fetchAdminPlayers(50);
        setPlayers(list);
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to load player accounts.');
      } finally {
        setLoading(false);
      }
    },
    [onError]
  );

  useEffect(() => {
    void loadPlayers('');
  }, [loadPlayers]);

  const openDetail = useCallback(
    async (uid: string) => {
      setSelectedUid(uid);
      setDetail(null);
      setDetailLoading(true);
      setSubTab('overview');
      setStatusReason('');
      try {
        const res = await fetchAdminPlayerDetail(uid);
        setDetail(res);
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to inspect player profile.');
      } finally {
        setDetailLoading(false);
      }
    },
    [onError]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadPlayers(searchTerm);
  };

  const handleToggleStatus = async (account: PlayerAccountRecord) => {
    const nextStatus = account.status === 'active' ? 'suspended' : 'active';
    setStatusPending(true);
    try {
      await setPlayerAccountStatus(account.uid, account.playerId, nextStatus, statusReason);
      onSaved(
        `${account.playerId} (${account.username}) set to ${nextStatus.toUpperCase()}.`
      );
      setStatusReason('');
      await Promise.all([loadPlayers(searchTerm), openDetail(account.uid)]);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update player status.');
    } finally {
      setStatusPending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Search */}
      <div className="navy-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-cyan-400/20 border border-cyan-300/40 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-cyan-300" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-white leading-tight">
              Registered Players
            </h2>
            <p className="text-[11px] text-sky-200/75">
              Search by Player ID (LQ-XXXXXXXX), username, email, or Sui wallet address
            </p>
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-sky-300/70 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="LQ-XXXXXXXX or username..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#071326] border border-sky-400/35 text-xs text-white placeholder:text-sky-200/40 focus:outline-none focus:border-cyan-300"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs"
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              void loadPlayers('');
            }}
            title="Refresh list"
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left List */}
        <div className="lg:col-span-5 navy-panel rounded-2xl p-3 flex flex-col gap-2 max-h-[620px] overflow-y-auto">
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-sky-200">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading players...
            </div>
          ) : players.length === 0 ? (
            <div className="py-10 text-center text-xs text-sky-200/75 px-4">
              No registered Google player accounts matched your search yet.
            </div>
          ) : (
            players.map((p) => {
              const selected = p.uid === selectedUid;
              return (
                <button
                  key={p.uid}
                  type="button"
                  onClick={() => void openDetail(p.uid)}
                  className={`w-full text-left rounded-xl p-3 border transition-colors ${
                    selected
                      ? 'bg-cyan-500/15 border-cyan-300'
                      : 'bg-[#071326] border-sky-400/25 hover:border-sky-300/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-white truncate">{p.username}</span>
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded uppercase shrink-0 ${
                        p.status === 'active'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/25 text-rose-200'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1 text-[11px] font-mono-num">
                    <span className="text-cyan-300 font-bold">{p.playerId}</span>
                    <span className="text-sky-200/65 truncate">{p.email}</span>
                  </div>
                  {(p.suiWalletAddress || p.zkLoginAddress) && (
                    <div className="mt-1 flex items-center gap-1 text-[10px] text-amber-200/85 font-mono-num">
                      <Wallet className="w-3 h-3 shrink-0" />
                      <span>
                        {p.zkLoginAddress
                          ? `zkLogin ${formatShortAddress(p.zkLoginAddress)}`
                          : `Wallet ${formatShortAddress(p.suiWalletAddress)}`}
                      </span>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7 navy-panel rounded-2xl p-4 min-h-[360px] flex flex-col gap-3">
          {!selectedUid ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-xs text-sky-200/70 gap-2 py-12">
              <Users className="w-8 h-8 text-sky-400/40" />
              <span>Select a player on the left to inspect profile, cloud progress, activity logs, match history, and wallet links.</span>
            </div>
          ) : detailLoading ? (
            <div className="flex-1 flex items-center justify-center gap-2 text-xs text-sky-200 py-12">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading player record...
            </div>
          ) : !detail ? (
            <div className="flex-1 flex items-center justify-center text-xs text-rose-200 py-12">
              Player record could not be found.
            </div>
          ) : (
            <>
              {/* Account Header */}
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-sky-400/25">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display font-bold text-xl text-white">
                      {detail.account.username}
                    </h3>
                    <span className="font-mono-num text-xs font-black px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-300/40 text-cyan-200">
                      {detail.account.playerId}
                    </span>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${
                        detail.account.status === 'active'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/25 text-rose-200'
                      }`}
                    >
                      {detail.account.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-sky-200/80 mt-0.5 truncate">
                    {detail.account.email} &bull; UID: <span className="font-mono-num">{detail.account.uid}</span>
                  </p>
                </div>
                <div className="text-right text-[10px] text-sky-200/70">
                  <div>Joined: {formatFirestoreTimestamp(detail.account.createdAt)}</div>
                  <div>Last Login: {formatFirestoreTimestamp(detail.account.lastLoginAt)}</div>
                </div>
              </div>

              {/* Detail Sub-tabs */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'overview', label: 'Overview', icon: <UserCheck className="w-3 h-3" /> },
                  { id: 'activity', label: `Activity (${detail.activity.length})`, icon: <Activity className="w-3 h-3" /> },
                  { id: 'matches', label: `Matches (${detail.matches.length})`, icon: <Gamepad2 className="w-3 h-3" /> },
                  { id: 'transactions', label: `Transactions (${detail.transactions.length})`, icon: <Coins className="w-3 h-3" /> },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id as typeof subTab)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 ${
                      subTab === t.id
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-[#071326] text-sky-200 border border-sky-400/25'
                    }`}
                  >
                    {t.icon}
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Sub-tab Body */}
              <div className="flex-1 overflow-y-auto max-h-[340px] space-y-2.5 pr-1">
                {subTab === 'overview' && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="rounded-xl bg-[#071326] border border-sky-400/25 p-2.5">
                        <div className="text-[10px] text-sky-200/70 uppercase">Level</div>
                        <div className="font-mono-num font-black text-base text-white">
                          Lv. {detail.progress?.level ?? 1}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#071326] border border-sky-400/25 p-2.5">
                        <div className="text-[10px] text-sky-200/70 uppercase">Coins</div>
                        <div className="font-mono-num font-black text-base text-amber-300">
                          {detail.progress?.coins ?? 0}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#071326] border border-sky-400/25 p-2.5">
                        <div className="text-[10px] text-sky-200/70 uppercase">Wins / Played</div>
                        <div className="font-mono-num font-black text-base text-emerald-300">
                          {detail.progress?.stats?.wins ?? 0} / {detail.progress?.stats?.gamesPlayed ?? 0}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#071326] border border-sky-400/25 p-2.5">
                        <div className="text-[10px] text-sky-200/70 uppercase">Best Score</div>
                        <div className="font-mono-num font-black text-base text-cyan-300">
                          {detail.progress?.stats?.bestScore ?? 0}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#071326] border border-sky-400/25 p-3 space-y-1.5 text-[11px]">
                      <div className="flex justify-between gap-2">
                        <span className="text-sky-200/70 font-semibold">Sui Browser Wallet:</span>
                        <span className="font-mono-num text-cyan-200 break-all text-right">
                          {detail.account.suiWalletAddress || 'Not linked'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-sky-200/70 font-semibold">Sui zkLogin Wallet:</span>
                        <span className="font-mono-num text-cyan-200 break-all text-right">
                          {detail.account.zkLoginAddress || 'Not linked'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-sky-200/70 font-semibold">Sync Version / Playtime:</span>
                        <span className="font-mono-num text-white">
                          v{detail.progress?.syncVersion ?? 0} &bull;{' '}
                          {Math.round((detail.progress?.totalPlaytimeSec ?? 0) / 60)} min
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-sky-200/70 font-semibold">Completed Levels:</span>
                        <span className="font-mono-num text-white">
                          {detail.progress?.completedLevelIds?.length ?? 0}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-sky-200/70 font-semibold">Achievements:</span>
                        <span className="text-amber-200">
                          {detail.progress?.achievements?.length
                            ? detail.progress.achievements.join(', ')
                            : 'None yet'}
                        </span>
                      </div>
                    </div>

                    {/* Account Moderation Controls */}
                    <div className="rounded-xl bg-[#071326] border border-amber-400/35 p-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
                        <ShieldAlert className="w-4 h-4" />
                        Account Status Controls
                      </div>
                      <p className="text-[11px] text-sky-200/75">
                        Suspending an account blocks cloud progress updates, match history writes, and transaction logging via Firestore rules.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={statusReason}
                          onChange={(e) => setStatusReason(e.target.value)}
                          maxLength={120}
                          placeholder="Optional reason for audit log..."
                          className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950/70 border border-sky-400/30 text-xs text-white focus:outline-none focus:border-cyan-300"
                        />
                        <button
                          type="button"
                          disabled={statusPending}
                          onClick={() => void handleToggleStatus(detail.account)}
                          className={`px-3 py-1.5 rounded-lg font-black text-xs flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60 ${
                            detail.account.status === 'active'
                              ? 'bg-rose-500 hover:bg-rose-400 text-white'
                              : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                          }`}
                        >
                          {detail.account.status === 'active' ? (
                            <>
                              <Ban className="w-3.5 h-3.5" /> Suspend Account
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" /> Restore Account
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {subTab === 'activity' &&
                  (detail.activity.length === 0 ? (
                    <div className="text-xs text-sky-200/70 py-6 text-center">No activity logs recorded yet.</div>
                  ) : (
                    detail.activity.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl bg-[#071326] border border-sky-400/20 px-3 py-2 text-[11px] flex flex-col gap-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num font-bold text-cyan-300">{a.eventType}</span>
                          <span className="text-[10px] text-sky-200/60">
                            {formatFirestoreTimestamp(a.createdAt)}
                          </span>
                        </div>
                        <div className="text-white">{a.summary}</div>
                      </div>
                    ))
                  ))}

                {subTab === 'matches' &&
                  (detail.matches.length === 0 ? (
                    <div className="text-xs text-sky-200/70 py-6 text-center">No match history recorded yet.</div>
                  ) : (
                    detail.matches.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl bg-[#071326] border border-sky-400/20 px-3 py-2 text-[11px] flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-white">
                            {m.levelId} &bull;{' '}
                            <span className={m.won ? 'text-emerald-300' : 'text-rose-300'}>
                              {m.won ? 'WIN' : 'LOSS'}
                            </span>
                          </div>
                          <div className="text-[10px] text-sky-200/65">
                            {m.mode.toUpperCase()} &bull; {m.durationSec}s &bull; +{m.coinsEarned} coins &bull;{' '}
                            {formatFirestoreTimestamp(m.createdAt)}
                          </div>
                        </div>
                        <span className="font-mono-num font-black text-cyan-300">{m.score} pts</span>
                      </div>
                    ))
                  ))}

                {subTab === 'transactions' &&
                  (detail.transactions.length === 0 ? (
                    <div className="text-xs text-sky-200/70 py-6 text-center">No transactions recorded yet.</div>
                  ) : (
                    detail.transactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="rounded-xl bg-[#071326] border border-sky-400/20 px-3 py-2 text-[11px] flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-mono-num font-bold text-amber-300">{tx.txType}</div>
                          <div className="text-[10px] text-sky-200/65">
                            {tx.itemId || '—'} &bull; {tx.status} &bull;{' '}
                            {formatFirestoreTimestamp(tx.createdAt)}
                          </div>
                        </div>
                        <span className="font-mono-num font-black text-white">
                          {tx.amount} {tx.currency}
                        </span>
                      </div>
                    ))
                  ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
