import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
} from 'lucide-react';
import { ALL_LEVELS } from '../../data/levels';
import {
  addAdminUser,
  deleteCommunityLink,
  deleteCosmetic,
  deleteGameEvent,
  deleteKioskItem,
  deleteLeaderboardRecord,
  deleteLevelOverride,
  fetchAdminsList,
  hideSubmittedScore,
  removeAdminUser,
  restoreSubmittedScore,
  saveSiteConfig,
  upsertCommunityLink,
  upsertCosmetic,
  upsertGameEvent,
  upsertKioskItem,
  upsertLeaderboardRecord,
  upsertLevelOverride,
} from '../../services/config/adminApi';
import {
  DEFAULT_COMMUNITY_LINKS,
  DEFAULT_COSMETICS,
  DEFAULT_EVENTS,
  DEFAULT_KIOSK_ITEMS,
  DEFAULT_LEVELS,
} from '../../services/config/defaults';
import {
  AdminLeaderboardRecord,
  AdminUserRecord,
  CommunityLinkRecord,
  GameEventRecord,
  HiddenScoreRecord,
  ISLAND_LABELS,
  ManagedCosmetic,
  ManagedKioskItem,
  ManagedLevelConfig,
  SiteConfig,
} from '../../services/config/types';
import { BOOTSTRAP_ADMIN_EMAIL } from '../../services/firebase/config';
import { LeaderboardEntry } from '../../types/game';
import { IslandId } from '../../types/levels';

interface CommonProps {
  site: SiteConfig;
  onSaved: (message: string) => Promise<void>;
  onError: (message: string) => void;
}

const DEFAULT_COS_ID_SET = new Set(DEFAULT_COSMETICS.map((c) => c.id));
const DEFAULT_KIOSK_ID_SET = new Set(DEFAULT_KIOSK_ITEMS.map((i) => i.itemId));
const DEFAULT_LEVEL_ID_SET = new Set(DEFAULT_LEVELS.map((l) => l.id));
const DEFAULT_EVENT_ID_SET = new Set(DEFAULT_EVENTS.map((e) => e.id));
const DEFAULT_LINK_ID_SET = new Set(DEFAULT_COMMUNITY_LINKS.map((l) => l.id));

function toggleHiddenId(list: string[], id: string, hide: boolean): string[] {
  const set = new Set(list);
  if (hide) set.add(id);
  else set.delete(id);
  return Array.from(set);
}

/* ---------------- COSMETICS TAB ---------------- */
export function AdminCosmeticsTab({
  cosmetics,
  site,
  onSaved,
  onError,
}: CommonProps & { cosmetics: ManagedCosmetic[] }) {
  const [editing, setEditing] = useState<ManagedCosmetic | null>(null);
  const [busy, setBusy] = useState(false);

  const startNew = () => {
    setEditing({
      id: `outfit-${Date.now().toString(36)}`,
      name: '',
      description: '',
      scarfColor: '#0284c7',
      scarfAccent: '#38bdf8',
      backpackColor: '#6d4c41',
      unlocked: false,
      source: 'local',
      priceCoins: 300,
      priceSui: '',
      enabled: true,
      sortOrder: cosmetics.length * 10 + 10,
      isCustom: true,
    });
  };

  const handleSave = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await upsertCosmetic({
        id: editing.id,
        name: editing.name,
        description: editing.description,
        scarfColor: editing.scarfColor,
        scarfAccent: editing.scarfAccent,
        backpackColor: editing.backpackColor,
        source: editing.source,
        priceCoins: editing.priceCoins ?? 0,
        priceSui: editing.priceSui ?? '',
        enabled: editing.enabled,
        sortOrder: editing.sortOrder,
      });
      if (DEFAULT_COS_ID_SET.has(editing.id)) {
        await saveSiteConfig({
          ...site,
          hiddenCosmeticIds: toggleHiddenId(site.hiddenCosmeticIds, editing.id, !editing.enabled),
        });
      }
      setEditing(null);
      await onSaved(`Saved outfit "${editing.name || editing.id}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save outfit.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (skin: ManagedCosmetic) => {
    setBusy(true);
    try {
      const nextEnabled = !skin.enabled;
      if (DEFAULT_COS_ID_SET.has(skin.id)) {
        await saveSiteConfig({
          ...site,
          hiddenCosmeticIds: toggleHiddenId(site.hiddenCosmeticIds, skin.id, !nextEnabled),
        });
      }
      if (skin.isOverride || skin.isCustom) {
        await upsertCosmetic({
          id: skin.id,
          name: skin.name,
          description: skin.description,
          scarfColor: skin.scarfColor,
          scarfAccent: skin.scarfAccent,
          backpackColor: skin.backpackColor,
          source: skin.source,
          priceCoins: skin.priceCoins ?? 0,
          priceSui: skin.priceSui ?? '',
          enabled: nextEnabled,
          sortOrder: skin.sortOrder,
        });
      }
      await onSaved(`${skin.name} is now ${nextEnabled ? 'visible' : 'hidden'}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update visibility.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOrReset = async (skin: ManagedCosmetic) => {
    setBusy(true);
    try {
      await deleteCosmetic(skin.id);
      if (DEFAULT_COS_ID_SET.has(skin.id) && site.hiddenCosmeticIds.includes(skin.id)) {
        await saveSiteConfig({
          ...site,
          hiddenCosmeticIds: toggleHiddenId(site.hiddenCosmeticIds, skin.id, false),
        });
      }
      await onSaved(
        DEFAULT_COS_ID_SET.has(skin.id)
          ? `Reset "${skin.name}" to default.`
          : `Removed outfit "${skin.name}".`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove outfit.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-sky-200/80">
          Add new outfits, recolor scarves &amp; backpacks, adjust prices, or hide built-in skins.
        </p>
        <button
          type="button"
          onClick={startNew}
          className="px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> Add Outfit
        </button>
      </div>

      {editing && (
        <div className="rounded-2xl bg-[#071326] border-2 border-cyan-400/55 p-4 space-y-3">
          <h3 className="font-display font-bold text-lg text-white">
            {editing.isCustom ? 'New Outfit' : `Edit ${editing.name}`}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>ID (letters, numbers, -)</span>
              <input
                type="text"
                disabled={!editing.isCustom}
                value={editing.id}
                onChange={(e) => setEditing({ ...editing, id: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white disabled:opacity-60 font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>Display Name</span>
              <input
                type="text"
                maxLength={60}
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>Source Type</span>
              <select
                value={editing.source}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    source: e.target.value === 'onchain' ? 'onchain' : 'local',
                  })
                }
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              >
                <option value="local">Local (Coins)</option>
                <option value="onchain">Onchain Kiosk (SUI)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200 sm:col-span-2">
              <span>Description</span>
              <input
                type="text"
                maxLength={200}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>{editing.source === 'onchain' ? 'Price Label (e.g. 1.50 SUI)' : 'Price (Coins)'}</span>
              {editing.source === 'onchain' ? (
                <input
                  type="text"
                  maxLength={32}
                  value={editing.priceSui || ''}
                  onChange={(e) => setEditing({ ...editing, priceSui: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
                />
              ) : (
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={editing.priceCoins ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, priceCoins: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white font-mono-num"
                />
              )}
            </label>
            <label className="flex items-center gap-2 font-bold text-sky-200">
              <input
                type="color"
                value={editing.scarfColor}
                onChange={(e) => setEditing({ ...editing, scarfColor: e.target.value })}
                className="w-9 h-9 rounded cursor-pointer bg-transparent"
              />
              <span>Scarf Color</span>
            </label>
            <label className="flex items-center gap-2 font-bold text-sky-200">
              <input
                type="color"
                value={editing.scarfAccent}
                onChange={(e) => setEditing({ ...editing, scarfAccent: e.target.value })}
                className="w-9 h-9 rounded cursor-pointer bg-transparent"
              />
              <span>Scarf Accent</span>
            </label>
            <label className="flex items-center gap-2 font-bold text-sky-200">
              <input
                type="color"
                value={editing.backpackColor}
                onChange={(e) => setEditing({ ...editing, backpackColor: e.target.value })}
                className="w-9 h-9 rounded cursor-pointer bg-transparent"
              />
              <span>Backpack Color</span>
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>Sort Order</span>
              <input
                type="number"
                min={0}
                max={10000}
                value={editing.sortOrder}
                onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) || 0 })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white font-mono-num"
              />
            </label>
            <label className="flex items-center gap-2 font-bold text-cyan-200 pt-4">
              <input
                type="checkbox"
                checked={editing.enabled}
                onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
                className="accent-cyan-400"
              />
              Visible to players
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3.5 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-sky-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !editing.name.trim()}
              onClick={handleSave}
              className="gold-cta px-4 py-1.5 rounded-xl font-display font-bold text-xs text-[#131d33] flex items-center gap-1 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" /> Save Outfit
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {cosmetics.map((skin) => (
          <div
            key={skin.id}
            className={`rounded-2xl bg-[#071326] border p-3.5 flex items-center justify-between gap-3 ${
              skin.enabled ? 'border-sky-400/35' : 'border-slate-700 opacity-65'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-xl border-2 border-white/30 shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${skin.scarfColor} 50%, ${skin.scarfAccent} 100%)`,
                }}
              />
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-white truncate">{skin.name}</div>
                <div className="text-[11px] text-sky-200/75 truncate">
                  {skin.source === 'onchain' ? skin.priceSui || 'SUI' : `${skin.priceCoins ?? 0} Coins`}
                  {!skin.enabled ? ' · Hidden' : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleToggle(skin)}
                title={skin.enabled ? 'Hide from game' : 'Show in game'}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
              >
                {skin.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setEditing({ ...skin })}
                className="px-2.5 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 text-xs font-bold text-cyan-100"
              >
                Edit
              </button>
              {(skin.isCustom || skin.isOverride) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDeleteOrReset(skin)}
                  title={DEFAULT_COS_ID_SET.has(skin.id) ? 'Reset to default' : 'Delete outfit'}
                  className="p-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200"
                >
                  {DEFAULT_COS_ID_SET.has(skin.id) ? (
                    <RotateCcw className="w-3.5 h-3.5" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- EVENTS TAB ---------------- */
export function AdminEventsTab({
  events,
  site,
  onSaved,
  onError,
}: CommonProps & { events: GameEventRecord[] }) {
  const [editing, setEditing] = useState<GameEventRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const startNew = () =>
    setEditing({
      id: `event-${Date.now().toString(36)}`,
      title: '',
      description: '',
      badgeText: 'LIVE',
      accentColor: 'amber',
      active: true,
      sortOrder: events.length * 10 + 10,
      isCustom: true,
    });

  const handleSave = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await upsertGameEvent({
        id: editing.id,
        title: editing.title,
        description: editing.description,
        badgeText: editing.badgeText,
        accentColor: editing.accentColor,
        active: editing.active,
        sortOrder: editing.sortOrder,
      });
      if (DEFAULT_EVENT_ID_SET.has(editing.id)) {
        await saveSiteConfig({
          ...site,
          hiddenEventIds: toggleHiddenId(site.hiddenEventIds, editing.id, !editing.active),
        });
      }
      setEditing(null);
      await onSaved(`Saved event "${editing.title || editing.id}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save event.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (evt: GameEventRecord) => {
    setBusy(true);
    try {
      const nextActive = !evt.active;
      if (DEFAULT_EVENT_ID_SET.has(evt.id)) {
        await saveSiteConfig({
          ...site,
          hiddenEventIds: toggleHiddenId(site.hiddenEventIds, evt.id, !nextActive),
        });
      }
      if (evt.isOverride || evt.isCustom) {
        await upsertGameEvent({ ...evt, active: nextActive });
      }
      await onSaved(`Event "${evt.title}" is now ${nextActive ? 'active' : 'hidden'}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to toggle event.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (evt: GameEventRecord) => {
    setBusy(true);
    try {
      await deleteGameEvent(evt.id);
      if (DEFAULT_EVENT_ID_SET.has(evt.id) && site.hiddenEventIds.includes(evt.id)) {
        await saveSiteConfig({
          ...site,
          hiddenEventIds: toggleHiddenId(site.hiddenEventIds, evt.id, false),
        });
      }
      await onSaved(
        DEFAULT_EVENT_ID_SET.has(evt.id) ? `Reset "${evt.title}".` : `Removed "${evt.title}".`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove event.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-sky-200/80">
          Create seasonal trials, edit descriptions, or hide events from the Lobby &amp; Events modal.
        </p>
        <button
          type="button"
          onClick={startNew}
          className="px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> Add Event
        </button>
      </div>

      {editing && (
        <div className="rounded-2xl bg-[#071326] border-2 border-cyan-400/55 p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>Event Title</span>
              <input
                type="text"
                maxLength={80}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 font-bold text-sky-200">
                <span>Badge Label</span>
                <input
                  type="text"
                  maxLength={24}
                  value={editing.badgeText}
                  onChange={(e) => setEditing({ ...editing, badgeText: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
                />
              </label>
              <label className="flex flex-col gap-1 font-bold text-sky-200">
                <span>Color</span>
                <select
                  value={editing.accentColor}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      accentColor: e.target.value as GameEventRecord['accentColor'],
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
                >
                  <option value="cyan">Cyan</option>
                  <option value="violet">Violet</option>
                  <option value="amber">Amber</option>
                  <option value="emerald">Emerald</option>
                  <option value="rose">Rose</option>
                </select>
              </label>
            </div>
            <label className="flex flex-col gap-1 font-bold text-sky-200 sm:col-span-2">
              <span>Description</span>
              <textarea
                rows={2}
                maxLength={300}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </label>
            <label className="flex items-center gap-2 font-bold text-cyan-200">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                className="accent-cyan-400"
              />
              Active / Visible to players
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3.5 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-sky-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !editing.title.trim()}
              onClick={handleSave}
              className="gold-cta px-4 py-1.5 rounded-xl font-display font-bold text-xs text-[#131d33] flex items-center gap-1 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" /> Save Event
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        {events.map((evt) => (
          <div
            key={evt.id}
            className={`rounded-2xl bg-[#071326] border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
              evt.active ? 'border-sky-400/35' : 'border-slate-700 opacity-65'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-white truncate">{evt.title}</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-sky-500/20 text-cyan-200">
                  {evt.active ? evt.badgeText : 'HIDDEN'}
                </span>
              </div>
              <p className="text-[11px] text-sky-200/75 line-clamp-1 mt-0.5">{evt.description}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleToggle(evt)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
                title={evt.active ? 'Hide event' : 'Activate event'}
              >
                {evt.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setEditing({ ...evt })}
                className="px-2.5 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 text-xs font-bold text-cyan-100"
              >
                Edit
              </button>
              {(evt.isCustom || evt.isOverride) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDelete(evt)}
                  className="p-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200"
                  title={DEFAULT_EVENT_ID_SET.has(evt.id) ? 'Reset default' : 'Delete event'}
                >
                  {DEFAULT_EVENT_ID_SET.has(evt.id) ? (
                    <RotateCcw className="w-3.5 h-3.5" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- LEVELS TAB ---------------- */
export function AdminLevelsTab({
  levels,
  site,
  onSaved,
  onError,
}: CommonProps & { levels: ManagedLevelConfig[] }) {
  const [editing, setEditing] = useState<ManagedLevelConfig | null>(null);
  const [busy, setBusy] = useState(false);

  const startNew = () =>
    setEditing({
      id: `custom-${Date.now().toString(36)}`,
      code: 'X-1',
      islandId: 'frostpeak',
      islandName: 'Frostpeak Island',
      orderInIsland: 6,
      mode: 'story',
      title: '',
      subtitle: '',
      storyIntro: '',
      objectivesList: ['Explore the stage'],
      objectiveTitle: 'Complete the stage objective',
      objectiveTotal: 3,
      endingText: 'Stage complete!',
      playableInVerticalSlice: true,
      recommendedPower: 5,
      rewardCoins: 200,
      rewardXp: 120,
      enabled: true,
      isCustom: true,
      templateLevelId: 'frostpeak-1',
    });

  const handleSave = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await upsertLevelOverride({
        id: editing.id,
        code: editing.code,
        islandId: editing.islandId,
        islandName: ISLAND_LABELS[editing.islandId],
        orderInIsland: editing.orderInIsland,
        mode: editing.mode,
        title: editing.title,
        subtitle: editing.subtitle,
        storyIntro: editing.storyIntro,
        objectivesList: editing.objectivesList,
        objectiveTitle: editing.objectiveTitle,
        objectiveTotal: editing.objectiveTotal,
        endingText: editing.endingText,
        endingQuote: editing.endingQuote,
        closingLine: editing.closingLine,
        isBoss: editing.isBoss,
        bossName: editing.bossName,
        recommendedPower: editing.recommendedPower,
        rewardCoins: editing.rewardCoins,
        rewardXp: editing.rewardXp,
        enabled: editing.enabled,
        isCustom: Boolean(editing.isCustom),
        templateLevelId: editing.templateLevelId || 'frostpeak-1',
      });
      if (DEFAULT_LEVEL_ID_SET.has(editing.id)) {
        await saveSiteConfig({
          ...site,
          hiddenLevelIds: toggleHiddenId(site.hiddenLevelIds, editing.id, !editing.enabled),
        });
      }
      setEditing(null);
      await onSaved(`Saved level "${editing.code} — ${editing.title}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save level.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (lvl: ManagedLevelConfig) => {
    setBusy(true);
    try {
      const nextEnabled = !lvl.enabled;
      if (DEFAULT_LEVEL_ID_SET.has(lvl.id)) {
        await saveSiteConfig({
          ...site,
          hiddenLevelIds: toggleHiddenId(site.hiddenLevelIds, lvl.id, !nextEnabled),
        });
      }
      if (lvl.isOverride || lvl.isCustom) {
        await upsertLevelOverride({
          ...lvl,
          enabled: nextEnabled,
          isCustom: Boolean(lvl.isCustom),
          templateLevelId: lvl.templateLevelId || lvl.id,
        });
      }
      await onSaved(`${lvl.code} is now ${nextEnabled ? 'visible' : 'hidden'}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to toggle level.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (lvl: ManagedLevelConfig) => {
    setBusy(true);
    try {
      await deleteLevelOverride(lvl.id);
      if (DEFAULT_LEVEL_ID_SET.has(lvl.id) && site.hiddenLevelIds.includes(lvl.id)) {
        await saveSiteConfig({
          ...site,
          hiddenLevelIds: toggleHiddenId(site.hiddenLevelIds, lvl.id, false),
        });
      }
      await onSaved(
        DEFAULT_LEVEL_ID_SET.has(lvl.id) ? `Reset ${lvl.code} to default.` : `Removed ${lvl.code}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove level.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-sky-200/80">
          Edit titles, story text, objectives, coin/XP rewards, hide stages, or add custom bonus levels.
        </p>
        <button
          type="button"
          onClick={startNew}
          className="px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> Add Custom Level
        </button>
      </div>

      {editing && (
        <div className="rounded-2xl bg-[#071326] border-2 border-cyan-400/55 p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>Stage Code</span>
              <input
                type="text"
                maxLength={16}
                value={editing.code}
                onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200 sm:col-span-2">
              <span>Title</span>
              <input
                type="text"
                maxLength={80}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>Island</span>
              <select
                value={editing.islandId}
                onChange={(e) => {
                  const id = e.target.value as IslandId;
                  setEditing({
                    ...editing,
                    islandId: id,
                    islandName: ISLAND_LABELS[id],
                    mode: id === 'moonruins' ? 'rescue' : 'story',
                  });
                }}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              >
                <option value="frostpeak">Frostpeak Island</option>
                <option value="tundra">Frozen Tundra</option>
                <option value="frostfall">Frostfall</option>
                <option value="moonruins">Moonlit Ruins (Rescue)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>Reward Coins</span>
              <input
                type="number"
                min={0}
                max={100000}
                value={editing.rewardCoins}
                onChange={(e) => setEditing({ ...editing, rewardCoins: Number(e.target.value) || 0 })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200">
              <span>Reward XP</span>
              <input
                type="number"
                min={0}
                max={100000}
                value={editing.rewardXp}
                onChange={(e) => setEditing({ ...editing, rewardXp: Number(e.target.value) || 0 })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white font-mono-num"
              />
            </label>
            {editing.isCustom && (
              <label className="flex flex-col gap-1 font-bold text-sky-200 sm:col-span-2">
                <span>Playable Map Layout Template</span>
                <select
                  value={editing.templateLevelId || 'frostpeak-1'}
                  onChange={(e) => setEditing({ ...editing, templateLevelId: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
                >
                  {ALL_LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.title} ({l.islandName})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="flex flex-col gap-1 font-bold text-sky-200 sm:col-span-3">
              <span>Objective Summary</span>
              <input
                type="text"
                maxLength={160}
                value={editing.objectiveTitle}
                onChange={(e) => setEditing({ ...editing, objectiveTitle: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200 sm:col-span-3">
              <span>Story Intro</span>
              <textarea
                rows={2}
                maxLength={600}
                value={editing.storyIntro}
                onChange={(e) => setEditing({ ...editing, storyIntro: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </label>
            <label className="flex flex-col gap-1 font-bold text-sky-200 sm:col-span-3">
              <span>Ending Text</span>
              <textarea
                rows={2}
                maxLength={600}
                value={editing.endingText}
                onChange={(e) => setEditing({ ...editing, endingText: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </label>
            <label className="flex items-center gap-2 font-bold text-cyan-200">
              <input
                type="checkbox"
                checked={editing.enabled}
                onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
                className="accent-cyan-400"
              />
              Visible in Island Select
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3.5 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-sky-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !editing.title.trim()}
              onClick={handleSave}
              className="gold-cta px-4 py-1.5 rounded-xl font-display font-bold text-xs text-[#131d33] flex items-center gap-1 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" /> Save Level
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {levels.map((lvl) => (
          <div
            key={lvl.id}
            className={`rounded-xl bg-[#071326] border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
              lvl.enabled ? 'border-sky-400/30' : 'border-slate-700 opacity-65'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span className="px-2 py-0.5 rounded bg-sky-500/25 text-cyan-200 text-[10px] font-black shrink-0">
                {lvl.code}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white truncate">{lvl.title}</div>
                <div className="text-[10px] text-sky-200/70 truncate">
                  {lvl.islandName} · {lvl.rewardCoins} coins · {lvl.rewardXp} XP
                  {lvl.isCustom ? ' · Custom' : ''}
                  {!lvl.enabled ? ' · Hidden' : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleToggle(lvl)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
              >
                {lvl.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setEditing({ ...lvl })}
                className="px-2.5 py-1 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 text-xs font-bold text-cyan-100"
              >
                Edit
              </button>
              {(lvl.isCustom || lvl.isOverride) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDelete(lvl)}
                  className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200"
                >
                  {DEFAULT_LEVEL_ID_SET.has(lvl.id) ? (
                    <RotateCcw className="w-3.5 h-3.5" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- KIOSK & COMMUNITY TAB ---------------- */
export function AdminKioskAndLinksTab({
  kioskItems,
  communityLinks,
  site,
  onSaved,
  onError,
}: CommonProps & {
  kioskItems: ManagedKioskItem[];
  communityLinks: CommunityLinkRecord[];
}) {
  const [editKiosk, setEditKiosk] = useState<ManagedKioskItem | null>(null);
  const [editLink, setEditLink] = useState<CommunityLinkRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const saveKiosk = async () => {
    if (!editKiosk) return;
    setBusy(true);
    try {
      await upsertKioskItem({
        itemId: editKiosk.itemId,
        name: editKiosk.name,
        description: editKiosk.description,
        priceMist: editKiosk.priceMist,
        priceSuiDisplay: editKiosk.priceSuiDisplay,
        cosmeticId: editKiosk.cosmeticId,
        sellerAddress: editKiosk.sellerAddress,
        enabled: editKiosk.enabled,
        sortOrder: editKiosk.sortOrder,
      });
      if (DEFAULT_KIOSK_ID_SET.has(editKiosk.itemId)) {
        await saveSiteConfig({
          ...site,
          hiddenKioskIds: toggleHiddenId(site.hiddenKioskIds, editKiosk.itemId, !editKiosk.enabled),
        });
      }
      setEditKiosk(null);
      await onSaved(`Saved Kiosk preview item "${editKiosk.name}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save Kiosk item.');
    } finally {
      setBusy(false);
    }
  };

  const saveLink = async () => {
    if (!editLink) return;
    setBusy(true);
    try {
      await upsertCommunityLink({
        id: editLink.id,
        label: editLink.label,
        handle: editLink.handle,
        sortOrder: editLink.sortOrder,
        enabled: editLink.enabled,
      });
      if (DEFAULT_LINK_ID_SET.has(editLink.id)) {
        await saveSiteConfig({
          ...site,
          hiddenLinkIds: toggleHiddenId(site.hiddenLinkIds, editLink.id, !editLink.enabled),
        });
      }
      setEditLink(null);
      await onSaved(`Saved community link "${editLink.label}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Community Hub Channels */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-white">Community Hub Channels</h3>
            <p className="text-xs text-sky-200/75">Shown when players click "Join the Lofi Community!".</p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditLink({
                id: `link-${Date.now().toString(36)}`,
                label: '',
                handle: '',
                sortOrder: communityLinks.length * 10 + 10,
                enabled: true,
                isCustom: true,
              })
            }
            className="px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 font-black text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Link
          </button>
        </div>

        {editLink && (
          <div className="rounded-xl bg-[#071326] border-2 border-cyan-400/50 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <input
              type="text"
              maxLength={48}
              placeholder="Channel Label (e.g. Telegram)"
              value={editLink.label}
              onChange={(e) => setEditLink({ ...editLink, label: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#0d2240] border border-sky-400/35 text-white"
            />
            <input
              type="text"
              maxLength={120}
              placeholder="Handle or URL"
              value={editLink.handle}
              onChange={(e) => setEditLink({ ...editLink, handle: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#0d2240] border border-sky-400/35 text-white"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditLink(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-sky-200 font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !editLink.label.trim() || !editLink.handle.trim()}
                onClick={saveLink}
                className="gold-cta px-3.5 py-1.5 rounded-lg font-display font-bold text-[#131d33]"
              >
                Save
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {communityLinks.map((link) => (
            <div
              key={link.id}
              className={`rounded-xl bg-[#071326] border p-3 flex items-center justify-between gap-2 ${
                link.enabled ? 'border-sky-400/35' : 'border-slate-700 opacity-65'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-cyan-300 truncate">{link.label}</div>
                <div className="text-[11px] font-mono-num text-sky-100/80 truncate">{link.handle}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditLink({ ...link })}
                  className="px-2 py-1 rounded bg-sky-500/25 text-[11px] font-bold text-cyan-100"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      if (DEFAULT_LINK_ID_SET.has(link.id)) {
                        await saveSiteConfig({
                          ...site,
                          hiddenLinkIds: toggleHiddenId(site.hiddenLinkIds, link.id, link.enabled),
                        });
                      } else {
                        await deleteCommunityLink(link.id);
                      }
                      await onSaved(
                        DEFAULT_LINK_ID_SET.has(link.id)
                          ? `${link.label} ${link.enabled ? 'hidden' : 'shown'}.`
                          : `Removed ${link.label}.`
                      );
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Failed to update link.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="p-1.5 rounded bg-rose-500/20 text-rose-200"
                >
                  {DEFAULT_LINK_ID_SET.has(link.id) ? (
                    link.enabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Kiosk Preview Items */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-white">Kiosk Preview Items</h3>
            <p className="text-xs text-sky-200/75">Shown in the Marketplace when Move Kiosk is in preview mode.</p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditKiosk({
                itemId: `preview-${Date.now().toString(36)}`,
                name: '',
                description: '',
                priceMist: '1000000000',
                priceSuiDisplay: '1.00 SUI',
                sellerAddress: '0x0000...kiosk_preview',
                source: 'catalog_preview',
                enabled: true,
                sortOrder: kioskItems.length * 10 + 10,
                isCustom: true,
              })
            }
            className="px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 font-black text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Preview Item
          </button>
        </div>

        {editKiosk && (
          <div className="rounded-xl bg-[#071326] border-2 border-cyan-400/50 p-3.5 space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                maxLength={80}
                placeholder="Item Name"
                value={editKiosk.name}
                onChange={(e) => setEditKiosk({ ...editKiosk, name: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0d2240] border border-sky-400/35 text-white"
              />
              <input
                type="text"
                maxLength={32}
                placeholder="Display Price (e.g. 2.50 SUI)"
                value={editKiosk.priceSuiDisplay}
                onChange={(e) => setEditKiosk({ ...editKiosk, priceSuiDisplay: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0d2240] border border-sky-400/35 text-white"
              />
              <textarea
                rows={2}
                maxLength={240}
                placeholder="Item description"
                value={editKiosk.description}
                onChange={(e) => setEditKiosk({ ...editKiosk, description: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#0d2240] border border-sky-400/35 text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditKiosk(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-sky-200 font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !editKiosk.name.trim()}
                onClick={saveKiosk}
                className="gold-cta px-3.5 py-1.5 rounded-lg font-display font-bold text-[#131d33]"
              >
                Save Item
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {kioskItems.map((item) => (
            <div
              key={item.itemId}
              className={`rounded-xl bg-[#071326] border p-3 flex items-center justify-between gap-2 ${
                item.enabled ? 'border-sky-400/35' : 'border-slate-700 opacity-65'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white truncate">{item.name}</div>
                <div className="text-[11px] font-mono-num text-cyan-300">{item.priceSuiDisplay}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditKiosk({ ...item })}
                  className="px-2 py-1 rounded bg-sky-500/25 text-[11px] font-bold text-cyan-100"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      if (DEFAULT_KIOSK_ID_SET.has(item.itemId)) {
                        await saveSiteConfig({
                          ...site,
                          hiddenKioskIds: toggleHiddenId(
                            site.hiddenKioskIds,
                            item.itemId,
                            item.enabled
                          ),
                        });
                      } else {
                        await deleteKioskItem(item.itemId);
                      }
                      await onSaved(
                        DEFAULT_KIOSK_ID_SET.has(item.itemId)
                          ? `${item.name} ${item.enabled ? 'hidden' : 'shown'}.`
                          : `Removed ${item.name}.`
                      );
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Failed to update item.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="p-1.5 rounded bg-rose-500/20 text-rose-200"
                >
                  {DEFAULT_KIOSK_ID_SET.has(item.itemId) ? (
                    item.enabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- LEADERBOARD MODERATION TAB ---------------- */
export function AdminLeaderboardTab({
  officialEntries,
  hiddenScores,
  onSaved,
  onError,
}: {
  officialEntries: AdminLeaderboardRecord[];
  hiddenScores: HiddenScoreRecord[];
  onSaved: (message: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [submitted, setSubmitted] = useState<LeaderboardEntry[]>([]);
  const [playerName, setPlayerName] = useState('');
  const [mode, setMode] = useState<'story' | 'rescue'>('story');
  const [score, setScore] = useState(2500);
  const [durationSec, setDurationSec] = useState(90);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/leaderboard')
      .then((r) => (r.ok ? r.json() : { entries: [] }))
      .then((d: { entries?: LeaderboardEntry[] }) => {
        setSubmitted(Array.isArray(d.entries) ? d.entries : []);
      })
      .catch(() => {});
  }, [hiddenScores]);

  const hiddenSet = new Set(hiddenScores.map((h) => h.scoreId));

  const addOfficial = async () => {
    if (!playerName.trim()) return;
    setBusy(true);
    try {
      await upsertLeaderboardRecord({
        id: `lb-${Date.now().toString(36)}`,
        playerName: playerName.trim().slice(0, 24),
        mode,
        levelId: mode === 'rescue' ? 'moonruins-1' : 'frostpeak-1',
        score,
        durationSec,
        coins: 150,
        authType: 'guest',
        verification: 'Offchain Verified',
      });
      setPlayerName('');
      await onSaved('Added official leaderboard entry.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add leaderboard entry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#071326] border border-sky-400/35 p-4 space-y-3 text-xs">
        <h3 className="font-display font-bold text-lg text-white">Add Featured / Official Entry</h3>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <input
            type="text"
            maxLength={24}
            placeholder="Player Name"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
          />
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value === 'rescue' ? 'rescue' : 'story')}
            className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
          >
            <option value="story">Story</option>
            <option value="rescue">Rescue</option>
          </select>
          <input
            type="number"
            min={0}
            value={score}
            onChange={(e) => setScore(Number(e.target.value) || 0)}
            placeholder="Score"
            className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white font-mono-num"
          />
          <input
            type="number"
            min={1}
            value={durationSec}
            onChange={(e) => setDurationSec(Number(e.target.value) || 60)}
            placeholder="Seconds"
            className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white font-mono-num"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={busy || !playerName.trim()}
            onClick={addOfficial}
            className="gold-cta px-4 py-1.5 rounded-xl font-display font-bold text-xs text-[#131d33] disabled:opacity-60"
          >
            Add Official Entry
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">
          Official Entries ({officialEntries.length})
        </h3>
        {officialEntries.length === 0 ? (
          <p className="text-xs text-sky-200/70">No featured entries added yet.</p>
        ) : (
          officialEntries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl bg-[#071326] border border-cyan-400/30 px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-bold text-white">{entry.playerName}</span>{' '}
                <span className="text-sky-200/70 uppercase">
                  · {entry.mode} · {entry.score} pts · {entry.durationSec}s
                </span>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await deleteLeaderboardRecord(entry.id);
                    await onSaved(`Removed ${entry.playerName}.`);
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'Delete failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">
          Player-Submitted Scores ({submitted.length})
        </h3>
        {submitted.length === 0 ? (
          <p className="text-xs text-sky-200/70">No player-submitted scores yet.</p>
        ) : (
          submitted.map((entry) => {
            const isHidden = hiddenSet.has(entry.id);
            return (
              <div
                key={entry.id}
                className={`rounded-xl bg-[#071326] border px-3.5 py-2 flex items-center justify-between gap-2 text-xs ${
                  isHidden ? 'border-slate-700 opacity-60' : 'border-sky-400/30'
                }`}
              >
                <div>
                  <span className="font-bold text-white">{entry.playerName}</span>{' '}
                  <span className="text-sky-200/70 uppercase">
                    · {entry.mode} · {entry.score} pts
                    {isHidden ? ' · Hidden' : ''}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      if (isHidden) {
                        await restoreSubmittedScore(entry.id);
                        await onSaved(`Restored ${entry.playerName}.`);
                      } else {
                        await hideSubmittedScore(entry.id, 'Hidden via Admin Console');
                        await onSaved(`Hidden ${entry.playerName} from public leaderboard.`);
                      }
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Moderation failed.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    isHidden
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'bg-rose-500/20 text-rose-200'
                  }`}
                >
                  {isHidden ? 'Restore' : 'Hide'}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ---------------- ADMINS TAB ---------------- */
export function AdminUsersTab({
  onSaved,
  onError,
}: {
  onSaved: (message: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    fetchAdminsList()
      .then(setAdmins)
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#071326] border border-sky-400/35 p-4 space-y-3 text-xs">
        <h3 className="font-display font-bold text-lg text-white flex items-center gap-2">
          <Shield className="w-4 h-4 text-cyan-300" /> Authorized Admins
        </h3>
        <p className="text-sky-200/75">
          Only Google-verified emails listed below can open this console or modify live game data.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="email"
            placeholder="teammate@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
          />
          <input
            type="text"
            maxLength={120}
            placeholder="Role note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0d2240] border border-sky-400/35 text-white"
          />
          <button
            type="button"
            disabled={busy || !email.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await addAdminUser(email, note);
                setEmail('');
                setNote('');
                load();
                await onSaved('Admin added.');
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to add admin.');
              } finally {
                setBusy(false);
              }
            }}
            className="gold-cta px-4 py-2 rounded-xl font-display font-bold text-[#131d33] disabled:opacity-60"
          >
            Add Admin Email
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="rounded-xl bg-[#071326] border border-amber-400/40 px-3.5 py-2.5 flex items-center justify-between text-xs">
          <div>
            <div className="font-bold text-white">{BOOTSTRAP_ADMIN_EMAIL}</div>
            <div className="text-[11px] text-amber-200">Primary Owner (Protected)</div>
          </div>
          <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-200 font-black text-[10px]">
            OWNER
          </span>
        </div>

        {admins
          .filter((a) => a.email.toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL)
          .map((adm) => (
            <div
              key={adm.email}
              className="rounded-xl bg-[#071326] border border-sky-400/30 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
            >
              <div>
                <div className="font-bold text-white">{adm.email}</div>
                {adm.note && <div className="text-[11px] text-sky-200/70">{adm.note}</div>}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await removeAdminUser(adm.email);
                    load();
                    await onSaved(`Removed admin ${adm.email}.`);
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'Failed to remove admin.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
      </div>
    </div>
  );
}
