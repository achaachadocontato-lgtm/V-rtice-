import { useEffect, useMemo, useState } from 'react';
import { StoreSettings } from '../types/store';

interface PromoCountdownBarProps {
  settings: StoreSettings;
  onClick?: () => void;
}

const PREVIEW_STORAGE_KEY = 'vertice_promo_preview_end_v1';
const DEFAULT_PREVIEW_DURATION_MS = (34 * 60 + 54) * 1000;

function resolveTargetMs(endsAt?: string): number {
  if (endsAt) {
    const parsed = new Date(endsAt).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }

  try {
    const stored = window.localStorage.getItem(PREVIEW_STORAGE_KEY);
    if (stored) {
      const parsed = Number(stored);
      if (!Number.isNaN(parsed) && parsed > 0) return parsed;
    }
    const next = Date.now() + DEFAULT_PREVIEW_DURATION_MS;
    window.localStorage.setItem(PREVIEW_STORAGE_KEY, String(next));
    return next;
  } catch {
    return Date.now() + DEFAULT_PREVIEW_DURATION_MS;
  }
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function PromoCountdownBar({ settings, onClick }: PromoCountdownBarProps) {
  const enabled = settings.promoBannerEnabled !== false;
  const label = (
    settings.promoBannerLabel?.trim() || 'WAREHOUSE CLEARANCE | UP TO 80% OFF ENDS IN:'
  ).toUpperCase();

  const targetMs = useMemo(
    () => (enabled ? resolveTargetMs(settings.promoBannerEndsAt) : 0),
    [enabled, settings.promoBannerEndsAt]
  );

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [enabled]);

  if (!enabled) return null;

  const remainingMs = Math.max(0, targetMs - nowMs);

  // When a real admin-configured deadline expires, hide honestly instead of resetting.
  if (settings.promoBannerEndsAt && remainingMs === 0) return null;

  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const tiles = [
    ...(days > 0 ? [{ value: pad2(days), unit: 'DAYS' }] : []),
    { value: pad2(hours), unit: 'HOURS' },
    { value: pad2(minutes), unit: 'MINS' },
    { value: pad2(seconds), unit: 'SECS' },
  ];

  return (
    <div className="w-full bg-[#111111] text-white border-b border-zinc-900">
      <button
        type="button"
        onClick={onClick}
        className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 cursor-pointer hover:bg-zinc-950/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C9A96E]"
      >
        <span className="text-[11px] sm:text-xs font-bold tracking-[0.14em] uppercase text-white text-center">
          {remainingMs === 0 ? 'OFFER ENDED' : label}
        </span>

        {remainingMs > 0 && (
          <span
            className="inline-flex items-center gap-1.5"
            aria-label={`${days > 0 ? `${days} days ` : ''}${hours} hours ${minutes} minutes ${seconds} seconds remaining`}
          >
            {tiles.map((tile) => (
              <span
                key={tile.unit}
                className="inline-flex flex-col items-center justify-center bg-white text-[#111111] min-w-[44px] px-2 py-1 rounded-[2px] shadow-sm"
              >
                <span className="text-sm sm:text-[15px] font-mono font-bold leading-none tabular-nums tracking-tight">
                  {tile.value}
                </span>
                <span className="text-[8px] font-bold tracking-[0.1em] uppercase text-zinc-700 leading-none mt-1">
                  {tile.unit}
                </span>
              </span>
            ))}
          </span>
        )}
      </button>
    </div>
  );
}
