import React from 'react';

interface RescueItemArtworkProps {
  artworkKey: string;
  className?: string;
}

export function RescueItemArtwork({ artworkKey, className = 'w-10 h-10' }: RescueItemArtworkProps) {
  switch (artworkKey) {
    case 'pickaxe':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M13 36 L34 15" stroke="#b47b44" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M22 10 Q32 8 38 22 L33 23 Q28 15 20 15 Z" fill="#93c5fd" stroke="#1e293b" strokeWidth="2" />
          <circle cx="32" cy="17" r="2.2" fill="#e2e8f0" />
        </svg>
      );
    case 'rope':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="24" cy="24" rx="14" ry="11" fill="none" stroke="#d9a05b" strokeWidth="5.5" />
          <ellipse cx="24" cy="24" rx="8" ry="6" fill="none" stroke="#b87a38" strokeWidth="3.5" />
          <path d="M35 28 Q40 34 33 39" fill="none" stroke="#d9a05b" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case 'plank':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="7" y="18" width="34" height="12" rx="2.5" transform="rotate(-14 24 24)" fill="#c2854c" stroke="#451a03" strokeWidth="2" />
          <path d="M12 25 L35 19" stroke="#925826" strokeWidth="1.6" />
          <circle cx="14" cy="24" r="1.4" fill="#451a03" />
          <circle cx="34" cy="19" r="1.4" fill="#451a03" />
        </svg>
      );
    case 'bridge_kit':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="6" y="18" width="36" height="13" rx="2.5" fill="#b7793f" stroke="#451a03" strokeWidth="2" />
          <path d="M13 16 L13 33 M35 16 L35 33 M24 16 L24 33" stroke="#f5d08a" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'empty_lantern':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M18 13 Q24 7 30 13" fill="none" stroke="#eab308" strokeWidth="2.5" />
          <rect x="16" y="14" width="16" height="4" rx="1.5" fill="#ca8a04" />
          <rect x="17" y="18" width="14" height="17" rx="2" fill="#1e293b" stroke="#eab308" strokeWidth="2" />
          <rect x="14" y="35" width="20" height="4" rx="1.5" fill="#ca8a04" />
        </svg>
      );
    case 'lantern_oil':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="20" y="9" width="8" height="5" rx="1" fill="#78350f" />
          <path d="M19 14 L29 14 L34 24 L33 37 Q24 40 15 37 L14 24 Z" fill="#f59e0b" stroke="#451a03" strokeWidth="2" />
          <rect x="16" y="25" width="16" height="8" rx="1.5" fill="#fef3c7" opacity="0.85" />
        </svg>
      );
    case 'lit_lantern':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <circle cx="24" cy="26" r="16" fill="#fde047" opacity="0.22" />
          <path d="M18 13 Q24 7 30 13" fill="none" stroke="#facc15" strokeWidth="2.5" />
          <rect x="16" y="14" width="16" height="4" rx="1.5" fill="#eab308" />
          <rect x="17" y="18" width="14" height="17" rx="2" fill="#fef08a" stroke="#ca8a04" strokeWidth="2" />
          <path d="M24 21 Q28 26 24 31 Q20 26 24 21 Z" fill="#f97316" />
          <rect x="14" y="35" width="20" height="4" rx="1.5" fill="#ca8a04" />
        </svg>
      );
    case 'crank_handle':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M13 33 L25 33 L25 16 L36 16" fill="none" stroke="#94a3b8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="31" y="13" width="9" height="6" rx="2" fill="#b45309" />
          <circle cx="13" cy="33" r="4" fill="#475569" />
        </svg>
      );
    case 'gear_mechanism':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="12" fill="#eab308" stroke="#713f12" strokeWidth="2.5" />
          <circle cx="24" cy="24" r="5" fill="#0f172a" />
          <path d="M24 7 V12 M24 36 V41 M7 24 H12 M36 24 H41 M12 12 L16 16 M32 32 L36 36 M36 12 L32 16 M16 32 L12 36" stroke="#facc15" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'crank':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <circle cx="20" cy="27" r="10" fill="#eab308" stroke="#713f12" strokeWidth="2" />
          <circle cx="20" cy="27" r="3.5" fill="#0f172a" />
          <path d="M20 27 L31 15 L39 15" fill="none" stroke="#cbd5e1" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="34" y="12" width="7" height="6" rx="2" fill="#b45309" />
        </svg>
      );
    case 'birch_poles':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M10 36 L34 11 M16 39 L40 14" stroke="#e2e8f0" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M18 28 L21 25 M27 19 L30 16 M24 31 L27 28" stroke="#475569" strokeWidth="2" />
        </svg>
      );
    case 'wool_blanket':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="10" y="14" width="28" height="20" rx="4" fill="#0ea5e9" stroke="#e0f2fe" strokeWidth="2" />
          <path d="M10 21 H38 M10 27 H38" stroke="#bae6fd" strokeWidth="2" />
        </svg>
      );
    case 'field_stretcher':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M8 17 H40 M8 31 H40" stroke="#e2e8f0" strokeWidth="3.8" strokeLinecap="round" />
          <rect x="14" y="18" width="20" height="12" rx="2" fill="#0284c7" stroke="#bae6fd" strokeWidth="1.5" />
        </svg>
      );
    case 'frost_herbs':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M24 38 V20" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="18" cy="24" rx="7" ry="4" transform="rotate(-30 18 24)" fill="#4ade80" />
          <ellipse cx="30" cy="22" rx="7" ry="4" transform="rotate(30 30 22)" fill="#34d399" />
          <ellipse cx="24" cy="14" rx="5" ry="7" fill="#6ee7b7" />
        </svg>
      );
    case 'crystal_fissure':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <polygon points="24,6 32,20 28,38 20,38 16,20" fill="#22d3ee" stroke="#cffafe" strokeWidth="2" />
          <polygon points="14,19 20,26 17,39 10,33" fill="#38bdf8" opacity="0.85" />
          <polygon points="34,19 38,33 31,39 28,26" fill="#818cf8" opacity="0.85" />
        </svg>
      );
    case 'warden_note':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="12" y="9" width="24" height="30" rx="3" fill="#fef3c7" stroke="#92400e" strokeWidth="2" />
          <path d="M17 17 H31 M17 23 H31 M17 29 H26" stroke="#78350f" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="12" y="12" width="24" height="24" rx="6" fill="#38bdf8" opacity="0.85" />
        </svg>
      );
  }
}
