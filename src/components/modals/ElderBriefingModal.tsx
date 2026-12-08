import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Backpack, CheckCircle2, Heart, SkipForward, X } from 'lucide-react';
import { ELDER_BRIEFING_SLIDES, FROSTPEAK_RESCUE_AREAS } from '../../data/rescueNpcRegistry';
import { RescueNpcAssetMap } from '../../types/rescue';
import { soundFx } from '../../utils/audio';
import { RescueNpcPortrait } from '../common/RescueNpcPortrait';

interface ElderBriefingModalProps {
  open: boolean;
  rescueAttempts: number;
  npcAssets?: Partial<RescueNpcAssetMap>;
  onStartExpedition?: () => void;
  onOpenFieldKit?: () => void;
  onClose: () => void;
}

export function ElderBriefingModal({
  open,
  rescueAttempts,
  npcAssets,
  onStartExpedition,
  onOpenFieldKit,
  onClose,
}: ElderBriefingModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [briefingComplete, setBriefingComplete] = useState(false);

  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      setBriefingComplete(false);
    }
  }, [open]);

  // Isolated keyboard controls for Briefing (Escape to close, Enter for Next) without leaking Spacebar to gameplay
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Enter' && !briefingComplete) {
        e.preventDefault();
        e.stopPropagation();
        if (stepIndex < ELDER_BRIEFING_SLIDES.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          setBriefingComplete(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, stepIndex, briefingComplete, onClose]);

  if (!open) return null;

  const slide = ELDER_BRIEFING_SLIDES[stepIndex];
  const isLastSlide = stepIndex === ELDER_BRIEFING_SLIDES.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="elder-briefing-title"
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="navy-panel rounded-2xl max-w-2xl w-full p-5 sm:p-6 flex flex-col gap-4 max-h-[92vh] overflow-y-auto">
        {/* Top Row */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-bold text-cyan-200/85">
              Frostpeak Rescue Mode · {briefingComplete ? 'Briefing Complete' : `Step ${stepIndex + 1} of ${ELDER_BRIEFING_SLIDES.length}`}
            </div>
            <h2
              id="elder-briefing-title"
              className="font-display font-bold text-xl sm:text-2xl text-white mt-0.5"
            >
              {briefingComplete ? 'Ready at Blocked Mountain Pass' : slide.heading}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onClose();
            }}
            aria-label="Close briefing"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!briefingComplete ? (
          <>
            {/* Elder Dialogue Card */}
            <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-4 flex flex-col sm:flex-row items-start gap-4">
              <div className="flex items-center gap-3 sm:flex-col sm:items-center shrink-0">
                <RescueNpcPortrait
                  npcId="village_elder"
                  assetAvailable={Boolean(npcAssets?.village_elder)}
                  size="lg"
                />
                <div className="text-left sm:text-center">
                  <div className="text-xs font-extrabold text-amber-200">{slide.speaker}</div>
                  <div className="text-[11px] text-sky-200/70">
                    {npcAssets?.village_elder ? 'Sprite Loaded' : 'Awaiting Original PNG'}
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-2.5">
                <p className="text-sm sm:text-[15px] text-white font-semibold leading-relaxed">
                  &ldquo;{slide.body}&rdquo;
                </p>
                <p className="text-xs text-sky-200/85 leading-relaxed pt-2 border-t border-sky-400/20">
                  {slide.detailNote}
                </p>
              </div>
            </div>

            {/* Step Indicator + Separated Briefing Controls (Next / Back / Skip) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs font-mono-num text-sky-200/85">
                <Heart className="w-4 h-4 text-rose-400 fill-rose-400 shrink-0" />
                <span>3 Hearts per mission · {rescueAttempts} Rescue Attempts active</span>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {stepIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      setStepIndex((i) => Math.max(0, i - 1));
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/35 text-xs font-extrabold text-sky-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setBriefingComplete(true);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#071326] hover:bg-slate-800 border border-sky-400/40 text-xs font-extrabold text-sky-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Skip
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    if (isLastSlide) {
                      setBriefingComplete(true);
                    } else {
                      setStepIndex((i) => i + 1);
                    }
                  }}
                  className="gold-cta min-h-[40px] px-5 py-2 rounded-xl font-display font-bold text-sm text-slate-950 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <span>{isLastSlide ? 'Finish Briefing' : 'Next'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Briefing Completed Summary */}
            <div className="rounded-xl bg-[#071326] border border-emerald-400/45 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-sky-100 leading-relaxed">
                <div className="font-extrabold text-emerald-200">
                  Village Elder Briefing Complete · Area 1: {FROSTPEAK_RESCUE_AREAS[0].title}
                </div>
                <p className="mt-1 text-xs text-sky-200/85">
                  Your {rescueAttempts} Rescue Attempt(s) remain safely saved on the server—viewing or skipping the Elder briefing does not deduct attempts or Hearts.
                </p>
                <p className="mt-2 text-xs text-amber-200/90">
                  Phase 4 Field Kit Ready: Inspect Frostpeak clues, manage your 5-slot Backpack, drop/recover items, and combine tools before Phase 5–6 obstacles and evacuation launch.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setStepIndex(0);
                  setBriefingComplete(false);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/35 text-xs font-extrabold text-sky-100 whitespace-nowrap shrink-0"
              >
                Replay Briefing
              </button>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onClose();
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/35 text-xs font-extrabold text-sky-100 whitespace-nowrap shrink-0"
                >
                  Return to Event
                </button>
                {onOpenFieldKit && !onStartExpedition && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      onClose();
                      onOpenFieldKit();
                    }}
                    className="gold-cta min-h-[40px] px-5 py-2 rounded-xl font-display font-bold text-sm text-slate-950 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Backpack className="w-4 h-4" />
                    <span>Open Field Kit</span>
                  </button>
                )}
                {onStartExpedition && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      onClose();
                      onStartExpedition();
                    }}
                    className="gold-cta min-h-[40px] px-5 py-2 rounded-xl font-display font-bold text-sm text-slate-950 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Backpack className="w-4 h-4" />
                    <span>Enter Blocked Mountain Pass</span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
