import React, { useState } from 'react';
import { getRescueNpcEntry } from '../../data/rescueNpcRegistry';
import { RescueNpcId } from '../../types/rescue';

interface RescueNpcPortraitProps {
  npcId: RescueNpcId;
  assetAvailable?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<RescueNpcPortraitProps['size']>, string> = {
  sm: 'w-11 h-11 text-xs',
  md: 'w-14 h-14 text-sm',
  lg: 'w-20 h-20 text-lg',
};

/**
 * Renders the Founder's original PNG sprite when present in `public/assets/rescue-npcs/`.
 * When awaiting upload, renders a clean non-character typographic crest so no replacement
 * character art is generated and no broken image frames or 404 console errors appear.
 */
export function RescueNpcPortrait({
  npcId,
  assetAvailable = false,
  size = 'md',
  className = '',
}: RescueNpcPortraitProps) {
  const entry = getRescueNpcEntry(npcId);
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = assetAvailable && !imgFailed;

  if (showImage) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} rounded-xl bg-[#071326] border border-sky-400/40 overflow-hidden flex items-center justify-center shrink-0 ${className}`}
      >
        <img
          src={entry.expectedPublicPath}
          alt={entry.displayName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain select-none pointer-events-none"
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={`${entry.displayName} — awaiting original PNG asset`}
      title={entry.assetPolicyNote}
      className={`${SIZE_CLASSES[size]} rounded-xl bg-gradient-to-b from-[#0e264a] to-[#071326] border border-sky-400/40 flex flex-col items-center justify-center shrink-0 text-center select-none ${className}`}
    >
      <span className="font-display font-bold text-cyan-200 leading-none tracking-wide">
        {entry.monogram}
      </span>
      <span className="text-[8px] font-bold text-sky-200/70 leading-none mt-1">
        PNG
      </span>
    </div>
  );
}
