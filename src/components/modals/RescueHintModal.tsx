import React, { useEffect } from 'react';
import { CheckCircle2, HelpCircle, Lightbulb, Lock, X } from 'lucide-react';
import { ObstacleHintStatus } from '../../services/rescue/rescueObstacleEngine';
import { soundFx } from '../../utils/audio';

interface RescueHintModalProps {
  open: boolean;
  hintStatus: ObstacleHintStatus | null;
  busy?: boolean;
  onRequestNextHint: (obstacleId: string) => Promise<void> | void;
  onClose: () => void;
}

export function RescueHintModal({
  open,
  hintStatus,
  busy = false,
  onRequestNextHint,
  onClose,
}: RescueHintModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open || !hintStatus) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rescue-hint-title"
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden p-5 gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <HelpCircle className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-cyan-200/85">
                3-Tier Progressive Hint System · Free
              </div>
              <h2
                id="rescue-hint-title"
                className="font-display font-bold text-xl text-white truncate"
              >
                {hintStatus.obstacleTitle}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              soundFx.click();
              onClose();
            }}
            aria-label="Close hints"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Body */}
        {hintStatus.resolved ? (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/45 p-4 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-100">
            <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
            <span>
              This obstacle is already resolved! Hints only stay active while a puzzle remains unsolved.
            </span>
          </div>
        ) : !hintStatus.unlocked ? (
          <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-4 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-amber-200 font-extrabold text-sm">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Hints Locked ({hintStatus.meaningfulAttempts} / {hintStatus.attemptsRequired}{' '}
                meaningful attempts)
              </span>
            </div>
            <p className="text-xs sm:text-sm text-sky-100/85 leading-relaxed">
              Try applying {hintStatus.attemptsRequired} different items on this obstacle first. Repeating the same wrong item does not unlock hints early.
            </p>
            <p className="text-[11px] text-cyan-200/80">
              Hints are completely free and never spend Coins, Hearts, Rescue Attempts, or Backpack items.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 overflow-y-auto min-h-0">
            <div className="text-xs font-bold text-cyan-200/85">
              Tier {hintStatus.revealedTier} of {hintStatus.maxTier} revealed · Free (0 Coins, 0 Attempts)
            </div>

            {hintStatus.revealedHints.length === 0 ? (
              <div className="rounded-xl bg-[#071326] border border-amber-300/40 p-3.5 text-xs sm:text-sm text-amber-100">
                Hints are unlocked! Tap <strong>Reveal Tier 1 Hint</strong> below when you want an Observation clue.
              </div>
            ) : (
              hintStatus.revealedHints.map((entry) => (
                <div
                  key={entry.tier}
                  className="rounded-xl bg-[#071326] border border-cyan-300/45 p-3.5 flex flex-col gap-1"
                >
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>
                      Tier {entry.tier} — {entry.label}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-white/95 leading-relaxed">
                    {entry.text}
                  </p>
                </div>
              ))
            )}
          </div>
        )}

        {/* Footer Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              soundFx.click();
              onClose();
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/35 text-xs sm:text-sm font-extrabold text-sky-100"
          >
            Close
          </button>

          {hintStatus.canRevealNext && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                soundFx.click();
                void onRequestNextHint(hintStatus.obstacleId);
              }}
              className="gold-cta min-h-[44px] px-5 py-2 rounded-xl font-display font-bold text-sm text-slate-950 flex items-center gap-2 whitespace-nowrap"
            >
              <Lightbulb className="w-4 h-4" />
              <span>
                {busy
                  ? 'Saving...'
                  : `Reveal Tier ${hintStatus.revealedTier + 1} Hint`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
