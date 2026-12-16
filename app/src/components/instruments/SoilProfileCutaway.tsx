import React, { useId, useState } from 'react';
import type { HorizonCode, HorizonLayer } from '@/types/soil';

interface SoilProfileCutawayProps {
  horizons: HorizonLayer[];
  maxDepthCm?: number;
  selectedHorizonId?: string | null;
  onSelectHorizon?: (horizon: HorizonLayer) => void;
  className?: string;
}

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  if (Number.isNaN(n)) return '#F4F5F4';
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.56 ? '#111211' : '#F4F5F4';
}

function buildWavyBoundaryPath(
  yTop: number,
  yBottom: number,
  xLeft: number,
  xRight: number,
  topSeed: number,
  botSeed: number,
  isFirst: boolean,
  isLast: boolean,
): string {
  const w = xRight - xLeft;
  const waveDelta = (seed: number) => (seed % 2 === 0 ? 1 : -1) * 2.2;
  const ampTop = isFirst ? 0 : waveDelta(topSeed);
  const ampBot = isLast ? 0 : waveDelta(botSeed);

  const topCurve = isFirst
    ? `M ${xLeft} ${yTop} L ${xRight} ${yTop}`
    : `M ${xLeft} ${yTop} C ${xLeft + w * 0.33} ${yTop - ampTop}, ${xLeft + w * 0.67} ${yTop + ampTop}, ${xRight} ${yTop}`;

  const botCurve = isLast
    ? `L ${xRight} ${yBottom} L ${xLeft} ${yBottom} Z`
    : `L ${xRight} ${yBottom} C ${xLeft + w * 0.67} ${yBottom + ampBot}, ${xLeft + w * 0.33} ${yBottom - ampBot}, ${xLeft} ${yBottom} Z`;

  return `${topCurve} ${botCurve}`;
}

const PATTERN_FOR_CODE: Record<HorizonCode, string> = {
  A0: 'roots',
  A1: 'humus',
  A2: 'podzol',
  B: 'clay',
  C: 'parent',
  G: 'gley',
};

/**
 * Interactive SVG soil profile cutaway (0–120 cm) with millimeter ruler,
 * wavy Bezier horizon boundaries, and procedural mineral/humus textures.
 */
export const SoilProfileCutaway: React.FC<SoilProfileCutawayProps> = ({
  horizons,
  maxDepthCm = 120,
  selectedHorizonId,
  onSelectHorizon,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const svgWidth = 280;
  const svgHeight = 368;
  const rulerRight = 46;
  const colLeft = 56;
  const colRight = 272;
  const topPad = 20;
  const botPad = 22;
  const profileHeight = svgHeight - topPad - botPad;

  const effectiveMax = Math.max(
    maxDepthCm,
    horizons[horizons.length - 1]?.bottomCm ?? 120,
  );
  const depthToY = (cm: number) => topPad + (cm / effectiveMax) * profileHeight;

  const rulerTicks: number[] = [];
  for (let cm = 0; cm <= effectiveMax; cm += 5) {
    rulerTicks.push(cm);
  }

  return (
    <div className={`select-none ${className}`}>
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="h-auto w-full"
        role="img"
        aria-label="Схематичный разрез почвенного профиля по горизонтам"
      >
        <defs>
          <pattern id={`${uid}-roots`} width="18" height="12" patternUnits="userSpaceOnUse">
            <path
              d="M2 2 Q6 6 10 3 M12 8 Q15 5 17 10"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.9"
              fill="none"
            />
          </pattern>
          <pattern id={`${uid}-humus`} width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="4" r="0.8" fill="rgba(255,255,255,0.18)" />
            <circle cx="10" cy="9" r="0.7" fill="rgba(255,255,255,0.14)" />
            <circle cx="6" cy="12" r="0.6" fill="rgba(0,0,0,0.2)" />
          </pattern>
          <pattern id={`${uid}-podzol`} width="16" height="10" patternUnits="userSpaceOnUse">
            <line x1="2" y1="4" x2="8" y2="4" stroke="rgba(255,255,255,0.34)" strokeWidth="0.9" />
            <line x1="10" y1="8" x2="15" y2="8" stroke="rgba(255,255,255,0.28)" strokeWidth="0.9" />
          </pattern>
          <pattern id={`${uid}-clay`} width="22" height="22" patternUnits="userSpaceOnUse">
            <path
              d="M4 0 L7 10 L3 22 M14 2 L19 11 L15 20"
              stroke="rgba(0,0,0,0.22)"
              strokeWidth="0.9"
              fill="none"
            />
          </pattern>
          <pattern id={`${uid}-parent`} width="24" height="24" patternUnits="userSpaceOnUse">
            <polygon
              points="5,5 9,3 11,8 6,9"
              fill="none"
              stroke="rgba(0,0,0,0.2)"
              strokeWidth="0.8"
            />
            <polygon
              points="16,14 21,13 20,19 15,18"
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="0.8"
            />
          </pattern>
          <pattern id={`${uid}-gley`} width="20" height="14" patternUnits="userSpaceOnUse">
            <path
              d="M0 7 Q5 4 10 7 T20 7"
              stroke="rgba(180,225,215,0.22)"
              strokeWidth="1"
              fill="none"
            />
          </pattern>
        </defs>

        {/* Left Depth Ruler (cm) */}
        <text
          x={rulerRight - 13}
          y={11}
          textAnchor="end"
          fill="var(--ink-secondary)"
          fontSize="9"
          fontWeight="600"
          fontFamily="JetBrains Mono, monospace"
        >
          см
        </text>
        <line
          x1={rulerRight}
          y1={topPad}
          x2={rulerRight}
          y2={svgHeight - botPad}
          stroke="var(--border-hairline)"
          strokeWidth="1"
        />
        {rulerTicks.map((cm) => {
          const y = depthToY(cm);
          const isMajor = cm % 20 === 0;
          const isMid = cm % 10 === 0;
          const tickLen = isMajor ? 10 : isMid ? 6 : 3.5;
          return (
            <g key={cm}>
              <line
                x1={rulerRight - tickLen}
                y1={y}
                x2={rulerRight}
                y2={y}
                stroke={isMajor ? 'var(--ink-secondary)' : 'var(--ink-muted)'}
                strokeWidth={isMajor ? 1.2 : 0.8}
              />
              {isMajor && (
                <text
                  x={rulerRight - 13}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--ink-muted)"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {cm}
                </text>
              )}
            </g>
          );
        })}
        <text
          x={rulerRight - 13}
          y={svgHeight - 6}
          textAnchor="end"
          fill="var(--ink-secondary)"
          fontSize="9"
          fontWeight="600"
          fontFamily="JetBrains Mono, monospace"
        >
          см
        </text>

        {/* Soil Horizons with Coincident Wavy Bezier Boundaries */}
        {horizons.map((horizon, idx) => {
          const yTop = depthToY(horizon.topCm);
          const yBot = depthToY(horizon.bottomCm);
          const heightPx = yBot - yTop;
          const isSelected = selectedHorizonId === horizon.id;
          const isHovered = hoveredId === horizon.id;
          const textColor = getContrastTextColor(horizon.colorHex);
          const path = buildWavyBoundaryPath(
            yTop,
            yBot,
            colLeft,
            colRight,
            idx,
            idx + 1,
            idx === 0,
            idx === horizons.length - 1,
          );
          const patKey = PATTERN_FOR_CODE[horizon.code] ?? 'humus';

          return (
            <g
              key={horizon.id}
              onClick={() => onSelectHorizon?.(horizon)}
              onMouseEnter={() => setHoveredId(horizon.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={onSelectHorizon ? 'cursor-pointer' : undefined}
            >
              <path d={path} fill={horizon.colorHex} />
              <path d={path} fill={`url(#${uid}-${patKey})`} />
              <path
                d={path}
                fill="none"
                stroke={
                  isSelected
                    ? 'var(--accent-pine)'
                    : isHovered
                      ? 'var(--ink-primary)'
                      : 'var(--border-hairline)'
                }
                strokeWidth={isSelected ? 2 : 1}
              />

              {/* Central vertical crosshair line like field core chart */}
              <line
                x1={colLeft + 62}
                y1={yTop + 2}
                x2={colLeft + 62}
                y2={yBot - 2}
                stroke={textColor}
                strokeOpacity={0.22}
                strokeWidth="1"
              />

              {heightPx >= 9 && heightPx < 18 && (
                <>
                  <text
                    x={colLeft + 31}
                    y={yTop + heightPx / 2 + 3}
                    textAnchor="middle"
                    fill={textColor}
                    fontSize="8.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {horizon.code}
                  </text>
                  <text
                    x={colLeft + 74}
                    y={yTop + heightPx / 2 + 3}
                    fill={textColor}
                    fillOpacity={0.92}
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {horizon.topCm}–{horizon.bottomCm} см
                  </text>
                </>
              )}

              {heightPx >= 18 && (
                <>
                  <text
                    x={colLeft + 31}
                    y={yTop + heightPx / 2 + 4.5}
                    textAnchor="middle"
                    fill={textColor}
                    fontSize={heightPx < 24 ? '11' : '13'}
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {horizon.code}
                  </text>
                  {heightPx >= 42 ? (
                    <>
                      <text
                        x={colLeft + 74}
                        y={yTop + heightPx / 2 - 2}
                        fill={textColor}
                        fillOpacity={0.95}
                        fontSize="10.5"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {horizon.topCm}–{horizon.bottomCm} см
                      </text>
                      <text
                        x={colLeft + 74}
                        y={yTop + heightPx / 2 + 11}
                        fill={textColor}
                        fillOpacity={0.76}
                        fontSize="9.5"
                        fontFamily="Golos Text, sans-serif"
                      >
                        {horizon.label.length > 22
                          ? `${horizon.label.slice(0, 21)}…`
                          : horizon.label}
                      </text>
                    </>
                  ) : (
                    <text
                      x={colLeft + 74}
                      y={yTop + heightPx / 2 + 3.5}
                      fill={textColor}
                      fillOpacity={0.92}
                      fontSize={heightPx < 24 ? '9' : '10'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {horizon.topCm}–{horizon.bottomCm} см
                    </text>
                  )}
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
