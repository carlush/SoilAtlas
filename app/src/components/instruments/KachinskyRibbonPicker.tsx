import React from 'react';
import { HelpTip } from '@/components/help/HelpTip';
import { KACHINSKY_CLASSES } from '@/science/kachinskyTable';
import type { GranulometryType } from '@/types/soil';

interface KachinskyRibbonPickerProps {
  value: GranulometryType;
  onChange: (next: GranulometryType) => void;
  className?: string;
}

/**
 * Technical single-ink vector engraving SVG illustrating each Kachinsky cord/ring stage.
 */
const KachinskySvgEngraving: React.FC<{
  type: GranulometryType;
  active: boolean;
}> = ({ type, active }) => {
  const stroke = active ? 'var(--accent-pine)' : 'var(--ink-primary)';
  const muted = active ? 'var(--accent-pine)' : 'var(--ink-muted)';

  switch (type) {
    case 'sand':
      return (
        <svg viewBox="0 0 96 44" className="h-11 w-full" fill="none" aria-hidden="true">
          <circle cx="24" cy="24" r="2.2" fill={stroke} />
          <circle cx="33" cy="18" r="1.8" fill={muted} />
          <circle cx="39" cy="28" r="2.5" fill={stroke} />
          <circle cx="48" cy="20" r="2" fill={stroke} />
          <circle cx="55" cy="29" r="1.7" fill={muted} />
          <circle cx="63" cy="22" r="2.3" fill={stroke} />
          <circle cx="71" cy="27" r="1.8" fill={muted} />
          <circle cx="44" cy="34" r="1.4" fill={muted} />
          <circle cx="58" cy="14" r="1.5" fill={muted} />
        </svg>
      );
    case 'sandy_loam':
      return (
        <svg viewBox="0 0 96 44" className="h-11 w-full" fill="none" aria-hidden="true">
          <path
            d="M36 22 C36 16, 44 13, 50 15 C56 17, 57 25, 51 29 C45 32, 36 28, 36 22 Z"
            stroke={stroke}
            strokeWidth="1.8"
            strokeDasharray="4 2.5"
          />
          <circle cx="65" cy="25" r="2.2" fill={muted} />
          <circle cx="28" cy="26" r="1.9" fill={muted} />
          <path d="M42 19 L47 24" stroke={muted} strokeWidth="1.2" />
        </svg>
      );
    case 'light_loam':
      return (
        <svg viewBox="0 0 96 44" className="h-11 w-full" fill="none" aria-hidden="true">
          <path d="M16 23 L33 21" stroke={stroke} strokeWidth="4.2" strokeLinecap="round" />
          <path d="M41 22 L57 23" stroke={stroke} strokeWidth="4.2" strokeLinecap="round" />
          <path d="M65 21 L80 24" stroke={stroke} strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="37" cy="28" r="1.4" fill={muted} />
          <circle cx="61" cy="16" r="1.4" fill={muted} />
        </svg>
      );
    case 'medium_loam':
      return (
        <svg viewBox="0 0 96 44" className="h-11 w-full" fill="none" aria-hidden="true">
          <path
            d="M34 14 A14 14 0 0 1 62 14"
            stroke={stroke}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M64 21 A14 14 0 0 1 48 36"
            stroke={stroke}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M40 35 A14 14 0 0 1 31 20"
            stroke={stroke}
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'heavy_loam':
      return (
        <svg viewBox="0 0 96 44" className="h-11 w-full" fill="none" aria-hidden="true">
          <circle cx="48" cy="22" r="13" stroke={stroke} strokeWidth="4.2" />
          <line x1="48" y1="7" x2="48" y2="12" stroke="var(--bg-card)" strokeWidth="2.2" />
          <line x1="59" y1="29" x2="55" y2="26" stroke="var(--bg-card)" strokeWidth="2.2" />
          <line x1="36" y1="27" x2="40" y2="25" stroke="var(--bg-card)" strokeWidth="2.2" />
        </svg>
      );
    case 'clay':
      return (
        <svg viewBox="0 0 96 44" className="h-11 w-full" fill="none" aria-hidden="true">
          <circle cx="48" cy="22" r="13" stroke={stroke} strokeWidth="4.6" />
          <path
            d="M41 13.5 A10 10 0 0 1 56 14"
            stroke="var(--bg-card)"
            strokeOpacity="0.6"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>
      );
  }
};

/**
 * Illustrated 6-option field picker for N. A. Kachinsky granulometry ribbon test.
 */
export const KachinskyRibbonPicker: React.FC<KachinskyRibbonPickerProps> = ({
  value,
  onChange,
  className = '',
}) => {
  return (
    <div className={className}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted">
          <span>МЕТОД ШНУРА ПО Н. А. КАЧИНСКОМУ</span>
          <HelpTip topic="kachinsky" />
        </span>
        <span className="font-mono text-[10px] text-ink-secondary">
          Физ. глина &lt; 0.01 мм
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {KACHINSKY_CLASSES.map((item) => {
          const active = value === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-pressed={active}
              className={`flex min-h-[116px] flex-col justify-between rounded-instrument border p-3 text-left transition-all active:scale-[0.98] ${
                active
                  ? 'border-pine bg-recessed'
                  : 'border-hairline bg-card hover:border-pine/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-ink-primary">
                  {item.label}
                </span>
                <span className="tabular-mono font-mono text-[10px] text-ink-muted">
                  {item.physicalClayPct}
                </span>
              </div>

              <div className="my-1">
                <KachinskySvgEngraving type={item.id} active={active} />
              </div>

              <div className="line-clamp-2 text-[11px] leading-snug text-ink-secondary">
                {item.ringBehavior}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
