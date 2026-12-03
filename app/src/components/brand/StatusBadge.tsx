import React from 'react';

export type StatusTone = 'ok' | 'warn' | 'danger' | 'pine' | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  className?: string;
}

const TONE_STYLE_MAP: Record<StatusTone, React.CSSProperties> = {
  ok: {
    color: 'var(--status-ok)',
    backgroundColor: 'var(--status-ok-bg)',
    borderColor: 'color-mix(in srgb, var(--status-ok) 32%, transparent)',
  },
  warn: {
    color: 'var(--status-warn)',
    backgroundColor: 'var(--status-warn-bg)',
    borderColor: 'color-mix(in srgb, var(--status-warn) 34%, transparent)',
  },
  danger: {
    color: 'var(--status-danger)',
    backgroundColor: 'var(--status-danger-bg)',
    borderColor: 'color-mix(in srgb, var(--status-danger) 32%, transparent)',
  },
  pine: {
    color: 'var(--ink-on-pine)',
    backgroundColor: 'var(--accent-pine)',
    borderColor: 'var(--accent-pine)',
  },
  neutral: {
    color: 'var(--ink-secondary)',
    backgroundColor: 'var(--bg-recessed)',
    borderColor: 'var(--border-hairline)',
  },
};

/**
 * Clean high-contrast status badge (Teenage Engineering / Linear style).
 */
export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'ok',
  className = '',
}) => {
  return (
    <span
      style={TONE_STYLE_MAP[tone]}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold leading-none tracking-[0.02em] ${className}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-current"
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
};
