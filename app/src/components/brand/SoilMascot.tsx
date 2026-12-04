import React from 'react';

export type MascotMood = 'greet' | 'hint' | 'success';

interface SoilMascotProps {
  mood?: MascotMood;
  size?: number;
  animate?: boolean;
  className?: string;
}

/**
 * Friendly vector SVG mascot ("Росток-Почвовед") in SoilAtlas technical palette (#0C0D0C / #F8F8F6 / #22C55E).
 */
export const SoilMascot: React.FC<SoilMascotProps> = ({
  mood = 'greet',
  size = 64,
  animate = true,
  className = '',
}) => {
  const animClass = animate
    ? mood === 'success'
      ? 'mascot-pop'
      : 'mascot-float'
    : '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${animClass} ${className}`}
      aria-hidden="true"
    >
      {/* Soil mound base */}
      <path
        d="M12 68C12 61.5 24 57 40 57C56 57 68 61.5 68 68C68 70.5 65.5 72 62 72H18C14.5 72 12 70.5 12 68Z"
        fill="#4E4436"
        stroke="#0C0D0C"
        strokeWidth="2"
      />
      <circle cx="24" cy="65" r="1.5" fill="#735338" />
      <circle cx="52" cy="64" r="1.8" fill="#735338" />
      <circle cx="38" cy="67" r="1.3" fill="#9A9284" />

      {/* Sprout leaves on top */}
      <path
        d="M40 24V15"
        stroke="#16A34A"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M40 17C40 11 46 7 53 8C53 15 47 19 40 17Z"
        fill="#22C55E"
        stroke="#08110B"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M40 18C34 15 29 10 29 5C35 5 40 10 40 18Z"
        fill="#16A34A"
        stroke="#08110B"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* Character body / field cap dome */}
      <rect
        x="21"
        y="24"
        width="38"
        height="36"
        rx="16"
        fill="#1D201E"
        stroke="#22C55E"
        strokeWidth="2.2"
      />

      {/* High-contrast inner visor face */}
      <rect
        x="26"
        y="30"
        width="28"
        height="22"
        rx="10"
        fill="#F8F8F6"
      />

      {/* Eyes + mouth by mood */}
      {mood === 'success' ? (
        <>
          <path
            d="M32 39C33.2 36.8 35.8 36.8 37 39"
            stroke="#0C0D0C"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M43 39C44.2 36.8 46.8 36.8 48 39"
            stroke="#0C0D0C"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M35 44C36.8 47 43.2 47 45 44"
            stroke="#16A34A"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      ) : mood === 'hint' ? (
        <>
          <circle cx="34.5" cy="39" r="2.3" fill="#0C0D0C" />
          <circle cx="45.5" cy="39" r="2.3" fill="#0C0D0C" />
          <circle cx="35.3" cy="38.2" r="0.8" fill="#FFFFFF" />
          <circle cx="46.3" cy="38.2" r="0.8" fill="#FFFFFF" />
          <path
            d="M42.5 34.5L48 35.5"
            stroke="#16A34A"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M37 45.5C38.5 46.8 41.5 46.8 43 45.5"
            stroke="#0C0D0C"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <circle cx="34.5" cy="39.5" r="2.4" fill="#0C0D0C" />
          <circle cx="45.5" cy="39.5" r="2.4" fill="#0C0D0C" />
          <circle cx="35.3" cy="38.7" r="0.8" fill="#FFFFFF" />
          <circle cx="46.3" cy="38.7" r="0.8" fill="#FFFFFF" />
          <path
            d="M35.5 45C37.5 47.4 42.5 47.4 44.5 45"
            stroke="#16A34A"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </>
      )}

      {/* Side accessories depending on mood */}
      {mood === 'greet' && (
        <g>
          {/* Waving hand */}
          <path
            d="M59 42C64 40 67 35 66 30"
            stroke="#22C55E"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="66" cy="29" r="3.4" fill="#F8F8F6" stroke="#22C55E" strokeWidth="1.8" />
        </g>
      )}

      {mood === 'hint' && (
        <g>
          {/* Field soil scientist magnifying loupe */}
          <circle
            cx="63"
            cy="43"
            r="7.5"
            fill="#EFEFED"
            fillOpacity="0.92"
            stroke="#22C55E"
            strokeWidth="2.2"
          />
          <circle cx="63" cy="43" r="3" fill="#22C55E" fillOpacity="0.35" />
          <line
            x1="68.2"
            y1="48.2"
            x2="73"
            y2="53.5"
            stroke="#0C0D0C"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      )}

      {mood === 'success' && (
        <g>
          {/* Green checkmark badge */}
          <circle
            cx="63"
            cy="35"
            r="8.5"
            fill="#22C55E"
            stroke="#08110B"
            strokeWidth="1.8"
          />
          <path
            d="M59.2 35.2L61.8 37.8L67 32.4"
            stroke="#08110B"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
};
