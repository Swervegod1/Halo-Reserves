import React from 'react';
import type { XpBreakdown } from '../types/halo';

interface HaloXpRingProps {
  breakdown: XpBreakdown;
  weeklyDelta?: number;
  size?: number;
  onInspectPillars?: () => void;
}

export const HaloXpRing: React.FC<HaloXpRingProps> = ({
  breakdown,
  weeklyDelta = 35,
  size = 228,
  onInspectPillars,
}) => {
  const isPrimeGold = breakdown.finalXp >= 8500;
  const strokeColor = isPrimeGold ? '#E5C07B' : '#7DD3FC';
  const glowColor = isPrimeGold ? 'rgba(229, 192, 123, 0.22)' : 'rgba(125, 211, 252, 0.22)';

  const center = size / 2;
  const strokeWidth = 10;
  const radius = center - strokeWidth - 8;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0.02, Math.min(1, breakdown.finalXp / 10000));
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <button
      type="button"
      onClick={onInspectPillars}
      aria-label={`Halo XP Score ${breakdown.finalXp.toLocaleString()} out of 10,000 — ${breakdown.tierName}. Inspect 5-pillar breakdown`}
      className="group relative inline-flex flex-col items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7DD3FC] focus-visible:ring-offset-4 focus-visible:ring-offset-[#12161E] transition-transform duration-200 active:scale-[0.99]"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <filter id="halo-ring-glow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor={glowColor} floodOpacity="1" />
          </filter>
        </defs>

        {/* Subtle outer calibration ticks */}
        <circle
          cx={center}
          cy={center}
          r={radius + 8}
          fill="none"
          stroke="#262E3D"
          strokeWidth="1"
          strokeDasharray="2 10"
        />

        {/* Track */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="#1A202C"
          strokeWidth={strokeWidth}
        />

        {/* Active Progress Arc */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          transform={`rotate(-90 ${center} ${center})`}
          filter="url(#halo-ring-glow)"
          className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
        />
      </svg>

      {/* Center Readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5">
        <span
          className={`${size < 200 ? 'text-[10px]' : 'text-xs'} font-medium tracking-wide`}
          style={{ color: strokeColor }}
        >
          {breakdown.tierName}
        </span>
        <span
          data-testid="xp-score-readout"
          className={`mt-1 ${
            size < 200 ? 'text-[30px]' : 'text-[44px]'
          } leading-none font-bold tracking-tight text-[#F4F6FA] tabular-nums-strict font-mono`}
        >
          {breakdown.finalXp.toLocaleString()}
        </span>
        <span
          className={`mt-1 ${
            size < 200 ? 'text-[10px]' : 'text-xs'
          } text-[#9AA4B2] tabular-nums-strict`}
        >
          XP · / 10,000
        </span>
        <span
          className={`${size < 200 ? 'mt-1 text-[10px]' : 'mt-2 text-xs'} font-medium tabular-nums-strict ${
            weeklyDelta >= 0 ? 'text-[#4ADE80]' : 'text-[#F87171]'
          }`}
        >
          {weeklyDelta >= 0 ? `▲ +${weeklyDelta} this week` : `▼ ${weeklyDelta} this week`}
        </span>
      </div>
    </button>
  );
};
