import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { saveSiteConfig } from '../../services/config/adminApi';
import { DEFAULT_SITE_CONFIG } from '../../services/config/defaults';
import { SiteConfig } from '../../services/config/types';

interface AdminSiteTabProps {
  site: SiteConfig;
  section: 'site' | 'rewards';
  onSaved: (message: string) => Promise<void>;
  onError: (message: string) => void;
}

export function AdminSiteTab({ site, section, onSaved, onError }: AdminSiteTabProps) {
  const [draft, setDraft] = useState<SiteConfig>(site);
  const [saving, setSaving] = useState(false);
  const [newTip, setNewTip] = useState('');

  useEffect(() => {
    setDraft(site);
  }, [site]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveSiteConfig(draft);
      await onSaved('Site settings saved live for all players.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save site settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (section === 'site') {
      setDraft({
        ...DEFAULT_SITE_CONFIG,
        dailyRewards: draft.dailyRewards,
        loadingTips: draft.loadingTips,
        hiddenCosmeticIds: draft.hiddenCosmeticIds,
        hiddenKioskIds: draft.hiddenKioskIds,
        hiddenLevelIds: draft.hiddenLevelIds,
        hiddenEventIds: draft.hiddenEventIds,
        hiddenLinkIds: draft.hiddenLinkIds,
      });
    } else {
      setDraft({
        ...draft,
        dailyRewards: [...DEFAULT_SITE_CONFIG.dailyRewards],
        loadingTips: [...DEFAULT_SITE_CONFIG.loadingTips],
      });
    }
  };

  if (section === 'rewards') {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-[#071326] border border-sky-400/35 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-lg text-white">Daily Check-In Rewards</h3>
              <p className="text-xs text-sky-200/75">
                Configure coin payouts for each day (up to 14 days).
              </p>
            </div>
            <button
              type="button"
              disabled={draft.dailyRewards.length >= 14}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  dailyRewards: [...d.dailyRewards, 100 + d.dailyRewards.length * 25],
                }))
              }
              className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Day
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {draft.dailyRewards.map((coins, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-[#0d2240] border border-sky-400/30 p-2.5 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-amber-300">Day {idx + 1}</span>
                  {draft.dailyRewards.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          dailyRewards: d.dailyRewards.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label={`Remove day ${idx + 1}`}
                      className="text-rose-300 hover:text-rose-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={coins}
                  onChange={(e) => {
                    const nextVal = Math.max(0, Math.min(100000, Math.round(Number(e.target.value) || 0)));
                    setDraft((d) => {
                      const next = [...d.dailyRewards];
                      next[idx] = nextVal;
                      return { ...d, dailyRewards: next };
                    });
                  }}
                  className="w-full px-2 py-1 rounded-lg bg-[#071326] border border-sky-400/35 text-xs font-mono-num font-bold text-white"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-[#071326] border border-sky-400/35 p-4 space-y-3">
          <div>
            <h3 className="font-display font-bold text-lg text-white">Loading Screen Tips</h3>
            <p className="text-xs text-sky-200/75">
              Add, edit, or remove tips shown on the loading bar (up to 20).
            </p>
          </div>

          <div className="space-y-2">
            {draft.loadingTips.map((tip, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={200}
                  value={tip}
                  onChange={(e) =>
                    setDraft((d) => {
                      const next = [...d.loadingTips];
                      next[idx] = e.target.value;
                      return { ...d, loadingTips: next };
                    })
                  }
                  className="flex-1 px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/30 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      loadingTips: d.loadingTips.filter((_, i) => i !== idx),
                    }))
                  }
                  aria-label="Remove tip"
                  className="p-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              maxLength={200}
              placeholder="Write a new loading screen tip..."
              value={newTip}
              onChange={(e) => setNewTip(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-xs text-white placeholder:text-sky-300/40"
            />
            <button
              type="button"
              disabled={!newTip.trim() || draft.loadingTips.length >= 20}
              onClick={() => {
                setDraft((d) => ({
                  ...d,
                  loadingTips: [...d.loadingTips, newTip.trim().slice(0, 200)],
                }));
                setNewTip('');
              }}
              className="px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Tip
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/30 text-xs font-bold text-sky-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="gold-cta px-5 py-2 rounded-xl font-display font-bold text-sm text-[#131d33] flex items-center gap-1.5 disabled:opacity-60"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Rewards & Tips'}
          </button>
        </div>
      </div>
    );
  }

  const textField = (label: string, key: keyof SiteConfig, maxLen: number, multiline = false) => (
    <label className="flex flex-col gap-1 text-xs font-bold text-sky-200">
      <span>{label}</span>
      {multiline ? (
        <textarea
          rows={2}
          maxLength={maxLen}
          value={String(draft[key] ?? '')}
          onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
          className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-xs font-normal text-white resize-y"
        />
      ) : (
        <input
          type="text"
          maxLength={maxLen}
          value={String(draft[key] ?? '')}
          onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
          className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-xs font-normal text-white"
        />
      )}
    </label>
  );

  return (
    <div className="space-y-4">
      {/* Live Banners */}
      <div className="rounded-2xl bg-[#071326] border border-amber-400/40 p-4 space-y-3">
        <h3 className="font-display font-bold text-lg text-amber-300">Live Site Banners</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-white">Announcement Banner</span>
              <label className="flex items-center gap-2 text-xs font-bold text-cyan-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.announcementEnabled}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, announcementEnabled: e.target.checked }))
                  }
                  className="accent-cyan-400"
                />
                Visible
              </label>
            </div>
            <textarea
              rows={2}
              maxLength={240}
              placeholder="e.g. Weekend Double Coins Event is live now!"
              value={draft.announcementBanner}
              onChange={(e) => setDraft((d) => ({ ...d, announcementBanner: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-xs text-white"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-white">Maintenance Notice</span>
              <label className="flex items-center gap-2 text-xs font-bold text-rose-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.maintenanceEnabled}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, maintenanceEnabled: e.target.checked }))
                  }
                  className="accent-rose-400"
                />
                Visible
              </label>
            </div>
            <textarea
              rows={2}
              maxLength={240}
              placeholder="e.g. Scheduled update tonight at 10 PM UTC."
              value={draft.maintenanceNotice}
              onChange={(e) => setDraft((d) => ({ ...d, maintenanceNotice: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-xs text-white"
            />
          </div>
        </div>
      </div>

      {/* Screen Headlines & Copy */}
      <div className="rounded-2xl bg-[#071326] border border-sky-400/35 p-4 space-y-3">
        <h3 className="font-display font-bold text-lg text-white">Screen Headlines &amp; Copy</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {textField('Login Tagline', 'tagline', 120)}
          {textField('Login Welcome Heading', 'loginWelcomeTitle', 80)}
          {textField('Login Subtitle', 'loginSubtitle', 180)}
          {textField('Lobby PLAY Button Hint', 'lobbyPlayHint', 100)}
          {textField('Mode Select Subtitle', 'modeSelectSubtitle', 120)}
          {textField('Story Mode Card Badge', 'storyCardBadge', 60)}
          {textField('Story Mode Card Description', 'storyCardDescription', 240, true)}
          {textField('Rescue Mode Card Badge', 'rescueCardBadge', 60)}
          {textField('Rescue Mode Card Description', 'rescueCardDescription', 240, true)}
        </div>
      </div>

      {/* Campaign Overview Text */}
      <div className="rounded-2xl bg-[#071326] border border-sky-400/35 p-4 space-y-3">
        <h3 className="font-display font-bold text-lg text-white">Story Campaign Overview</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {textField('Campaign Title', 'campaignTitle', 100)}
          {textField('Campaign Subtitle', 'campaignSubtitle', 160)}
          {textField('Campaign Rule Notice', 'campaignRule', 300, true)}
          {textField('Final Closing Line', 'campaignClosingLine', 160)}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleReset}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/30 text-xs font-bold text-sky-200 flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Copy Defaults
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="gold-cta px-5 py-2 rounded-xl font-display font-bold text-sm text-[#131d33] flex items-center gap-1.5 disabled:opacity-60"
        >
          <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Site Changes'}
        </button>
      </div>
    </div>
  );
}
