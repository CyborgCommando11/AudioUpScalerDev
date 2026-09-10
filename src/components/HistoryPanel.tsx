import { Cloud, Download, HardDrive, History, Lock, Trash2 } from 'lucide-react';
import { HistoryEntry } from '../types/audio';
import { HistoryMode } from '../lib/history';
import { UPMIX_PRESETS } from '../audio/codecs';
import { formatBytes, formatDuration, formatRelativeTime } from '../audio/format';

interface HistoryPanelProps {
  entries: HistoryEntry[];
  mode: HistoryMode;
  onClear: () => void;
  onRemove: (id: string) => void;
  /** Entries whose rendered audio is still held on disk. */
  downloadableIds?: Set<string>;
  onDownload?: (id: string) => void;
  /** History rows whose full file has a verified per-file entitlement. */
  entitledIds?: Set<string>;
}

const BADGES = [
  { key: 'codec' as const, className: 'border-cyan-400/25 bg-cyan-400/10 text-cyan-200' },
  { key: 'channels' as const, className: 'border-violet-400/25 bg-violet-400/10 text-violet-200' },
  { key: 'sample_rate' as const, className: 'border-sky-400/25 bg-sky-400/10 text-sky-200' },
  { key: 'bitrate' as const, className: 'border-amber-400/25 bg-amber-400/10 text-amber-200' },
];

function badgeValue(entry: HistoryEntry, key: (typeof BADGES)[number]['key']): string {
  if (key === 'codec') return entry.codec.toUpperCase();
  if (key === 'sample_rate') return `${Number(entry.sample_rate) / 1000} kHz`;
  return String(entry[key]);
}

/** The render details worth reading at a glance, skipping anything unrecorded. */
function describeRender(entry: HistoryEntry): string[] {
  const details: string[] = [];

  const preset = entry.preset ? UPMIX_PRESETS[entry.preset as keyof typeof UPMIX_PRESETS] : null;
  if (preset) details.push(preset.label);
  if (entry.bit_depth) details.push(`${entry.bit_depth}-bit`);
  if (entry.duration_seconds) details.push(formatDuration(entry.duration_seconds));
  if (entry.normalized) details.push('normalised');

  return details;
}

export function HistoryPanel({
  entries,
  mode,
  onClear,
  onRemove,
  downloadableIds,
  entitledIds,
  onDownload,
}: HistoryPanelProps) {
  return (
    <section className="panel p-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-100">
          <History className="h-5 w-5 text-slate-400" />
          Recent renders
        </h2>

        <div className="flex items-center gap-2">
          <span
            className={`chip ${
              mode === 'cloud'
                ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
            title={
              mode === 'cloud'
                ? 'Synced to Supabase'
                : 'Stored in this browser — add Supabase credentials to sync'
            }
          >
            {mode === 'cloud' ? <Cloud className="h-3.5 w-3.5" /> : <HardDrive className="h-3.5 w-3.5" />}
            {mode === 'cloud' ? 'Supabase' : 'This browser'}
          </span>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-slate-400 transition-colors hover:border-rose-400/40 hover:text-rose-300"
            >
              Clear all
            </button>
          )}
        </div>
      </header>

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-500">
          Rendered files will be listed here.
        </p>
      ) : (
        <ul className="scrollbar-thin max-h-96 space-y-2 overflow-y-auto pr-1">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="group flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors hover:border-white/20"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-200">
                  {entry.original_filename}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                  → {entry.output_filename}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {BADGES.map(({ key, className }) => (
                    <span key={key} className={`chip ${className}`}>
                      {badgeValue(entry, key)}
                    </span>
                  ))}
                </div>

                {describeRender(entry).length > 0 && (
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {describeRender(entry).join(' · ')}
                  </p>
                )}
              </div>

              <div className="flex flex-shrink-0 flex-col items-end gap-1">
                <span className="font-mono text-xs text-slate-300">
                  {formatBytes(entry.file_size)}
                </span>
                <span className="text-[11px] text-slate-500">
                  {formatRelativeTime(entry.processed_at)}
                </span>
                <div className="mt-1 flex items-center gap-1">
                  {downloadableIds?.has(entry.id) && onDownload && entitledIds?.has(entry.id) && (
                    <button
                      type="button"
                      onClick={() => onDownload(entry.id)}
                      aria-label={`Download ${entry.output_filename}`}
                      className="rounded-md p-1 text-slate-500 transition-colors hover:text-emerald-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {downloadableIds?.has(entry.id) &&
                    onDownload &&
                    entitledIds &&
                    !entitledIds.has(entry.id) && (
                      <span
                        role="img"
                        aria-label={`Full download locked for ${entry.output_filename}`}
                        title="Full download is locked until this file is paid."
                        className="rounded-md p-1 text-slate-600"
                      >
                        <Lock className="h-3.5 w-3.5" />
                      </span>
                    )}
                  <button
                    type="button"
                    onClick={() => onRemove(entry.id)}
                    aria-label={`Delete history entry for ${entry.original_filename}`}
                    className="rounded-md p-1 text-slate-600 opacity-0 transition-all hover:text-rose-300 focus-visible:opacity-100 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
