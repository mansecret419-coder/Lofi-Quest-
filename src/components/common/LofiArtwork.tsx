import React, { useEffect, useState } from 'react';
import {
  CLASSIC_SCARF_COLOR,
  LOFI_UI_ASSET_URLS,
  LofiPoseKey,
  getRecoloredLofiDataUrl,
} from '../../utils/lofiSprites';

export function SuiDropletIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 76" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="suiDropGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6be5ff" />
          <stop offset="55%" stopColor="#26a9f2" />
          <stop offset="100%" stopColor="#0e66c7" />
        </linearGradient>
      </defs>
      <path
        d="M32 4 C32 4 56 32 56 49 C56 63 45 72 32 72 C19 72 8 63 8 49 C8 32 32 4 32 4 Z"
        fill="url(#suiDropGrad)"
        stroke="#0a1933"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      <path
        d="M23 39 C26 36 33 38 38 44 C42 48 45 53 41 59 C36 65 24 64 19 57 C17 53 19 44 23 39 Z"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M25 22 C21 28 17 34 16 40"
        fill="none"
        stroke="#c9f7ff"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function GoldCoinIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#f59e0b" stroke="#2c1905" strokeWidth="3.5" />
      <circle cx="24" cy="24" r="15" fill="#fde047" stroke="#b45309" strokeWidth="2" />
      <path
        d="M24 13 V35 M19 18.5 C19 16 29 16 29 19 C29 22 19 22 19 26.5 C19 30 29 30 29 27"
        fill="none"
        stroke="#92400e"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HeartIcon({ filled = true, className = 'w-6 h-6' }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 48 44" className={className} aria-hidden="true">
      <path
        d="M24 40 C24 40 5 28 5 14.5 C5 8 10 3.5 16 3.5 C19.8 3.5 22.8 5.6 24 8.5 C25.2 5.6 28.2 3.5 32 3.5 C38 3.5 43 8 43 14.5 C43 28 24 40 24 40 Z"
        fill={filled ? '#ef4444' : '#334155'}
        stroke="#0f172a"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {filled && (
        <path
          d="M12 12 C12 9.5 14.5 8 17 8.5"
          fill="none"
          stroke="#fecaca"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function LofiWordmark({ size = 'lg' }: { size?: 'md' | 'lg' }) {
  return (
    <div className={`flex flex-col items-end select-none leading-none ${size === 'lg' ? 'gap-0' : 'gap-0'}`}>
      <span
        className={`font-display font-bold tracking-wide text-white text-stroke-title ${
          size === 'lg' ? 'text-5xl md:text-6xl' : 'text-3xl md:text-4xl'
        }`}
      >
        LOFI
      </span>
      <span
        className={`font-display font-bold tracking-wide bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#f97316] bg-clip-text text-transparent text-stroke-title -mt-2 ${
          size === 'lg' ? 'text-5xl md:text-6xl' : 'text-3xl md:text-4xl'
        }`}
        style={{ WebkitTextStroke: size === 'lg' ? '5px #0b1c36' : '4px #0b1c36' }}
      >
        QUEST
      </span>
    </div>
  );
}

interface LofiCharacterProps {
  pose?: LofiPoseKey;
  showBackpack?: boolean;
  scarfColor?: string;
  scarfAccent?: string;
  backpackColor?: string;
  className?: string;
}

export function LofiCharacter({
  pose = 'hero',
  scarfColor = CLASSIC_SCARF_COLOR,
  className = 'w-52 h-64',
}: LofiCharacterProps) {
  const baseUrl = LOFI_UI_ASSET_URLS[pose] || LOFI_UI_ASSET_URLS.hero;
  const [src, setSrc] = useState<string>(baseUrl);

  useEffect(() => {
    let active = true;
    if (!scarfColor || scarfColor.toLowerCase() === CLASSIC_SCARF_COLOR) {
      setSrc(baseUrl);
      return;
    }

    getRecoloredLofiDataUrl(pose, scarfColor)
      .then((recolored) => {
        if (active) setSrc(recolored);
      })
      .catch(() => {
        if (active) setSrc(baseUrl);
      });

    return () => {
      active = false;
    };
  }, [pose, scarfColor, baseUrl]);

  const isAvatar = pose === 'avatar' || pose === 'avatarHappy' || pose === 'avatarHurt';

  if (isAvatar) {
    return (
      <div
        className={`rounded-full bg-[#0d2a52] border-[3px] border-sky-400 overflow-hidden flex items-center justify-center shadow-inner ${className}`}
        aria-label="Lofi Avatar"
      >
        <img
          src={src}
          alt="Lofi"
          draggable={false}
          className="w-[92%] h-[92%] object-contain select-none pointer-events-none"
        />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="Lofi the Yeti Adventurer"
      draggable={false}
      className={`object-contain object-bottom select-none pointer-events-none ${className}`}
    />
  );
}
