import { useEffect, useMemo } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  Split,
  Loader2,
  Lock,
  Music4,
  RotateCcw,
  Trash2,
  Waves,
  X,
} from 'lucide-react';
import { Job, JobStatus, ProcessingOptions, UpmixPresetId } from '../types/audio';
import {
  CODECS,
  formatSampleRate,
  LAYOUTS,
  UPMIX_PRESET_ORDER,
  UPMIX_PRESETS,
  validateOptions,
} from '../audio/codecs';
import { layoutHasStems } from '../audio/stems';
import { SPATIAL_SNAPSHOTS } from '../audio/spatial';
import { formatBytes, formatDbfs, formatDuration, formatElapsed } from '../audio/format';
import { effectiveJobOptions } from '../lib/settings';
import { UserPreset } from '../lib/presets';
import { CloudQuota, CloudSyncStatus } from '../lib/cloud/types';
import { ChannelMeter } from './ChannelMeter';
import { ComparePlayer } from './ComparePlayer';
import { Waveform } from './Waveform';

interface JobCardProps {
  job: Job;
  onRemove: (id: string) => void;
  onDownload: (job: Job) => void;
  onRetry: (id: string) => void;
  compareJob?: Job;
  batchOptions?: ProcessingOptions;
  presets?: UserPreset[];
  onOverride?: (id: string, patch: Partial<ProcessingOptions> | undefined) => void;
  onExportStems?: (job: Job) => void;
  stemsBusy?: boolean;
  /** Fail closed: omit or true keeps Download locked. */
  downloadLocked?: boolean;
  /** Off means there is no gate at all, so the copy must not mention paying. */
  paymentsEnabled?: boolean;
  onPay?: (job: Job) => void;
  onDevUnlock?: (job: Job) => void;
  devUnlockEnabled?: boolean;
  needsFullEncode?: boolean;
  onEncodeFull?: (job: Job) => void;
  availableEncoders?: string[] | null;
  /** Fail closed: omit or true keeps Save to my cloud locked. */
  cloudLocked?: boolean;
  cloudStatus?: CloudSyncStatus;
  cloudError?: string | null;
  cloudQuota?: CloudQuota | null;
  onSaveToCloud?: (job: Job) => void;
  onDownloadAndCloud?: (job: Job) => void;
  onDeleteFromCloud?: (job: Job) => void;
}

const STATUS_STYLES: Record<JobStatus, { label: string; className: string }> = {
  queued: { label: 'Queued', className: 'border-white/15 bg-white/5 text-slate-300' },
  analyzing: { label: 'Analysing', className: 'border-sky-400/30 bg-sky-400/10 text-sky-200' },
  loading: { label: 'Loading engine', className: 'border-sky-400/30 bg-sky-400/10 text-sky-200' },
  processing: {
    label: 'Processing',
    className: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200',
  },
  complete: {
    label: 'Complete',
    className: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  },
  error: { label: 'Failed', className: 'border-rose-400/30 bg-rose-400/10 text-rose-200' },
  cancelled: { label: 'Cancelled', className: 'border-white/15 bg-white/5 text-slate-400' },
};

function RetryButton({ id, onRetry }: { id: string; onRetry: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onRetry(id)}
      className="flex items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-200"
    >
      <RotateCcw className="h-3.5 w-3.5" />
      Return to queue
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="truncate font-mono text-xs text-slate-200">{value}</dd>
    </div>
  );
}

/** `pcm_s16le` and friends are decoder names, not something to show a listener. */
function sourceCodecLabel(codec: string): string {
  return codec.startsWith('pcm_') ? 'PCM' : codec.toUpperCase();
}

/** Reports what FFmpeg actually read against what it was asked to write. */
function ConversionSummary({ job }: { job: Job }) {
  if (!job.source) return null;

  const target = CODECS[job.options.codec];
  const quality = target.lossless
    ? `${job.options.bitDepth}-bit`
    : `${job.options.bitrateKbps} kbps`;

  const from = [
    formatSampleRate(job.source.sampleRate),
    job.source.layout,
    sourceCodecLabel(job.source.codec),
  ].join(' · ');

  const to = [
    formatSampleRate(job.options.sampleRate),
    job.options.layout === 'stereo' ? 'stereo' : job.options.layout,
    `${quality} ${target.shortLabel}`,
  ].join(' · ');

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2">
      <span className="font-mono text-[11px] text-slate-400">{from}</span>
      <ArrowRight className="h-3.5 w-3.5 flex-shrink-0 text-slate-600" aria-label="upscaled to" />
      <span className="font-mono text-[11px] text-cyan-200">{to}</span>
    </div>
  );
}

function snapshotLabel(job: Job, fallback: string): string {
  const id = job.options.spatialSnapshotId;
  return id ? SPATIAL_SNAPSHOTS[id].label : fallback;
}

export function JobCard({
  job,
  onRemove,
  onDownload,
  onRetry,
  compareJob,
  batchOptions,
  presets = [],
  onOverride,
  onExportStems,
  stemsBusy = false,
  downloadLocked = true,
  paymentsEnabled = true,
  onPay,
  onDevUnlock,
  devUnlockEnabled = false,
  needsFullEncode = false,
  onEncodeFull,
  availableEncoders,
  cloudLocked = true,
  cloudStatus = 'unavailable',
  cloudError = null,
  cloudQuota = null,
  onSaveToCloud,
  onDownloadAndCloud,
  onDeleteFromCloud,
}: JobCardProps) {
  const originalUrl = useMemo(() => URL.createObjectURL(job.file), [job.file]);

  useEffect(() => () => URL.revokeObjectURL(originalUrl), [originalUrl]);

  const status = STATUS_STYLES[job.status];
  const busy = job.status === 'analyzing' || job.status === 'loading' || job.status === 'processing';
  const desk = batchOptions ?? job.options;
  const liveOptions =
    job.status === 'queued' || job.status === 'cancelled' || job.status === 'error'
      ? effectiveJobOptions(desk, job.optionsOverride)
      : job.options;
  const codec = CODECS[liveOptions.codec];
  const sizeDelta =
    job.result && job.size > 0 ? job.result.blob.size / job.size : null;
  const customised = Boolean(job.optionsOverride && Object.keys(job.optionsOverride).length > 0);
  const showOverride = Boolean(onOverride) && (job.status === 'queued' || job.status === 'cancelled');
  const overrideIssues = showOverride
    ? validateOptions(liveOptions, availableEncoders).filter((issue) => issue.level === 'error')
    : [];

  return (
    <article className="animate-fade-up panel overflow-hidden p-5">
      <header className="flex items-start gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 ring-1 ring-white/10">
          {job.status === 'complete' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-300" />
          ) : job.status === 'error' ? (
            <AlertCircle className="h-5 w-5 text-rose-300" />
          ) : busy ? (
            <Loader2 className="h-5 w-5 animate-spin text-cyan-300" />
          ) : (
            <Music4 className="h-5 w-5 text-slate-300" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-slate-100" title={job.name}>
            {job.name}
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span>{formatBytes(job.size)}</span>
            {job.analysis && job.analysis.durationSeconds > 0 && (
              <>
                <span aria-hidden>•</span>
                <span>{formatDuration(job.analysis.durationSeconds)}</span>
              </>
            )}
            {job.analysis && job.analysis.channels > 0 && (
              <>
                <span aria-hidden>•</span>
                <span>{job.analysis.channels === 1 ? 'mono' : `${job.analysis.channels} ch`}</span>
              </>
            )}
            <span aria-hidden>•</span>
            <span>
              → {codec.shortLabel} {LAYOUTS[liveOptions.layout].label}
              {customised && (
                <span className="rounded-full border border-violet-400/30 bg-violet-400/10 px-1.5 py-0.5 text-[10px] font-medium text-violet-200">
                  This track
                </span>
              )}
            </span>
          </p>
        </div>

        <div className="flex flex-shrink-0 items-center gap-2">
          <span className={`chip ${status.className}`}>{status.label}</span>
          <button
            type="button"
            onClick={() => onRemove(job.id)}
            aria-label={`Remove ${job.name}`}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white/10 hover:text-rose-300"
          >
            {job.status === 'complete' ? (
              <Trash2 className="h-4 w-4" />
            ) : (
              <X className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {busy && (
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-slate-400">{job.message}</span>
            <span className="font-mono text-cyan-300">{job.progress}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              role="progressbar"
              aria-valuenow={job.progress}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-[width] duration-300"
              style={{ width: `${Math.max(2, job.progress)}%` }}
            />
          </div>
        </div>
      )}

      {job.notice && (
        <p
          role="status"
          className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-100"
        >
          {job.notice}
        </p>
      )}

      {showOverride && onOverride && (
        <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Per-track override
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[9rem] flex-1 text-[11px] text-slate-400">
              Engine
              <select
                className="select-input mt-1 py-1.5 text-xs"
                aria-label={`Engine for ${job.name}`}
                value={liveOptions.preset}
                onChange={(event) =>
                  onOverride(job.id, { preset: event.target.value as UpmixPresetId })
                }
              >
                {UPMIX_PRESET_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {UPMIX_PRESETS[id].label}
                  </option>
                ))}
              </select>
            </label>
            {presets.length > 0 && (
              <label className="min-w-[9rem] flex-1 text-[11px] text-slate-400">
                Recipe
                <select
                  className="select-input mt-1 py-1.5 text-xs"
                  aria-label={`Recipe for ${job.name}`}
                  value=""
                  onChange={(event) => {
                    const preset = presets.find((entry) => entry.id === event.target.value);
                    if (preset) onOverride(job.id, preset.options);
                  }}
                >
                  <option value="">Apply a saved recipe…</option>
                  {presets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              disabled={!customised}
              onClick={() => onOverride(job.id, undefined)}
              className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-white/25 disabled:opacity-40"
            >
              Follow batch
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            {customised
              ? `${UPMIX_PRESETS[liveOptions.preset].label} · ${CODECS[liveOptions.codec].shortLabel} ${LAYOUTS[liveOptions.layout].label} for this file only.`
              : 'Uses the batch render settings until you change them here.'}
          </p>
          {overrideIssues.length > 0 && (
            <ul className="mt-2 space-y-1 text-[11px] text-amber-200">
              {overrideIssues.map((issue) => (
                <li key={`${issue.field}-${issue.message}`}>{issue.message}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {job.status === 'queued' && job.analysis && job.analysis.peaks.length > 0 && (
        <div className="mt-4">
          <Waveform peaks={job.analysis.peaks} height={44} gradient={['#475569', '#64748b']} />
        </div>
      )}

      {job.status === 'error' && (
        <div className="mt-4 space-y-3">
          {job.error && (
            <p className="break-words rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs leading-relaxed text-rose-100">
              {job.error}
            </p>
          )}
          <RetryButton id={job.id} onRetry={onRetry} />
        </div>
      )}

      {job.status === 'complete' && job.result && (
        <div className="mt-4 space-y-4">
          <ConversionSummary job={job} />

          {downloadLocked && (
            <p
              id={`${job.id}-entitlement`}
              role="status"
              aria-live="polite"
              className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-100"
            >
              This is a free preview — the full file is locked until this track is paid. Paying does
              not unlock other files in the batch.
            </p>
          )}
          {!downloadLocked && (
            <p id={`${job.id}-entitlement`} className="sr-only">
              {needsFullEncode
                ? 'This file is paid. The current result is still a preview and cannot be saved to the cloud.'
                : paymentsEnabled
                  ? 'This file is paid. Download and Save to my cloud are available.'
                  : 'Download and Save to my cloud are available.'}
            </p>
          )}

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Output" value={formatBytes(job.result.blob.size)} />
            <Stat
              label="Size change"
              value={sizeDelta ? `${sizeDelta.toFixed(1)}× source` : '—'}
            />
            <Stat label="Encode time" value={formatElapsed(job.result.elapsedMs)} />
            <Stat
              label="Source peak"
              value={job.analysis ? formatDbfs(job.analysis.peakDbfs) : '—'}
            />
          </dl>

          <ComparePlayer
            originalUrl={originalUrl}
            processedUrl={job.result.url}
            originalPeaks={job.analysis?.peaks ?? []}
            processedPeaks={job.result.peaks.length > 0 ? job.result.peaks : (job.analysis?.peaks ?? [])}
            originalBytes={job.size}
            processedBytes={job.result.blob.size}
            processedLabel={snapshotLabel(job, 'Processed')}
            alternateUrl={compareJob?.result?.url}
            alternatePeaks={compareJob?.result?.peaks ?? []}
            alternateBytes={compareJob?.result?.blob.size}
            alternateLabel={compareJob ? snapshotLabel(compareJob, 'Other render') : undefined}
            layout={job.options.layout}
            alternateLayout={compareJob?.options.layout}
          />

          <ChannelMeter
            names={LAYOUTS[job.options.layout].channelNames}
            peaks={job.result.channelPeaks}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
              <Waves className="h-3.5 w-3.5 flex-shrink-0" />
              <span className="truncate font-mono">{job.result.filename}</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {onExportStems && layoutHasStems(job.options.layout) && (
                <button
                  type="button"
                  disabled={stemsBusy || downloadLocked}
                  onClick={() => onExportStems(job)}
                  className="flex items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-200 disabled:opacity-40"
                >
                  {stemsBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Split className="h-4 w-4" />
                  )}
                  Stems
                </button>
              )}
              {downloadLocked ? (
                <>
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    aria-describedby={`${job.id}-entitlement`}
                    title="Save to my cloud is locked until this file is paid. Preview files never upload."
                    data-testid="cloud-locked"
                    className="flex items-center gap-2 rounded-xl border border-white/10 px-3.5 py-2.5 text-sm font-medium text-slate-500 disabled:cursor-not-allowed"
                  >
                    <Lock className="h-4 w-4" aria-hidden />
                    Save to my cloud
                  </button>
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    aria-describedby={`${job.id}-entitlement`}
                    aria-label={`Download locked for ${job.name}`}
                    data-testid="download-locked"
                    className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-slate-500 disabled:cursor-not-allowed"
                  >
                    <Lock className="h-4 w-4" aria-hidden />
                    Download locally
                  </button>
                  {onPay && (
                    <button
                      type="button"
                      onClick={() => onPay(job)}
                      aria-describedby={`${job.id}-entitlement`}
                      className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-violet-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-transform hover:scale-[1.02]"
                    >
                      Pay to download
                    </button>
                  )}
                  {devUnlockEnabled && onDevUnlock && (
                    <button
                      type="button"
                      onClick={() => onDevUnlock(job)}
                      data-testid="dev-unlock"
                      className="flex items-center gap-2 rounded-xl border border-amber-400/40 px-3.5 py-2.5 text-sm font-medium text-amber-100"
                    >
                      Unlock this file (dev)
                    </button>
                  )}
                </>
              ) : needsFullEncode && onEncodeFull ? (
                <>
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    aria-describedby={`${job.id}-entitlement`}
                    title="Preview files never upload. Encode the full file first."
                    data-testid="cloud-preview-locked"
                    className="flex items-center gap-2 rounded-xl border border-white/10 px-3.5 py-2.5 text-sm font-medium text-slate-500 disabled:cursor-not-allowed"
                  >
                    <Lock className="h-4 w-4" aria-hidden />
                    Save to my cloud
                  </button>
                  <button
                    type="button"
                    onClick={() => onEncodeFull(job)}
                    data-testid="encode-full"
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-transform hover:scale-[1.02]"
                  >
                    Encode full file
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={cloudLocked || cloudStatus === 'uploading'}
                    title={
                      cloudLocked
                        ? paymentsEnabled
                          ? 'Save to my cloud is locked until this file is paid.'
                          : 'Save to my cloud is unavailable for this render.'
                        : paymentsEnabled
                          ? 'Uploads the paid full render you chose to store. Never preview files.'
                          : 'Uploads audio you chose to store. Nothing uploads until you press this.'
                    }
                    data-testid="save-to-cloud"
                    aria-describedby={`${job.id}-entitlement`}
                    aria-disabled={cloudLocked || cloudStatus === 'uploading'}
                    onClick={() => onSaveToCloud?.(job)}
                    className="flex items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {cloudStatus === 'uploading' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Cloud className="h-4 w-4" />
                    )}
                    {cloudStatus === 'synced' ? 'Saved to my cloud' : 'Save to my cloud'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownload(job)}
                    data-testid="download-ready"
                    aria-describedby={`${job.id}-entitlement`}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-transform hover:scale-[1.02]"
                  >
                    <Download className="h-4 w-4" />
                    Download locally
                  </button>
                  {onDownloadAndCloud && (
                    <button
                      type="button"
                      disabled={cloudLocked || cloudStatus === 'uploading'}
                      data-testid="download-and-cloud"
                      onClick={() => onDownloadAndCloud(job)}
                      className="flex items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-cyan-200 disabled:opacity-40"
                    >
                      Both
                    </button>
                  )}
                  {cloudStatus === 'synced' && onDeleteFromCloud && (
                    <button
                      type="button"
                      data-testid="delete-from-cloud"
                      onClick={() => onDeleteFromCloud(job)}
                      className="flex items-center gap-2 rounded-xl border border-white/10 px-3.5 py-2.5 text-sm font-medium text-slate-400 hover:border-rose-400/40 hover:text-rose-200"
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete from cloud
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
          {!downloadLocked && !needsFullEncode && (
            <p className="text-[11px] text-slate-500" data-testid="cloud-sync-status">
              {cloudStatus === 'uploading' && 'Uploading the render you chose to store…'}
              {cloudStatus === 'synced' && 'In my cloud. History metadata sync is separate from this audio.'}
              {cloudStatus === 'error' && (cloudError || 'Cloud save failed. Local download still works.')}
              {cloudStatus === 'unavailable' && 'Connect My Cloud to store this render. Local download still works.'}
              {cloudStatus === 'idle' &&
                (paymentsEnabled
                  ? 'Not uploaded. Opt-in after this file’s purchase — never preview files.'
                  : 'Not uploaded. This uploads audio you chose to store — nothing leaves the tab until you press Save.')}
              {cloudQuota && ` · ${formatBytes(cloudQuota.usedBytes)} / ${formatBytes(cloudQuota.limitBytes)}`}
            </p>
          )}
        </div>
      )}

      {job.status === 'cancelled' && (
        <div className="mt-4 space-y-3">
          <p className="flex items-center gap-2 text-xs text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            Cancelled before the encode finished.
          </p>
          <RetryButton id={job.id} onRetry={onRetry} />
        </div>
      )}
    </article>
  );
}
