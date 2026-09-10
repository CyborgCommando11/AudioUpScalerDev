import { useMemo, useState } from 'react';
import { toDbfs } from '../audio/analyze';
import { dbToMeterPercent, formatDbfs, METER_FLOOR_DB } from '../audio/format';

interface ChannelMeterProps {
  /** Channel names in file order, e.g. FL, FR, FC, LFE, BL, BR, SL, SR. */
  names: string[];
  /** Peak amplitude per channel, 0–1. */
  peaks: number[];
}

function barColour(name: string): string {
  if (name === 'LFE') return 'from-amber-500 to-amber-300';
  if (name === 'FC') return 'from-violet-500 to-violet-300';
  if (name === 'FL' || name === 'FR') return 'from-cyan-500 to-cyan-300';
  return 'from-sky-600 to-sky-400';
}

/**
 * Per-channel peak levels of the render. Mute / solo is a reading aid for the
 * meter — the downloaded file is unchanged.
 */
export function ChannelMeter({ names, peaks }: ChannelMeterProps) {
  const [muted, setMuted] = useState<Set<number>>(() => new Set());
  const [solo, setSolo] = useState<Set<number>>(() => new Set());

  const labelled = useMemo(
    () =>
      peaks.map((peak, index) => ({
        name: names[index] ?? `Ch ${index + 1}`,
        peak,
        db: toDbfs(peak),
      })),
    [names, peaks]
  );

  if (peaks.length === 0) return null;

  const audible = (index: number): boolean => {
    if (solo.size > 0) return solo.has(index);
    return !muted.has(index);
  };

  const toggle = (collection: Set<number>, index: number): Set<number> => {
    const next = new Set(collection);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    return next;
  };

  return (
    <div>
      <h4 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Channel peaks
      </h4>
      <ul className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
        {labelled.map(({ name, db }, index) => {
          const live = audible(index);
          return (
            <li
              key={`${name}-${index}`}
              className={`flex items-center gap-2 ${live ? '' : 'opacity-40'}`}
            >
              <span className="w-8 flex-shrink-0 font-mono text-[10px] font-semibold text-slate-400">
                {name}
              </span>
              <span
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"
                role="meter"
                aria-label={`${name} peak level`}
                aria-valuenow={Math.round(db)}
                aria-valuemin={METER_FLOOR_DB}
                aria-valuemax={0}
              >
                <span
                  className={`block h-full rounded-full bg-gradient-to-r ${barColour(name)}`}
                  style={{ width: live ? `${dbToMeterPercent(db)}%` : '0%' }}
                />
              </span>
              <span className="w-16 flex-shrink-0 text-right font-mono text-[10px] text-slate-400">
                {formatDbfs(db)}
              </span>
              <button
                type="button"
                aria-pressed={muted.has(index)}
                aria-label={`${muted.has(index) ? 'Unmute' : 'Mute'} ${name}`}
                onClick={() => setMuted((current) => toggle(current, index))}
                className={`rounded px-1 font-mono text-[9px] ${
                  muted.has(index) ? 'bg-white/20 text-slate-100' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                M
              </button>
              <button
                type="button"
                aria-pressed={solo.has(index)}
                aria-label={`${solo.has(index) ? 'Unsolo' : 'Solo'} ${name}`}
                onClick={() => setSolo((current) => toggle(current, index))}
                className={`rounded px-1 font-mono text-[9px] ${
                  solo.has(index) ? 'bg-cyan-400/20 text-cyan-200' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                S
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
        Mute and solo dim the meter only. They do not change the downloaded file.
      </p>
    </div>
  );
}
