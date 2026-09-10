import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  ChevronDown,
  Download,
  Gauge,
  Info,
  Layers,
  Link2,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { LayoutId, ProcessingOptions } from '../types/audio';
import { eqIsAvailable, parseHouseCurve } from '../audio/eq';
import {
  allSpatialResetPatch,
  engineHint,
  engineSpatialResetPatch,
  exportSpatialJson,
  parseSpatialJson,
  snapshotPatch,
  spatialControlEnabled,
  SPATIAL_SNAPSHOT_ORDER,
  SPATIAL_SNAPSHOTS,
} from '../audio/spatial';
import {
  CODEC_ORDER,
  CODECS,
  effectiveBitrateKbps,
  estimateOutputBytes,
  formatSampleRate,
  LAYOUT_ORDER,
  LAYOUTS,
  OptionIssue,
  PREVIEW_LENGTHS,
  SAMPLE_RATES,
  UPMIX_PRESET_ORDER,
  UPMIX_PRESETS,
  validateOptions,
} from '../audio/codecs';
import { formatBitrate, formatBytes } from '../audio/format';
import { downloadBuffer } from '../lib/folderSave';
import { UserPreset } from '../lib/presets';

interface SettingsPanelProps {
  options: ProcessingOptions;
  /** Receives only the changed fields so rapid edits cannot clobber each other. */
  onChange: (patch: Partial<ProcessingOptions>) => void;
  disabled?: boolean;
  availableEncoders?: string[] | null;
  availableFilters?: string[] | null;
  totalDurationSeconds?: number;
  presets?: UserPreset[];
  onSavePreset?: (name: string) => void;
  onApplyPreset?: (preset: UserPreset) => void;
  onDeletePreset?: (id: string) => void;
  onCopyShareUrl?: () => void;
  shareStatus?: string | null;
  /** Off means "Full" really is full length, so the copy must not mention paying. */
  paymentsEnabled?: boolean;
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  disabled?: boolean;
  hint?: string;
  onChange: (value: number) => void;
}

function Slider({ label, value, min, max, step, suffix, disabled, hint, onChange }: SliderProps) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </label>
        <span className="font-mono text-xs text-cyan-300">
          {Number.isInteger(step) ? value : Number(value.toFixed(String(step).split('.')[1]?.length ?? 2))}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint && <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
}

function IssueList({
  issues,
  onApply,
  disabled,
}: {
  issues: OptionIssue[];
  onApply: (patch: Partial<ProcessingOptions>) => void;
  disabled?: boolean;
}) {
  if (issues.length === 0) return null;

  return (
    <ul className="space-y-2">
      {issues.map((issue, index) => {
        const isError = issue.level === 'error';
        return (
          <li
            key={`${issue.field}-${index}`}
            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
              isError
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-100'
                : 'border-amber-400/25 bg-amber-400/10 text-amber-100'
            }`}
          >
            {isError ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
            )}
            <span className="flex-1">{issue.message}</span>
            {issue.fix && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onApply(issue.fix as Partial<ProcessingOptions>)}
                className="flex-shrink-0 rounded-lg border border-white/20 bg-white/10 px-2 py-1 font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-50"
              >
                {issue.fixLabel ?? 'Fix'}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function SettingsPanel({
  options,
  onChange,
  disabled = false,
  availableEncoders,
  availableFilters,
  totalDurationSeconds = 0,
  presets = [],
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
  onCopyShareUrl,
  shareStatus,
  paymentsEnabled = true,
}: SettingsPanelProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [eqImportError, setEqImportError] = useState<string | null>(null);
  const [presetName, setPresetName] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  const eqImportRef = useRef<HTMLInputElement>(null);
  const importGenRef = useRef(0);

  const codec = CODECS[options.codec];
  const issues = validateOptions(options, availableEncoders, availableFilters);
  const eqReady = eqIsAvailable(availableFilters);
  const patch = onChange;
  const spatial = (next: Partial<ProcessingOptions>) =>
    patch({ ...next, spatialSnapshotId: null });

  const sampleRates = codec.sampleRates ?? [...SAMPLE_RATES];
  const showUpmixControls = options.layout !== 'stereo';
  const copySurrounds =
    options.preset === 'direct' ||
    options.preset === 'bassDirect' ||
    options.preset === 'passthrough';
  const knob = (key: Parameters<typeof spatialControlEnabled>[0]) =>
    disabled || !spatialControlEnabled(key, options.preset, options.layout);

  return (
    <div className="space-y-7">
      {(onSavePreset || onCopyShareUrl) && (
        <section>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Bookmark className="h-4 w-4 text-cyan-300" />
            Recipes
          </h3>
          <p className="mb-3 text-[11px] leading-relaxed text-slate-500">
            A recipe stores the engine, spatial desk and codec as one patch. Share URLs carry
            settings only — never audio.
          </p>
          {onSavePreset && (
            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={presetName}
                disabled={disabled}
                maxLength={48}
                placeholder="Name this mix…"
                aria-label="Recipe name"
                className="select-input flex-1"
                onChange={(event) => setPresetName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  const name = presetName.trim();
                  if (!name) return;
                  onSavePreset(name);
                  setPresetName('');
                }}
              />
              <button
                type="button"
                disabled={disabled || !presetName.trim()}
                onClick={() => {
                  const name = presetName.trim();
                  if (!name) return;
                  onSavePreset(name);
                  setPresetName('');
                }}
                className="rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:border-white/30 disabled:opacity-40"
              >
                Save
              </button>
            </div>
          )}
          {presets.length > 0 && (
            <ul className="mb-3 space-y-1.5">
              {presets.map((preset) => (
                <li
                  key={preset.id}
                  className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onApplyPreset?.(preset)}
                    className="min-w-0 flex-1 truncate text-left text-xs font-medium text-slate-200 hover:text-cyan-200 disabled:opacity-50"
                  >
                    {preset.name}
                  </button>
                  {onDeletePreset && (
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`Delete recipe ${preset.name}`}
                      onClick={() => onDeletePreset(preset.id)}
                      className="rounded-md p-1 text-slate-500 hover:bg-white/10 hover:text-rose-300 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {onCopyShareUrl && (
            <button
              type="button"
              disabled={disabled}
              onClick={onCopyShareUrl}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-white/25 disabled:opacity-40"
            >
              <Link2 className="h-3 w-3" />
              Copy share URL
            </button>
          )}
          {shareStatus && <p className="mt-2 text-[11px] text-cyan-300">{shareStatus}</p>}
        </section>
      )}

      <section>
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
          <Layers className="h-4 w-4 text-cyan-300" />
          Output layout
        </h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Output layout">
          {LAYOUT_ORDER.map((id: LayoutId) => {
            const layout = LAYOUTS[id];
            const active = options.layout === id;
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => patch({ layout: id })}
                className={`rounded-xl border px-3 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? 'border-cyan-400/60 bg-cyan-400/10 shadow-[0_0_25px_-10px_rgba(34,211,238,0.8)]'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                }`}
              >
                <span
                  className={`block text-sm font-semibold ${active ? 'text-cyan-200' : 'text-slate-200'}`}
                >
                  {layout.label}
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  {layout.channels} channels
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
          <SlidersHorizontal className="h-4 w-4 text-amber-300" />
          House curve
        </h3>
        {!eqReady ? (
          <p
            role="status"
            className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-100"
          >
            This FFmpeg build does not include the <code>equalizer</code> filter, so the house
            curve stays off. Preview and encode still work without it.
          </p>
        ) : (
          <div className="space-y-3">
            <label className="flex items-start gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={options.eqEnabled}
                disabled={disabled}
                aria-label={options.eqEnabled ? 'House curve on' : 'House curve off'}
                onChange={(event) => patch({ eqEnabled: event.target.checked })}
              />
              <span>
                Apply a 3-band parametric EQ before the upmix.
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  Off by default. Gains of 0 dB are skipped. An imported REW-style table is
                  optional.
                </span>
              </span>
            </label>
            <fieldset disabled={disabled || !options.eqEnabled} className="space-y-3">
              <legend className="sr-only">Parametric bands</legend>
              <Slider
                label="Low"
                value={options.eqLowDb}
                min={-18}
                max={18}
                step={0.5}
                suffix=" dB"
                disabled={disabled || !options.eqEnabled}
                hint={`${Math.round(options.eqLowHz)} Hz`}
                onChange={(value) => patch({ eqLowDb: value })}
              />
              <Slider
                label="Mid"
                value={options.eqMidDb}
                min={-18}
                max={18}
                step={0.5}
                suffix=" dB"
                disabled={disabled || !options.eqEnabled}
                hint={`${Math.round(options.eqMidHz)} Hz`}
                onChange={(value) => patch({ eqMidDb: value })}
              />
              <Slider
                label="High"
                value={options.eqHighDb}
                min={-18}
                max={18}
                step={0.5}
                suffix=" dB"
                disabled={disabled || !options.eqEnabled}
                hint={`${Math.round(options.eqHighHz)} Hz`}
                onChange={(value) => patch({ eqHighDb: value })}
              />
            </fieldset>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={disabled || !options.eqEnabled}
                onClick={() => eqImportRef.current?.click()}
                className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-white/25 disabled:opacity-40"
              >
                Import REW / text curve
              </button>
              {options.eqCurve && options.eqCurve.length > 0 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => patch({ eqCurve: null })}
                  className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-white/25 disabled:opacity-40"
                >
                  Clear imported curve ({options.eqCurve.length} points)
                </button>
              )}
              <input
                ref={eqImportRef}
                type="file"
                accept=".txt,.csv,.frd,.txt,.dat,text/plain"
                className="hidden"
                aria-hidden
                tabIndex={-1}
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (!file) return;
                  try {
                    const text = await file.text();
                    patch({ eqEnabled: true, eqCurve: parseHouseCurve(text) });
                    setEqImportError(null);
                  } catch (error) {
                    setEqImportError(
                      error instanceof Error ? error.message : 'Could not read that curve.'
                    );
                  }
                }}
              />
            </div>
            {eqImportError && (
              <p role="status" className="text-[11px] text-amber-200">
                {eqImportError}
              </p>
            )}
          </div>
        )}
      </section>

      {showUpmixControls && (
        <section>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Wand2 className="h-4 w-4 text-violet-300" />
            Upmix engine
          </h3>
          <div className="space-y-2">
            {UPMIX_PRESET_ORDER.map((id) => {
              const preset = UPMIX_PRESETS[id];
              const active = options.preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active}
                  onClick={() => patch({ preset: id })}
                  className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                    active
                      ? 'border-violet-400/50 bg-violet-400/10'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                  }`}
                >
                  <span
                    className={`mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full ${
                      active ? 'bg-violet-300' : 'bg-slate-600'
                    }`}
                  />
                  <span>
                    <span
                      className={`block text-sm font-semibold ${active ? 'text-violet-100' : 'text-slate-200'}`}
                    >
                      {preset.label}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">
                      {preset.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="codec-select">
            Codec
          </label>
          <div className="relative">
            <select
              id="codec-select"
              className="select-input pr-9"
              value={options.codec}
              disabled={disabled}
              onChange={(event) =>
                patch({ codec: event.target.value as ProcessingOptions['codec'] })
              }
            >
              {CODEC_ORDER.map((id) => {
                const spec = CODECS[id];
                const unavailable = Boolean(
                  availableEncoders && !availableEncoders.includes(spec.encoder)
                );
                return (
                  <option key={id} value={id}>
                    {spec.label}
                    {unavailable ? ' — unavailable' : ''}
                  </option>
                );
              })}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{codec.description}</p>
        </div>

        <div>
          <label className="field-label" htmlFor="rate-select">
            Sample rate
          </label>
          <div className="relative">
            <select
              id="rate-select"
              className="select-input pr-9"
              value={options.sampleRate}
              disabled={disabled}
              onChange={(event) => patch({ sampleRate: Number(event.target.value) })}
            >
              {sampleRates.map((rate) => (
                <option key={rate} value={rate}>
                  {formatSampleRate(rate)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          </div>
        </div>

        {codec.lossless ? (
          <div>
            <span className="field-label">Bit depth</span>
            <div className="flex gap-2" role="group" aria-label="Bit depth">
              {(codec.bitDepths ?? [16, 24]).map((depth) => (
                <button
                  key={depth}
                  type="button"
                  disabled={disabled}
                  aria-pressed={options.bitDepth === depth}
                  onClick={() => patch({ bitDepth: depth })}
                  className={`flex-1 rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                    options.bitDepth === depth
                      ? 'border-cyan-400/60 bg-cyan-400/10 text-cyan-200'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {depth}-bit
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <label className="field-label" htmlFor="bitrate-select">
              Target bitrate
            </label>
            <div className="relative">
              <select
                id="bitrate-select"
                className="select-input pr-9"
                value={options.bitrateKbps}
                disabled={disabled}
                onChange={(event) => patch({ bitrateKbps: Number(event.target.value) })}
              >
                {(codec.bitratesKbps ?? [320]).map((rate) => (
                  <option key={rate} value={rate}>
                    {rate} kbps
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            </div>
          </div>
        )}

        <div className="flex flex-col justify-end">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors hover:border-white/25">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-white/20 bg-transparent accent-cyan-400"
              checked={options.normalize}
              disabled={disabled}
              onChange={(event) => patch({ normalize: event.target.checked })}
            />
            <span>
              <span className="block text-sm font-medium text-slate-200">Loudness normalise</span>
              <span className="block text-[11px] text-slate-500">
                EBU R128 target {options.targetLufs} LUFS
              </span>
            </span>
          </label>
        </div>
      </section>

      <section>
        <span className="field-label">Render length</span>
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Render length">
          {PREVIEW_LENGTHS.map((seconds) => (
            <button
              key={seconds}
              type="button"
              disabled={disabled}
              aria-pressed={options.previewSeconds === seconds}
              onClick={() => patch({ previewSeconds: seconds })}
              className={`rounded-xl border py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                options.previewSeconds === seconds
                  ? 'border-cyan-400/60 bg-cyan-400/10 text-cyan-200'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
              }`}
            >
              {seconds === 0 ? 'Full' : `${seconds}s`}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
          {options.previewSeconds === 0
            ? paymentsEnabled
              ? 'Full-length encode runs after this file is paid. Unpaid Process still writes a 30-second preview — that is not a full download.'
              : 'Encodes the whole file.'
            : paymentsEnabled
              ? `Encodes only the first ${options.previewSeconds} seconds so you can audition for free. The full file is a separate payment for that track.`
              : `Encodes only the first ${options.previewSeconds} seconds, to audition the settings quickly. Pick Full for the whole file.`}
        </p>
      </section>

      {options.normalize && (
        <Slider
          label="Loudness target"
          value={options.targetLufs}
          min={-24}
          max={-8}
          step={1}
          suffix=" LUFS"
          disabled={disabled}
          hint="-14 LUFS matches most streaming platforms; -23 LUFS matches broadcast."
          onChange={(targetLufs) => patch({ targetLufs })}
        />
      )}

      {showUpmixControls && (
        <section>
          <button
            type="button"
            onClick={() => setShowAdvanced((value) => !value)}
            aria-expanded={showAdvanced}
            className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-white/25"
          >
            <span className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-slate-400" />
              Spatial fine-tuning
            </span>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
            />
          </button>

          {showAdvanced && (
            <div className="mt-4 space-y-5 animate-fade-up rounded-xl border border-white/10 bg-black/20 p-4">
              <p className="text-[11px] leading-relaxed text-slate-500">{engineHint(options.preset)}</p>
              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Named snapshots
                </p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Spatial snapshots">
                  {SPATIAL_SNAPSHOT_ORDER.map((id) => {
                    const snapshot = SPATIAL_SNAPSHOTS[id];
                    const active = options.spatialSnapshotId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={disabled}
                        title={snapshot.description}
                        aria-pressed={active}
                        onClick={() => patch(snapshotPatch(id))}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                          active
                            ? 'border-cyan-400/60 bg-cyan-400/10 text-cyan-200'
                            : 'border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {snapshot.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => patch(engineSpatialResetPatch(options.preset))}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-300 hover:border-white/25"
                  >
                    Reset this engine
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => patch(allSpatialResetPatch())}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-300 hover:border-white/25"
                  >
                    Reset all spatial
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const blob = new Blob(
                        [exportSpatialJson(options, options.spatialSnapshotId ?? 'custom')],
                        { type: 'application/json' }
                      );
                      void blob.arrayBuffer().then((data) => {
                        downloadBuffer(data, 'audioupscaler-spatial.json', 'application/json');
                      });
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-300 hover:border-white/25"
                  >
                    <Download className="h-3 w-3" />
                    Export JSON
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => importRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-300 hover:border-white/25"
                  >
                    <Upload className="h-3 w-3" />
                    Import JSON
                  </button>
                  <input
                    ref={importRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (!file) return;
                      const gen = (importGenRef.current += 1);
                      try {
                        const text = await file.text();
                        if (importGenRef.current !== gen) return;
                        patch(parseSpatialJson(text));
                        setImportError(null);
                      } catch (error) {
                        if (importGenRef.current !== gen) return;
                        setImportError(
                          error instanceof Error ? error.message : 'Could not read that snapshot.'
                        );
                      }
                    }}
                  />
                </div>
                {importError && <p className="mt-2 text-[11px] text-amber-300">{importError}</p>}
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <Slider
                  label="Front width"
                  value={options.frontWidth}
                  min={0}
                  max={1}
                  step={0.05}
                  suffix=""
                  disabled={knob('frontWidth')}
                  hint="1 keeps the stereo pair; 0 collapses the fronts to mid."
                  onChange={(frontWidth) => spatial({ frontWidth })}
                />
                <Slider
                  label="Centre extract"
                  value={options.centerExtract}
                  min={0}
                  max={1}
                  step={0.05}
                  suffix=""
                  disabled={knob('centerExtract')}
                  hint="How much mid is pulled out of the fronts into the centre."
                  onChange={(centerExtract) => spatial({ centerExtract })}
                />
                <Slider
                  label="Centre level"
                  value={options.centerLevel}
                  min={0}
                  max={1.2}
                  step={0.05}
                  suffix="×"
                  disabled={knob('centerLevel')}
                  hint="Gain applied to the mid signal routed to the centre speaker."
                  onChange={(centerLevel) => spatial({ centerLevel })}
                />
                <Slider
                  label="Surround level"
                  value={options.surroundLevel}
                  min={0}
                  max={1.2}
                  step={0.05}
                  suffix="×"
                  disabled={knob('surroundLevel')}
                  hint="Sets rear and side together. Adjust them independently below."
                  onChange={(surroundLevel) =>
                    spatial({ surroundLevel, rearLevel: surroundLevel, sideLevel: surroundLevel })
                  }
                />
                <Slider
                  label="Rear level"
                  value={options.rearLevel}
                  min={0}
                  max={1.2}
                  step={0.05}
                  suffix="×"
                  disabled={knob('rearLevel')}
                  hint={
                    copySurrounds
                      ? 'Direct-style engines duplicate the fronts into the rears.'
                      : options.preset === 'itu'
                        ? 'In-phase gain for BL/BR so a later stereo fold does not comb.'
                        : 'Gain for BL/BR after the difference extract.'
                  }
                  onChange={(rearLevel) => spatial({ rearLevel })}
                />
                <Slider
                  label="Side level"
                  value={options.sideLevel}
                  min={0}
                  max={1.2}
                  step={0.05}
                  suffix="×"
                  disabled={knob('sideLevel')}
                  hint="Gain for SL/SR. 7.1 only."
                  onChange={(sideLevel) => spatial({ sideLevel })}
                />
                <Slider
                  label="Rear delay"
                  value={options.rearDelayMs}
                  min={0}
                  max={60}
                  step={1}
                  suffix=" ms"
                  disabled={knob('rearDelayMs')}
                  hint={
                    spatialControlEnabled('rearDelayMs', options.preset, options.layout)
                      ? 'Decorrelating delay on BL/BR. Independent of the side pair.'
                      : 'This engine’s graph has no delay stage.'
                  }
                  onChange={(rearDelayMs) => spatial({ rearDelayMs, surroundDelayMs: rearDelayMs })}
                />
                <Slider
                  label="Side delay"
                  value={options.sideDelayMs}
                  min={0}
                  max={60}
                  step={1}
                  suffix=" ms"
                  disabled={knob('sideDelayMs')}
                  hint="Independent 7.1 side delay. Defaults to 9 ms (half of the 18 ms rear)."
                  onChange={(sideDelayMs) => spatial({ sideDelayMs })}
                />
                <Slider
                  label="LFE level"
                  value={options.lfeLevel}
                  min={0}
                  max={1.2}
                  step={0.05}
                  suffix="×"
                  disabled={knob('lfeLevel')}
                  onChange={(lfeLevel) => spatial({ lfeLevel })}
                />
                <Slider
                  label="LFE low-pass"
                  value={options.lfeCrossoverHz}
                  min={40}
                  max={250}
                  step={5}
                  suffix=" Hz"
                  disabled={knob('lfeCrossoverHz')}
                  hint={
                    spatialControlEnabled('lfeCrossoverHz', options.preset, options.layout)
                      ? 'LFE low-pass corner. Surround high-pass is a separate control.'
                      : 'This engine’s graph does not filter the LFE.'
                  }
                  onChange={(lfeCrossoverHz) => spatial({ lfeCrossoverHz })}
                />
                <Slider
                  label="Surround high-pass"
                  value={options.surroundHpfHz}
                  min={20}
                  max={400}
                  step={5}
                  suffix=" Hz"
                  disabled={knob('surroundHpfHz')}
                  hint="Independent of the LFE low-pass. Branched graphs only."
                  onChange={(surroundHpfHz) => spatial({ surroundHpfHz })}
                />
                <Slider
                  label="Surround low-pass"
                  value={options.surroundLpfHz}
                  min={0}
                  max={12000}
                  step={100}
                  suffix=" Hz"
                  disabled={knob('surroundLpfHz')}
                  hint="0 leaves the surrounds unfiltered at the top. Band-limits rears as ambience."
                  onChange={(surroundLpfHz) => spatial({ surroundLpfHz })}
                />
                <Slider
                  label="Front high-pass"
                  value={options.frontHpfHz}
                  min={0}
                  max={250}
                  step={5}
                  suffix=" Hz"
                  disabled={knob('frontHpfHz')}
                  hint="0 disables. Keeps rumble out of the fronts so bass is not doubled with the LFE."
                  onChange={(frontHpfHz) => spatial({ frontHpfHz })}
                />
                <Slider
                  label="Surround echo mix"
                  value={options.surroundEchoMix}
                  min={0}
                  max={1}
                  step={0.05}
                  suffix=""
                  disabled={knob('surroundEchoMix')}
                  hint="Wet mix for aecho. Delay must also be above zero."
                  onChange={(surroundEchoMix) => spatial({ surroundEchoMix })}
                />
                <Slider
                  label="Surround echo"
                  value={options.surroundEchoMs}
                  min={0}
                  max={120}
                  step={5}
                  suffix=" ms"
                  disabled={knob('surroundEchoMs')}
                  hint="0 disables aecho. Small values add a room tail on the surrounds."
                  onChange={(surroundEchoMs) => spatial({ surroundEchoMs })}
                />
                <Slider
                  label="Surround echo decay"
                  value={options.surroundEchoDecay}
                  min={0}
                  max={0.9}
                  step={0.05}
                  suffix=""
                  disabled={knob('surroundEchoDecay')}
                  hint="aecho decay coefficient. Used when mix and delay are above zero."
                  onChange={(surroundEchoDecay) => spatial({ surroundEchoDecay })}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={options.surroundPhaseInvert}
                    disabled={knob('surroundPhaseInvert')}
                    aria-label="Invert surround polarity"
                    onChange={(event) => spatial({ surroundPhaseInvert: event.target.checked })}
                  />
                  Invert surround polarity
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-400">
                  LFE slope
                  <select
                    aria-label="LFE slope"
                    value={options.lfeSlope}
                    disabled={knob('lfeSlope')}
                    onChange={(event) =>
                      spatial({ lfeSlope: Number(event.target.value) as 6 | 12 | 24 })
                    }
                    className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-xs text-slate-200"
                  >
                    <option value={6}>6 dB/oct</option>
                    <option value={12}>12 dB/oct</option>
                    <option value={24}>24 dB/oct</option>
                  </select>
                </label>
              </div>
            </div>
          )}
        </section>
      )}

      <IssueList issues={issues} onApply={patch} disabled={disabled} />

      <section className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-white/10 bg-gradient-to-r from-cyan-500/[0.07] to-violet-500/[0.07] px-4 py-3">
        <span className="flex items-center gap-2 text-xs text-slate-400">
          <Gauge className="h-4 w-4 text-cyan-300" />
          Stream bitrate
          <strong className="font-mono text-sm text-slate-100">
            {formatBitrate(effectiveBitrateKbps(options))}
          </strong>
        </span>
        {totalDurationSeconds > 0 && (
          <span className="flex items-center gap-2 text-xs text-slate-400">
            <Sparkles className="h-4 w-4 text-violet-300" />
            Estimated output
            <strong className="font-mono text-sm text-slate-100">
              {formatBytes(estimateOutputBytes(options, totalDurationSeconds))}
            </strong>
          </span>
        )}
      </section>
    </div>
  );
}
