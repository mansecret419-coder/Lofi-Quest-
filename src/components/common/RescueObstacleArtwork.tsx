import React from 'react';
import { RescueObstacleDef } from '../../data/rescueObstacles';

interface RescueObstacleArtworkProps {
  artworkKey: RescueObstacleDef['artworkKey'];
  resolved: boolean;
  className?: string;
}

export function RescueObstacleArtwork({
  artworkKey,
  resolved,
  className = 'w-10 h-10',
}: RescueObstacleArtworkProps) {
  switch (artworkKey) {
    case 'landslide':
      return resolved ? (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M6 38 L16 20 L32 20 L42 38 Z" fill="#0f2f52" stroke="#38bdf8" strokeWidth="2" />
          <polygon points="8,38 15,28 20,38" fill="#64748b" />
          <polygon points="29,38 35,29 41,38" fill="#64748b" />
          <path d="M18 38 L24 22 L30 38" fill="#7dd3fc" opacity="0.6" />
        </svg>
      ) : (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <polygon points="6,39 14,19 26,39" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
          <polygon points="18,39 28,13 38,39" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="2" />
          <polygon points="27,39 36,22 43,39" fill="#64748b" stroke="#cbd5e1" strokeWidth="2" />
        </svg>
      );

    case 'jammed_crate':
      return resolved ? (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M8 38 H40" stroke="#7dd3fc" strokeWidth="3" strokeLinecap="round" />
          <rect x="27" y="18" width="15" height="15" rx="2" fill="#b45309" stroke="#fef3c7" strokeWidth="2" />
          <path d="M12 25 H22 M18 21 L22 25 L18 29" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="13" y="16" width="22" height="22" rx="3" fill="#b45309" stroke="#fde68a" strokeWidth="2" />
          <path d="M13 16 L35 38 M35 16 L13 38" stroke="#78350f" strokeWidth="2.5" />
          <polygon points="6,39 12,27 16,39" fill="#64748b" />
          <polygon points="32,39 38,27 42,39" fill="#64748b" />
        </svg>
      );

    case 'broken_chasm':
      return resolved ? (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="4" y="28" width="12" height="12" fill="#1e3a5f" />
          <rect x="32" y="28" width="12" height="12" fill="#1e3a5f" />
          <rect x="12" y="25" width="24" height="6" rx="2" fill="#c2854c" stroke="#fef3c7" strokeWidth="1.5" />
          <path d="M17 24 V32 M24 24 V32 M31 24 V32" stroke="#f5d08a" strokeWidth="2" />
        </svg>
      ) : (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M4 28 H17 L13 42 H4 Z" fill="#1e3a5f" stroke="#7dd3fc" strokeWidth="1.5" />
          <path d="M31 28 H44 V42 H35 Z" fill="#1e3a5f" stroke="#7dd3fc" strokeWidth="1.5" />
          <path d="M17 28 L21 35 M31 28 L27 36" stroke="#c2854c" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'climber_beacon':
      return resolved ? (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <circle cx="24" cy="20" r="11" fill="#34d399" opacity="0.24" />
          <path d="M15 38 L24 14 L33 38 Z" fill="#059669" stroke="#a7f3d0" strokeWidth="2" />
          <circle cx="24" cy="14" r="3.5" fill="#fde047" />
          <path d="M18 30 L22 34 L30 25" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M13 38 L24 15 L35 38 Z" fill="#334155" stroke="#93c5fd" strokeWidth="2" />
          <rect x="21" y="9" width="6" height="6" rx="2" fill="#f97316" />
          <path d="M24 23 V30 M20.5 26.5 H27.5" stroke="#fca5a5" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'dark_cavern':
      return resolved ? (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M8 40 V22 Q24 6 40 22 V40 Z" fill="#475569" stroke="#fde047" strokeWidth="2" />
          <path d="M14 40 V24 Q24 12 34 24 V40 Z" fill="#f59e0b" opacity="0.72" />
          <circle cx="24" cy="27" r="5" fill="#fef08a" />
        </svg>
      ) : (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M8 40 V22 Q24 6 40 22 V40 Z" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
          <path d="M14 40 V24 Q24 12 34 24 V40 Z" fill="#020617" />
        </svg>
      );

    case 'hoist_gate':
      return resolved ? (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="9" y="8" width="30" height="8" rx="2" fill="#64748b" stroke="#cbd5e1" strokeWidth="2" />
          <path d="M11 16 V40 M37 16 V40" stroke="#94a3b8" strokeWidth="3.5" />
          <circle cx="40" cy="24" r="5" fill="#eab308" stroke="#fef08a" strokeWidth="1.5" />
        </svg>
      ) : (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="10" y="10" width="28" height="30" rx="2" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
          <path d="M16 10 V40 M24 10 V40 M32 10 V40 M10 25 H38" stroke="#64748b" strokeWidth="3" />
          <circle cx="40" cy="25" r="4" fill="#334155" stroke="#f59e0b" strokeWidth="2" />
        </svg>
      );
  }
}
