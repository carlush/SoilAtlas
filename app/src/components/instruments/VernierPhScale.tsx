import React, { useCallback, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { HelpTip } from '@/components/help/HelpTip';

interface VernierPhScaleProps {
  value: number;
  onChange?: (nextPh: number) => void;
  min?: number;
  max?: number;
  readOnly?: boolean;
  className?: string;
}

export function describePhLevel(ph: number): {
  label: string;
  color: string;
} {
  if (ph < 4.5) return { label: 'Сильнокислая', color: 'var(--status-danger)' };
  if (ph < 5.1) return { label: 'Среднекислая', color: 'var(--status-danger)' };
  if (ph < 5.6) return { label: 'Слабокислая', color: 'var(--status-warn)' };
  if (ph < 6.2) return { label: 'Близкая к нейтральной', color: 'var(--status-ok)' };
  if (ph <= 7.2) return { label: 'Нейтральная (оптимум)', color: 'var(--status-ok)' };
  if (ph <= 7.8) return { label: 'Слабощелочная', color: 'var(--status-warn)' };
  return { label: 'Щелочная', color: 'var(--status-danger)' };
}

/**
 * Tactile horizontal vernier pH ruler (3.0–9.0, 0.1 resolution) with draggable cursor.
 */
export const VernierPhScale: React.FC<VernierPhScaleProps> = ({
  value,
  onChange,
  min = 3.0,
  max = 9.0,
  readOnly = false,
  className = '',
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const clamped = Math.min(max, Math.max(min, Number(value.toFixed(1))));
  const pct = ((clamped - min) / (max - min)) * 100;
  const info = describePhLevel(clamped);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      if (readOnly || !onChange || !trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const raw = min + ratio * (max - min);
      const stepped = Math.round(raw * 10) / 10;
      onChange(Math.min(max, Math.max(min, stepped)));
    },
    [min, max, onChange, readOnly],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly || e.buttons === 0) return;
    updateFromClientX(e.clientX);
  };

  const stepValue = (delta: number) => {
    if (readOnly || !onChange) return;
    const next = Math.round((clamped + delta) * 10) / 10;
    onChange(Math.min(max, Math.max(min, next)));
  };

  const ticks: number[] = [];
  for (let i = 0; i <= Math.round((max - min) * 10); i++) {
    ticks.push(Number((min + i * 0.1).toFixed(1)));
  }

  return (
    <div className={`atlas-recessed p-3.5 select-none ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
            pH (KCl)
          </span>
          <HelpTip topic="ph" />
          <span className="text-xs font-medium" style={{ color: info.color }}>
            {info.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!readOnly && onChange && (
            <button
              type="button"
              onClick={() => stepValue(-0.1)}
              className="flex h-8 w-8 items-center justify-center rounded-instrument border border-hairline bg-card text-ink-secondary hover:border-pine hover:text-ink-primary"
              aria-label="Уменьшить pH на 0.1"
            >
              <Minus size={14} strokeWidth={1.75} />
            </button>
          )}
          <span
            style={{ backgroundColor: info.color, color: '#08110B' }}
            className="tabular-mono inline-flex min-w-[48px] items-center justify-center rounded-[5px] px-2 py-1 text-xs font-bold"
          >
            {clamped.toFixed(1)}
          </span>
          {!readOnly && onChange && (
            <button
              type="button"
              onClick={() => stepValue(0.1)}
              className="flex h-8 w-8 items-center justify-center rounded-instrument border border-hairline bg-card text-ink-secondary hover:border-pine hover:text-ink-primary"
              aria-label="Увеличить pH на 0.1"
            >
              <Plus size={14} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Vernier Track */}
      <div
        ref={trackRef}
        role={readOnly ? undefined : 'slider'}
        tabIndex={readOnly ? undefined : 0}
        aria-label="Шкала кислотности pH"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onKeyDown={(e) => {
          if (readOnly) return;
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            stepValue(-0.1);
          } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            stepValue(0.1);
          }
        }}
        className={`relative mt-4 pb-5 pt-2 ${
          readOnly ? 'cursor-default' : 'cursor-ew-resize touch-none'
        }`}
      >
        {/* Subtle Natural Acidity Color Strip */}
        <div
          className="h-2 w-full rounded-[3px] border border-hairline/70"
          style={{
            background:
              'linear-gradient(90deg, #DC2626 0%, #F59E0B 34%, #22C55E 52%, #22C55E 68%, #64748B 100%)',
            opacity: 0.85,
          }}
        />

        {/* 0.1 Resolution Tick Marks */}
        <div className="relative mt-1.5 flex h-4 w-full items-start justify-between">
          {ticks.map((tick) => {
            const isInt = Math.abs(tick - Math.round(tick)) < 0.01;
            const isHalf = Math.abs((tick * 10) % 5) < 0.01;
            return (
              <div key={tick} className="relative flex flex-col items-center">
                <span
                  className={
                    isInt
                      ? 'h-3.5 w-[1.5px] bg-ink-primary'
                      : isHalf
                        ? 'h-2.5 w-px bg-ink-secondary'
                        : 'h-1.5 w-px bg-ink-muted/60'
                  }
                />
                {isInt && (
                  <span className="tabular-mono absolute top-4 -translate-x-1/2 text-[10px] text-ink-muted">
                    {tick.toFixed(0)}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Draggable Vernier Cursor Needle */}
        <div
          style={{ left: `${pct}%` }}
          className="pointer-events-none absolute top-0 -translate-x-1/2"
        >
          <div
            style={{ backgroundColor: info.color }}
            className="mx-auto h-3 w-3 rounded-[2px] border border-paper"
          />
          <div
            style={{ backgroundColor: info.color }}
            className="mx-auto h-6 w-[2px]"
          />
        </div>
      </div>
    </div>
  );
};
