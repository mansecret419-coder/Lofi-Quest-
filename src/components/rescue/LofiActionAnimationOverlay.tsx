import React, { useEffect, useRef, useState } from 'react';
import { FastForward, X } from 'lucide-react';
import { getRescueItemDef } from '../../data/rescueItems';
import {
  LofiInteractionAnimationType,
  RescueObstacleDef,
} from '../../data/rescueObstacles';
import { LofiPoseKey } from '../../utils/lofiSprites';
import { LofiCharacter } from '../common/LofiArtwork';
import { RescueItemArtwork } from '../common/RescueItemArtwork';
import { RescueObstacleArtwork } from '../common/RescueObstacleArtwork';

export interface ActiveLofiAnimation {
  obstacle: RescueObstacleDef;
  slotIndex: number;
  itemId: string;
  itemName: string;
  animationType: LofiInteractionAnimationType;
  durationMs: number;
  label: string;
}

interface LofiActionAnimationOverlayProps {
  action: ActiveLofiAnimation | null;
  scarfColor?: string;
  onComplete: (action: ActiveLofiAnimation) => void;
  onCancel: () => void;
}

function getStagePose(
  animType: LofiInteractionAnimationType,
  stage: 0 | 1 | 2
): { pose: LofiPoseKey; motionClass: string } {
  switch (animType) {
    case 'examine':
      if (stage === 0) return { pose: 'front', motionClass: 'translate-x-0 scale-100' };
      if (stage === 1) return { pose: 'side', motionClass: 'translate-x-2 rotate-3 scale-105' };
      return { pose: 'celebrate', motionClass: '-translate-y-1 scale-105' };

    case 'use_tool':
      if (stage === 0) return { pose: 'side', motionClass: '-translate-x-2 -rotate-6' };
      if (stage === 1) return { pose: 'side', motionClass: 'translate-x-4 rotate-6 scale-105' };
      return { pose: 'celebrate', motionClass: '-translate-y-1 scale-105' };

    case 'push_move':
      if (stage === 0) return { pose: 'side', motionClass: '-translate-x-3 rotate-2' };
      if (stage === 1) return { pose: 'side', motionClass: 'translate-x-6 scale-x-105' };
      return { pose: 'celebrate', motionClass: 'translate-x-4 -translate-y-1' };

    case 'repair_mechanism':
      if (stage === 0) return { pose: 'back', motionClass: '-rotate-3' };
      if (stage === 1) return { pose: 'side', motionClass: 'translate-x-2 rotate-3 scale-105' };
      return { pose: 'celebrate', motionClass: '-translate-y-1 scale-105' };

    case 'build_assemble':
      if (stage === 0) return { pose: 'side', motionClass: '-translate-x-2' };
      if (stage === 1) return { pose: 'back', motionClass: '-translate-y-2 scale-105' };
      return { pose: 'celebrate', motionClass: '-translate-y-1 scale-105' };

    case 'assist':
      if (stage === 0) return { pose: 'front', motionClass: '-translate-x-1' };
      if (stage === 1) return { pose: 'side', motionClass: 'translate-x-3 rotate-2' };
      return { pose: 'celebrate', motionClass: '-translate-y-1 scale-105' };
  }
}

export function LofiActionAnimationOverlay({
  action,
  scarfColor,
  onComplete,
  onCancel,
}: LofiActionAnimationOverlayProps) {
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const completedRef = useRef(false);

  useEffect(() => {
    completedRef.current = false;
    if (!action) {
      setStage(0);
      return;
    }

    setStage(0);
    const total = Math.max(550, action.durationMs);
    const t1 = window.setTimeout(() => setStage(1), Math.round(total * 0.3));
    const t2 = window.setTimeout(() => setStage(2), Math.round(total * 0.7));
    const tDone = window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      onComplete(action);
    }, total);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(tDone);
    };
  }, [action, onComplete]);

  if (!action) return null;

  const handleFinishNow = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete(action);
  };

  const itemDef = getRescueItemDef(action.itemId);
  const { pose, motionClass } = getStagePose(action.animationType, stage);
  const obstacleResolvedVisual = stage >= 2;

  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-30 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3"
    >
      <div className="navy-panel rounded-2xl max-w-md w-full p-4 flex flex-col gap-3 shadow-2xl border-cyan-300/60">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-cyan-200 uppercase tracking-wider">
            Camera Focus · {action.obstacle.title}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleFinishNow}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-sky-500/20 border border-cyan-300/40 text-[11px] font-extrabold text-cyan-100 flex items-center gap-1"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>Finish</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel interaction"
              className="min-w-[34px] min-h-[34px] rounded-lg bg-slate-800 border border-rose-400/45 text-rose-200 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Expressive Sprite Stage */}
        <div className="rounded-xl bg-gradient-to-b from-[#0c2345] to-[#071326] border border-sky-400/35 px-4 py-3 flex items-center justify-around gap-3 overflow-hidden">
          <div className={`transition-transform duration-200 ${motionClass} flex items-center gap-1`}>
            <LofiCharacter
              pose={pose}
              scarfColor={scarfColor}
              className="w-16 h-20 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
            />
            <div
              className={`transition-transform duration-200 ${
                stage === 1 ? 'scale-125 -rotate-12' : 'scale-100'
              }`}
            >
              <RescueItemArtwork
                artworkKey={itemDef?.artworkKey || 'pickaxe'}
                className="w-9 h-9"
              />
            </div>
          </div>

          <div
            className={`transition-all duration-300 flex flex-col items-center gap-1 ${
              obstacleResolvedVisual ? 'scale-110' : stage === 1 ? 'translate-x-1' : 'scale-100'
            }`}
          >
            <RescueObstacleArtwork
              artworkKey={action.obstacle.artworkKey}
              resolved={obstacleResolvedVisual}
              className="w-14 h-14"
            />
            <span className="text-[10px] font-black text-amber-200">
              {obstacleResolvedVisual ? 'Resolved!' : 'Applying...'}
            </span>
          </div>
        </div>

        <p className="text-xs sm:text-sm font-bold text-white text-center">{action.label}</p>
      </div>
    </div>
  );
}
