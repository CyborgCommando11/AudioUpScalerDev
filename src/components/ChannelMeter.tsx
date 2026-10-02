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
 * Per-channel peak levels of the render. For an upmix this is the clearest
 * evidence that the surround field was synthesised rather than duplicated.
 */
export function ChannelMeter({ names, peaks }: ChannelMeterProps) {
  if (peaks.length === 0) return null;

  const labelled = peaks.map((peak, index) => ({
    name: names[index] ?? `Ch ${index + 1}`,
    db: toDbfs(peak),
  }));

  return (
    <div>
      <h4 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Channel peaks
      </h4>
      <ul className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
        {labelled.map(({ name, db }, index) => (
          <li key={`${name}-${index}`} className="flex items-center gap-2">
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
                style={{ width: `${dbToMeterPercent(db)}%` }}
              />
            </span>
            <span className="w-16 flex-shrink-0 text-right font-mono text-[10px] text-slate-400">
              {formatDbfs(db)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
