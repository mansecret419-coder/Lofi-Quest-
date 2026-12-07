import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, BookOpen, CheckCircle2, PackagePlus, ShieldAlert, X } from 'lucide-react';
import { getRescueItemDef, InspectableWorldObject } from '../../data/rescueItems';
import {
  RESCUE_MAX_BACKPACK_SLOTS,
  RescueBackpackSlot,
  RescueDroppedItem,
} from '../../types/rescue';
import { soundFx } from '../../utils/audio';
import { RescueItemArtwork } from '../common/RescueItemArtwork';

export type InspectModalTarget =
  | {
      kind: 'world';
      object: InspectableWorldObject;
      clueRecorded: boolean;
    }
  | {
      kind: 'drop';
      drop: RescueDroppedItem;
    };

interface InspectObjectModalProps {
  target: InspectModalTarget | null;
  backpack: RescueBackpackSlot[];
  busy?: boolean;
  onCollect: (replaceSlotIndex?: number) => Promise<void> | void;
  onClose: () => void;
}

export function InspectObjectModal({
  target,
  backpack,
  busy = false,
  onCollect,
  onClose,
}: InspectObjectModalProps) {
  const [replacingMode, setReplacingMode] = useState(false);

  useEffect(() => {
    setReplacingMode(false);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [target, onClose]);

  if (!target) return null;

  const isWorld = target.kind === 'world';
  const collectible = isWorld ? target.object.collectible : true;
  const itemId = isWorld ? target.object.itemId : target.drop.itemId;
  const itemDef = itemId ? getRescueItemDef(itemId) : undefined;
  const title = isWorld ? target.object.title : target.drop.name;
  const artworkKey = isWorld
    ? target.object.artworkKey
    : itemDef?.artworkKey || 'pickaxe';
  const description = isWorld
    ? target.object.inspectText
    : itemDef?.description || 'Dropped supply waiting at its saved world location.';
  const subClue = isWorld
    ? itemDef?.inspectClue || null
    : `Recovering from ${target.drop.area.replace(/_/g, ' ')} at (${target.drop.x}, ${target.drop.y}).`;

  const canStackInExisting = Boolean(
    itemDef?.stackable && backpack.some((s) => s.itemId === itemDef.id && s.quantity < 99)
  );
  const backpackFull = backpack.length >= RESCUE_MAX_BACKPACK_SLOTS && !canStackInExisting;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspect-object-title"
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-cyan-200/85">
              {isWorld
                ? target.object.categoryLabel
                : `Dropped World Item · (${target.drop.x}, ${target.drop.y})`}
            </div>
            <h2
              id="inspect-object-title"
              className="font-display font-bold text-xl sm:text-2xl text-white mt-0.5"
            >
              {title}
            </h2>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              soundFx.click();
              onClose();
            }}
            aria-label="Close inspection"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Artwork + Clues Card */}
        <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-4 flex flex-col sm:flex-row items-center sm:items-start gap-4">
          <div className="w-20 h-20 rounded-2xl bg-[#0d274d] border border-cyan-300/40 flex items-center justify-center shrink-0">
            <RescueItemArtwork artworkKey={artworkKey} className="w-14 h-14" />
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-2 text-left">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
              <span
                className={`px-2 py-0.5 rounded ${
                  collectible
                    ? 'bg-emerald-400/20 text-emerald-200'
                    : 'bg-slate-700 text-sky-200'
                }`}
              >
                {collectible ? 'Collectible Item' : 'Not Collectible'}
              </span>
              {itemDef && (
                <span className="px-2 py-0.5 rounded bg-sky-500/20 text-cyan-200">
                  {itemDef.reusable ? 'Reusable Tool' : 'Consumable Only When Needed'}
                </span>
              )}
              {itemDef?.essential && (
                <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-200">
                  Essential Item
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-white/95 leading-relaxed">{description}</p>
            {subClue && (
              <p className="text-xs text-sky-200/80 leading-relaxed border-t border-sky-400/20 pt-2">
                {subClue}
              </p>
            )}
          </div>
        </div>

        {/* Journal clue notice when an environmental clue exists */}
        {isWorld && target.object.clueEntry && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-300/45 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-bold text-amber-100">
            <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              {target.clueRecorded
                ? `Clue saved to your Journal: "${target.object.clueEntry.title}" (0 Backpack slots used).`
                : `Clue already saved in your Journal: "${target.object.clueEntry.title}".`}
            </span>
          </div>
        )}

        {/* Full-Backpack Replace Flow */}
        {collectible && backpackFull && replacingMode && (
          <div className="rounded-xl bg-[#071326] border border-amber-300/55 p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-200">
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span>
                Tap a slot to replace it (the replaced item drops safely at your saved coordinates):
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {backpack.map((slot, idx) => {
                const slotDef = getRescueItemDef(slot.itemId);
                return (
                  <button
                    key={`${slot.itemId}-${idx}`}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      soundFx.click();
                      void onCollect(idx);
                    }}
                    className="min-h-[48px] rounded-xl bg-[#0e264a] hover:bg-[#143463] border border-sky-400/45 px-3 py-2 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <RescueItemArtwork
                        artworkKey={slotDef?.artworkKey || 'pickaxe'}
                        className="w-8 h-8 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          Slot {idx + 1}: {slot.name}
                          {slot.quantity > 1 ? ` x${slot.quantity}` : ''}
                        </div>
                        <div className="text-[11px] text-sky-200/75">
                          {slotDef?.essential ? 'Essential · Drops safely on ground' : 'Drops at current location'}
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-[11px] shrink-0">
                      Replace
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Full-Backpack Notice before tapping Replace */}
        {collectible && backpackFull && !replacingMode && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-300/50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-100">
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              Your Backpack is full ({RESCUE_MAX_BACKPACK_SLOTS} / {RESCUE_MAX_BACKPACK_SLOTS} slots). You can replace an existing item—leaving the replaced item at this location—or leave this item here.
            </span>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              soundFx.click();
              onClose();
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/35 text-xs sm:text-sm font-extrabold text-sky-100 whitespace-nowrap"
          >
            {collectible ? 'Leave Item' : 'Close'}
          </button>

          {collectible && !backpackFull && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                soundFx.coin();
                void onCollect();
              }}
              className="gold-cta min-h-[44px] px-5 py-2 rounded-xl font-display font-bold text-sm sm:text-base text-slate-950 flex items-center gap-2 whitespace-nowrap"
            >
              <PackagePlus className="w-4 h-4" />
              <span>{busy ? 'Saving...' : 'Collect Item'}</span>
            </button>
          )}

          {collectible && backpackFull && !replacingMode && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                soundFx.click();
                setReplacingMode(true);
              }}
              className="gold-cta min-h-[44px] px-5 py-2 rounded-xl font-display font-bold text-sm sm:text-base text-slate-950 flex items-center gap-2 whitespace-nowrap"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>Replace an Item</span>
            </button>
          )}

          {!collectible && (
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onClose();
              }}
              className="gold-cta min-h-[44px] px-5 py-2 rounded-xl font-display font-bold text-sm text-slate-950 flex items-center gap-2 whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Done Inspecting</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
