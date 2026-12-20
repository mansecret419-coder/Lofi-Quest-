import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Backpack,
  BookOpen,
  FlaskConical,
  X,
} from 'lucide-react';
import { getRescueItemDef } from '../../data/rescueItems';
import { RESCUE_MAX_BACKPACK_SLOTS, RescueBackpackSlot } from '../../types/rescue';
import { soundFx } from '../../utils/audio';
import { RescueItemArtwork } from '../common/RescueItemArtwork';

interface RescueBackpackBarProps {
  backpack: RescueBackpackSlot[];
  journalCount: number;
  selectedSlotIndex: number | null;
  busy?: boolean;
  combineFeedback?: { ok: boolean; text: string } | null;
  onSelectSlot: (slotIndex: number | null) => void;
  onDropSlot: (slotIndex: number) => Promise<void> | void;
  onCombineSlots: (slotA: number, slotB: number) => Promise<void> | void;
  onDropItemOnObstacle?: (obstacleId: string, slotIndex: number) => void;
  onDropAtClientPoint?: (clientX: number, clientY: number, slotIndex: number) => void;
  onDragItemChange?: (slotIndex: number | null) => void;
  onOpenJournal: () => void;
  onClearFeedback?: () => void;
}

export function RescueBackpackBar({
  backpack,
  journalCount,
  selectedSlotIndex,
  busy = false,
  combineFeedback,
  onSelectSlot,
  onDropSlot,
  onCombineSlots,
  onDropItemOnObstacle,
  onDropAtClientPoint,
  onDragItemChange,
  onOpenJournal,
  onClearFeedback,
}: RescueBackpackBarProps) {
  const [combineMode, setCombineMode] = useState(false);
  const [combinePair, setCombinePair] = useState<[number | null, number | null]>([null, null]);
  const suppressNextClickRef = useRef(false);
  const [dragState, setDragState] = useState<{
    pointerId: number;
    sourceIndex: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    activeDrag: boolean;
  } | null>(null);
  const dragStateRef = useRef(dragState);
  dragStateRef.current = dragState;
  const dragCallbacksRef = useRef({
    onDragItemChange,
    onDropAtClientPoint,
    onDropItemOnObstacle,
  });
  dragCallbacksRef.current = {
    onDragItemChange,
    onDropAtClientPoint,
    onDropItemOnObstacle,
  };
  const activePointerId = dragState?.pointerId ?? null;

  // Prune stale slot indices if backpack shrank after combine or drop
  useEffect(() => {
    setCombinePair(([a, b]) => [
      a !== null && a < backpack.length ? a : null,
      b !== null && b < backpack.length ? b : null,
    ]);
    if (selectedSlotIndex !== null && selectedSlotIndex >= backpack.length) {
      onSelectSlot(null);
    }
  }, [backpack.length, selectedSlotIndex, onSelectSlot]);

  // Unified pointer drag support isolated per pointerId (attaches once per drag gesture)
  useEffect(() => {
    if (activePointerId === null) return;

    const handleMove = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      setDragState((prev) => {
        if (!prev || prev.pointerId !== activePointerId) return prev;
        const dist = Math.hypot(e.clientX - prev.startX, e.clientY - prev.startY);
        const nowActive = prev.activeDrag || dist > 10;
        if (nowActive && !prev.activeDrag) {
          dragCallbacksRef.current.onDragItemChange?.(prev.sourceIndex);
        }
        const next = { ...prev, x: e.clientX, y: e.clientY, activeDrag: nowActive };
        dragStateRef.current = next;
        return next;
      });
    };

    const handleUp = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      const latest = dragStateRef.current;
      const cbs = dragCallbacksRef.current;
      if (latest && latest.activeDrag) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
        const targetEl = document.elementFromPoint(e.clientX, e.clientY);
        const combineZone = targetEl?.closest?.('[data-combine-zone]') as HTMLElement | null;
        const obstacleEl = targetEl?.closest?.('[data-obstacle-id]') as HTMLElement | null;

        if (combineZone?.dataset?.combineZone === 'A' || combineZone?.dataset?.combineZone === 'B') {
          const which = combineZone.dataset.combineZone;
          const src = latest.sourceIndex;
          setCombinePair(([curA, curB]) => {
            if (which === 'A') {
              return [src, curB === src ? null : curB];
            }
            return [curA === src ? null : curA, src];
          });
          soundFx.click();
        } else if (obstacleEl?.dataset?.obstacleId && cbs.onDropItemOnObstacle) {
          cbs.onDropItemOnObstacle(obstacleEl.dataset.obstacleId, latest.sourceIndex);
        } else if (cbs.onDropAtClientPoint) {
          cbs.onDropAtClientPoint(e.clientX, e.clientY, latest.sourceIndex);
        }
      }
      cbs.onDragItemChange?.(null);
      dragStateRef.current = null;
      setDragState(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [activePointerId]);

  const handleSlotTap = (idx: number) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (busy || idx >= backpack.length) return;
    soundFx.click();
    onClearFeedback?.();

    if (combineMode) {
      const [a, b] = combinePair;
      if (a === idx) {
        setCombinePair([null, b]);
        return;
      }
      if (b === idx) {
        setCombinePair([a, null]);
        return;
      }
      if (a === null) {
        setCombinePair([idx, b]);
        return;
      }
      if (b === null) {
        setCombinePair([a, idx]);
        return;
      }
      setCombinePair([a, idx]);
      return;
    }

    onSelectSlot(selectedSlotIndex === idx ? null : idx);
  };

  const toggleCombineMode = () => {
    soundFx.click();
    onClearFeedback?.();
    if (!combineMode) {
      // Pre-fill Combine Slot A with currently selected slot if available
      setCombinePair([selectedSlotIndex !== null && selectedSlotIndex < backpack.length ? selectedSlotIndex : null, null]);
      setCombineMode(true);
    } else {
      setCombineMode(false);
      setCombinePair([null, null]);
    }
  };

  const selectedSlot =
    selectedSlotIndex !== null && selectedSlotIndex < backpack.length
      ? backpack[selectedSlotIndex]
      : null;
  const selectedDef = selectedSlot ? getRescueItemDef(selectedSlot.itemId) : undefined;

  return (
    <section
      aria-label="5-Slot Rescue Backpack and Combine Bar"
      className="navy-panel rounded-xl sm:rounded-2xl p-2 sm:p-2.5 flex flex-col gap-1.5 sm:gap-2 select-none"
    >
      {/* Top Bar: Backpack Capacity, Journal Button, Combine Mode Button */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Backpack className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="font-display font-bold text-xs sm:text-sm text-white">
            Backpack ({backpack.length} / {RESCUE_MAX_BACKPACK_SLOTS})
          </span>
          <span className="hidden lg:inline text-[11px] text-sky-200/75">
            Tap items to inspect/drop or use Combine
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={busy || backpack.length < 2}
            onClick={toggleCombineMode}
            className={`min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-extrabold border flex items-center gap-1 whitespace-nowrap touch-manipulation ${
              combineMode
                ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                : 'bg-[#071326] disabled:opacity-45 text-cyan-200 border-cyan-300/45'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>{combineMode ? 'Combine Active' : 'Combine'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenJournal();
            }}
            className="min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3 py-1 rounded-xl bg-[#071326] hover:bg-[#0d2244] border border-amber-300/50 text-[11px] sm:text-xs font-extrabold text-amber-200 flex items-center gap-1 whitespace-nowrap touch-manipulation"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Journal ({journalCount})</span>
          </button>
        </div>
      </div>

      {/* Combine Tray (Tap-to-select OR pointer drag into Slot A / Slot B) */}
      {combineMode && (
        <div className="rounded-xl bg-[#071326] border border-emerald-400/45 p-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            {(['A', 'B'] as const).map((label, slotPos) => {
              const slotIdx = combinePair[slotPos];
              const item = slotIdx !== null ? backpack[slotIdx] : null;
              const def = item ? getRescueItemDef(item.itemId) : undefined;
              return (
                <button
                  key={label}
                  type="button"
                  data-combine-zone={label}
                  onClick={() => {
                    soundFx.click();
                    setCombinePair((prev) =>
                      label === 'A' ? [null, prev[1]] : [prev[0], null]
                    );
                  }}
                  className={`min-h-[48px] min-w-[128px] px-2.5 py-1.5 rounded-xl border-2 border-dashed flex items-center gap-2 text-left ${
                    item
                      ? 'bg-[#0e264a] border-emerald-300 text-white'
                      : 'bg-slate-900/70 border-sky-400/40 text-sky-200/75'
                  }`}
                >
                  {item ? (
                    <>
                      <RescueItemArtwork
                        artworkKey={def?.artworkKey || 'pickaxe'}
                        className="w-7 h-7 shrink-0"
                      />
                      <span className="text-xs font-extrabold truncate max-w-[92px]">
                        {def?.shortLabel || item.name}
                      </span>
                    </>
                  ) : (
                    <span className="text-[11px] font-bold">
                      Tap or Drag Item {label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setCombinePair([null, null]);
                onClearFeedback?.();
              }}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 text-sky-200 text-xs font-bold flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              disabled={busy || combinePair[0] === null || combinePair[1] === null}
              onClick={() => {
                if (combinePair[0] === null || combinePair[1] === null) return;
                soundFx.click();
                void onCombineSlots(combinePair[0], combinePair[1]);
              }}
              className="gold-cta disabled:opacity-45 min-h-[40px] px-4 py-1.5 rounded-xl font-display font-bold text-xs sm:text-sm text-slate-950 whitespace-nowrap"
            >
              Combine Items
            </button>
          </div>
        </div>
      )}

      {/* Combine Feedback Banner */}
      {combineFeedback && (
        <div
          className={`rounded-xl px-3 py-2 text-xs font-bold border ${
            combineFeedback.ok
              ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
              : 'bg-amber-500/15 border-amber-300/50 text-amber-100'
          }`}
        >
          {combineFeedback.text}
        </div>
      )}

      {/* Fixed 5-Slot Grid */}
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: RESCUE_MAX_BACKPACK_SLOTS }).map((_, idx) => {
          const slot = backpack[idx];
          const def = slot ? getRescueItemDef(slot.itemId) : undefined;
          const isSelected = selectedSlotIndex === idx;
          const inCombineA = combineMode && combinePair[0] === idx;
          const inCombineB = combineMode && combinePair[1] === idx;

          return (
            <button
              key={idx}
              type="button"
              disabled={!slot || busy}
              onPointerDown={(e) => {
                if (!slot || busy || e.button > 0) return;
                setDragState({
                  pointerId: e.pointerId,
                  sourceIndex: idx,
                  startX: e.clientX,
                  startY: e.clientY,
                  x: e.clientX,
                  y: e.clientY,
                  activeDrag: false,
                });
              }}
              onClick={() => handleSlotTap(idx)}
              className={`min-h-[50px] sm:min-h-[60px] rounded-xl p-1 sm:p-1.5 border-2 flex flex-col items-center justify-center gap-0.5 sm:gap-1 relative transition-colors touch-none ${
                !slot
                  ? 'bg-[#061020]/80 border-sky-400/20 text-sky-200/35'
                  : inCombineA || inCombineB
                  ? 'bg-emerald-950/60 border-emerald-300 text-white'
                  : isSelected
                  ? 'bg-[#123160] border-amber-300 text-white'
                  : 'bg-[#081730] border-sky-400/45 text-white'
              }`}
            >
              <span className="absolute top-1 left-1.5 text-[9px] font-mono-num font-bold text-sky-200/60">
                {idx + 1}
              </span>
              {(inCombineA || inCombineB) && (
                <span className="absolute top-1 right-1 px-1 rounded bg-emerald-400 text-slate-950 text-[9px] font-black">
                  {inCombineA ? 'A' : 'B'}
                </span>
              )}

              {slot ? (
                <>
                  <RescueItemArtwork
                    artworkKey={def?.artworkKey || 'pickaxe'}
                    className="w-8 h-8"
                  />
                  <span className="text-[10px] font-extrabold leading-tight truncate max-w-full px-0.5">
                    {def?.shortLabel || slot.name}
                    {slot.quantity > 1 ? ` x${slot.quantity}` : ''}
                  </span>
                </>
              ) : (
                <span className="text-[10px] font-bold">Empty</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Slot Detail & Touch Drop Strip (compact for mobile landscape visibility) */}
      {selectedSlot && selectedDef && !combineMode && (
        <div className="rounded-xl bg-[#071326] border border-sky-400/35 px-2.5 py-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 flex items-center gap-2">
            <span className="text-xs font-extrabold text-white truncate">
              {selectedSlot.name}
            </span>
            <span className="hidden sm:inline text-[10px] font-black px-1.5 py-0.5 rounded bg-sky-500/20 text-cyan-200 shrink-0">
              {selectedDef.reusable ? 'Reusable Tool' : 'Consumable'}
            </span>
            <p className="hidden md:block text-[11px] text-sky-200/80 truncate">
              {selectedDef.inspectClue}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {backpack.length >= 2 && (
              <button
                type="button"
                disabled={busy}
                onClick={toggleCombineMode}
                className="min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-300/50 text-[11px] sm:text-xs font-extrabold text-emerald-200 flex items-center gap-1 whitespace-nowrap touch-manipulation"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Combine</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (selectedSlotIndex === null) return;
                soundFx.click();
                void onDropSlot(selectedSlotIndex);
              }}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-300/50 text-[11px] sm:text-xs font-extrabold text-rose-100 flex items-center gap-1 whitespace-nowrap touch-manipulation"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>Drop Here</span>
            </button>
          </div>
        </div>
      )}

      {/* Pointer Drag Ghost for Touch / Desktop Drag-onto-Obstacle & Combine */}
      {dragState && dragState.activeDrag && backpack[dragState.sourceIndex] && (
        <div
          style={{ left: dragState.x - 24, top: dragState.y - 24 }}
          className="fixed z-50 pointer-events-none w-12 h-12 rounded-xl bg-[#0e264a]/95 border-2 border-cyan-300 flex items-center justify-center shadow-xl"
        >
          <RescueItemArtwork
            artworkKey={
              getRescueItemDef(backpack[dragState.sourceIndex].itemId)?.artworkKey || 'pickaxe'
            }
            className="w-8 h-8"
          />
        </div>
      )}
    </section>
  );
}
