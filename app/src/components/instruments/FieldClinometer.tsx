import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Compass, Minus, Plus, Smartphone } from 'lucide-react';
import { HelpTip } from '@/components/help/HelpTip';

interface FieldClinometerProps {
  angleDeg: number;
  onChange: (nextDeg: number) => void;
  onCaptureAngle?: (capturedDeg: number) => void;
  className?: string;
}

const PRESET_ANGLES = [0, 1.5, 3, 5, 7.5, 12, 18];

/**
 * Precision 0–45° field clinometer with manual dial scrub and smartphone orientation sensor support.
 */
export const FieldClinometer: React.FC<FieldClinometerProps> = ({
  angleDeg,
  onChange,
  onCaptureAngle,
  className = '',
}) => {
  const dialRef = useRef<SVGSVGElement>(null);
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorError, setSensorError] = useState<string | null>(null);
  const [capturedToast, setCapturedToast] = useState(false);

  const clamped = Math.min(45, Math.max(0, Number(angleDeg.toFixed(1))));
  const slopePct = (Math.tan((clamped * Math.PI) / 180) * 100).toFixed(1);

  const updateAngleFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      if (!dialRef.current) return;
      const rect = dialRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      // Map top/right arc (0 deg at 12 o'clock clockwise to 45 deg at 3 o'clock / lower)
      let degFromTop = (Math.atan2(dx, -dy) * 180) / Math.PI;
      if (degFromTop < 0) degFromTop = Math.abs(degFromTop);
      const mapped = Math.min(45, Math.max(0, (degFromTop / 135) * 45));
      onChange(Number((Math.round(mapped * 2) / 2).toFixed(1)));
    },
    [onChange],
  );

  useEffect(() => {
    if (!sensorActive) return;
    let active = true;

    const onOrientation = (ev: DeviceOrientationEvent) => {
      if (!active) return;
      const beta = ev.beta ?? 0;
      const gamma = ev.gamma ?? 0;
      const tilt = Math.min(45, Math.max(0, Math.sqrt(beta * beta * 0.25 + gamma * gamma * 0.25)));
      onChange(Number((Math.round(tilt * 2) / 2).toFixed(1)));
    };

    window.addEventListener('deviceorientation', onOrientation);
    return () => {
      active = false;
      window.removeEventListener('deviceorientation', onOrientation);
    };
  }, [sensorActive, onChange]);

  const toggleSensor = async () => {
    setSensorError(null);
    if (sensorActive) {
      setSensorActive(false);
      return;
    }

    const DeviceOrientationAny = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof DeviceOrientationEvent === 'undefined') {
      setSensorError('Датчик ориентации недоступен на этом устройстве.');
      return;
    }

    try {
      if (typeof DeviceOrientationAny.requestPermission === 'function') {
        const perm = await DeviceOrientationAny.requestPermission();
        if (perm !== 'granted') {
          setSensorError('Доступ к датчику наклона отклонён.');
          return;
        }
      }
      setSensorActive(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSensorError(`Датчик наклона недоступен (${msg}). Используйте шкалу вручную.`);
    }
  };

  const handleCapture = () => {
    setSensorActive(false);
    onCaptureAngle?.(clamped);
    setCapturedToast(true);
    window.setTimeout(() => setCapturedToast(false), 1800);
  };

  // Dial SVG geometry (0..45° mapped over a 180° indicator sweep for crystal legibility)
  const cx = 120;
  const cy = 120;
  const rOuter = 98;
  const sweepDeg = (clamped / 45) * 150;
  const rad = ((sweepDeg - 90) * Math.PI) / 180;
  const arcX = cx + rOuter * Math.cos(rad);
  const arcY = cy + rOuter * Math.sin(rad);
  const largeArc = sweepDeg > 180 ? 1 : 0;
  const arcPath =
    clamped > 0.1
      ? `M ${cx} ${cy - rOuter} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${arcX.toFixed(1)} ${arcY.toFixed(1)}`
      : '';

  // Horizon tilt line across center
  const horizonTiltRad = (clamped * Math.PI) / 180;
  const hx = Math.cos(horizonTiltRad) * 62;
  const hy = Math.sin(horizonTiltRad) * 62;

  const ticks: number[] = [];
  for (let i = 0; i <= 45; i += 1) ticks.push(i);

  return (
    <div className={`atlas-surface p-4 sm:p-5 select-none ${className}`}>
      <div className="flex items-center justify-between border-b border-hairline pb-3">
        <div>
          <div className="specimen-line">ПОЛЕВОЙ УКЛОНОМЕР · 0°–45°</div>
          <h3 className="mt-0.5 flex items-center gap-1.5 text-base font-bold text-ink-primary">
            <span>Калибровка крутизны склона</span>
            <HelpTip topic="clinometer" />
          </h3>
        </div>
        <button
          type="button"
          onClick={toggleSensor}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-instrument border px-2.5 font-mono text-[11px] font-medium transition-colors ${
            sensorActive
              ? 'border-pine bg-pine text-ink-onPine'
              : 'border-hairline bg-recessed text-ink-secondary hover:text-ink-primary'
          }`}
        >
          <Smartphone size={14} strokeWidth={1.75} />
          <span>{sensorActive ? 'ГИРОСКОП ВКЛ' : 'ГИРОСКОП'}</span>
        </button>
      </div>

      {/* Circular Dial Instrument */}
      <div className="mt-4 flex flex-col items-center">
        <svg
          ref={dialRef}
          viewBox="0 0 240 240"
          className="h-56 w-56 cursor-grab touch-none active:cursor-grabbing sm:h-64 sm:w-64"
          role="slider"
          aria-label="Угол склона в градусах"
          aria-valuemin={0}
          aria-valuemax={45}
          aria-valuenow={clamped}
          onPointerDown={(e) => {
            setSensorActive(false);
            e.currentTarget.setPointerCapture(e.pointerId);
            updateAngleFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 0) return;
            updateAngleFromPointer(e.clientX, e.clientY);
          }}
        >
          {/* Outer Dial Ring */}
          <circle
            cx={cx}
            cy={cy}
            r={rOuter}
            fill="var(--bg-recessed)"
            stroke="var(--border-hairline)"
            strokeWidth="1.5"
          />
          <circle
            cx={cx}
            cy={cy}
            r={74}
            fill="var(--bg-card)"
            stroke="var(--border-hairline)"
            strokeWidth="1"
          />

          {/* 360/Degree Perimeter Ticks */}
          {Array.from({ length: 72 }).map((_, i) => {
            const deg = i * 5;
            const a = ((deg - 90) * Math.PI) / 180;
            const isMajor = deg % 30 === 0;
            const r1 = isMajor ? rOuter - 11 : rOuter - 6;
            return (
              <line
                key={deg}
                x1={cx + r1 * Math.cos(a)}
                y1={cy + r1 * Math.sin(a)}
                x2={cx + rOuter * Math.cos(a)}
                y2={cy + rOuter * Math.sin(a)}
                stroke={isMajor ? 'var(--ink-secondary)' : 'var(--ink-muted)'}
                strokeOpacity={isMajor ? 0.8 : 0.4}
                strokeWidth={isMajor ? 1.5 : 1}
              />
            );
          })}

          {/* Dynamic Tilted Horizon Reference */}
          <line
            x1={cx - hx}
            y1={cy - hy}
            x2={cx + hx}
            y2={cy + hy}
            stroke="var(--ink-muted)"
            strokeOpacity={0.32}
            strokeDasharray="3 3"
            strokeWidth="1.2"
          />

          {/* Active Angle Arc */}
          {arcPath && (
            <path
              d={arcPath}
              fill="none"
              stroke="var(--accent-pine)"
              strokeWidth="4"
              strokeLinecap="round"
            />
          )}

          {/* Top Zero Marker */}
          <polygon
            points={`${cx - 5},14 ${cx + 5},14 ${cx},22`}
            fill="var(--accent-pine)"
          />

          {/* Spirit Bubble Level Pill */}
          <g transform={`translate(${cx}, ${cy - 44})`}>
            <rect
              x="-22"
              y="-8"
              width="44"
              height="16"
              rx="8"
              fill="var(--bg-recessed)"
              stroke="var(--border-hairline)"
              strokeWidth="1"
            />
            <circle
              cx={Math.max(-13, Math.min(13, (clamped / 45) * 26 - 13))}
              cy="0"
              r="5.5"
              fill="var(--accent-pine)"
            />
          </g>

          {/* Center Tabular Readout */}
          <text
            x={cx}
            y={cy + 8}
            textAnchor="middle"
            fill="var(--ink-primary)"
            fontSize="34"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {clamped.toFixed(1)}°
          </text>
          <text
            x={cx}
            y={cy + 29}
            textAnchor="middle"
            fill="var(--ink-muted)"
            fontSize="11"
            fontFamily="JetBrains Mono, monospace"
          >
            УКЛОН · {slopePct}%
          </text>
        </svg>

        {sensorError && (
          <p className="mt-1 text-center font-mono text-[11px] text-status-warn">
            {sensorError}
          </p>
        )}
      </div>

      {/* Fine Stepper + Quick Calibration Presets */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange(Math.max(0, Number((clamped - 0.5).toFixed(1))))}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-instrument border border-hairline bg-recessed text-ink-primary hover:border-pine"
            aria-label="Уменьшить угол на 0.5 градуса"
          >
            <Minus size={15} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => onChange(Math.min(45, Number((clamped + 0.5).toFixed(1))))}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-instrument border border-hairline bg-recessed text-ink-primary hover:border-pine"
            aria-label="Увеличить угол на 0.5 градуса"
          >
            <Plus size={15} strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {PRESET_ANGLES.map((preset) => {
            const active = Math.abs(clamped - preset) < 0.05;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setSensorActive(false);
                  onChange(preset);
                }}
                className={`tabular-mono min-h-[36px] rounded-instrument border px-2 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-pine bg-pine text-ink-onPine'
                    : 'border-hairline bg-paper text-ink-secondary hover:border-pine/50'
                }`}
              >
                {preset}°
              </button>
            );
          })}
        </div>
      </div>

      {onCaptureAngle && (
        <button
          type="button"
          onClick={handleCapture}
          className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-instrument bg-pine px-4 text-xs font-semibold text-ink-onPine transition-transform active:scale-[0.99]"
        >
          {capturedToast ? (
            <>
              <Check size={16} strokeWidth={2} />
              <span>Уклон {clamped.toFixed(1)}° подставлен в USLE</span>
            </>
          ) : (
            <>
              <Compass size={16} strokeWidth={1.75} />
              <span>Зафиксировать уклон ({clamped.toFixed(1)}°)</span>
            </>
          )}
        </button>
      )}
    </div>
  );
};
