import React from 'react';
import { APP_TITLE } from '../../config/appConfig';

interface LoadingScreenProps {
  visible: boolean;
  progress: number;
  label: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  visible,
  progress,
  label,
}) => {
  const clampedProgress = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090c10] px-6 transition-opacity duration-500 ease-out ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="flex flex-col items-center gap-7 w-full max-w-sm">
        {/* Custom Meridian compass / road-horizon emblem */}
        <svg
          width="52"
          height="52"
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
          className="text-zinc-100"
        >
          <circle cx="28" cy="28" r="25" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.2" />
          <line x1="6" y1="33" x2="50" y2="33" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
          <path d="M22 46L28 11L34 46" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="28" y1="18" x2="28" y2="42" stroke="#3b82c4" strokeWidth="1.6" strokeDasharray="3 3" />
          <circle cx="28" cy="11" r="2" fill="#3b82c4" />
        </svg>

        <h1
          className="font-display text-2xl sm:text-3xl font-semibold tracking-[0.26em] text-zinc-100 text-center pl-[0.26em]"
          style={{ textWrap: 'balance' }}
        >
          {APP_TITLE}
        </h1>

        {/* Hairline loading progress bar */}
        <div className="w-full max-w-[240px] flex flex-col gap-3">
          <div className="h-[2px] w-full bg-zinc-800/90 overflow-hidden">
            <div
              className="h-full bg-[#3b82c4] transition-transform duration-300 ease-out origin-left"
              style={{ transform: `scaleX(${clampedProgress / 100})` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] tracking-[0.08em] text-zinc-400">
            <span className="truncate">{label}</span>
            <span className="tabular-nums text-zinc-300">{clampedProgress}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
