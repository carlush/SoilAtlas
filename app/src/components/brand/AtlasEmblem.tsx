import React from 'react';

interface AtlasEmblemProps {
  size?: number;
  className?: string;
}

/**
 * Minimalist geometric horizon reticle emblem for SoilAtlas.
 */
export const AtlasEmblem: React.FC<AtlasEmblemProps> = ({ size = 32, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="7"
        fill="var(--bg-recessed)"
        stroke="var(--border-hairline)"
        strokeWidth="1.5"
      />
      <line x1="9" y1="12" x2="27" y2="12" stroke="var(--accent-pine)" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="9" y1="18" x2="27" y2="18" stroke="var(--ink-primary)" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="9" y1="24" x2="21" y2="24" stroke="var(--ink-muted)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="26" cy="24" r="2.2" fill="var(--accent-pine)" />
    </svg>
  );
};
