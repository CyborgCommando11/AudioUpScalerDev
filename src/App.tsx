import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AudioWaveform,
  StopCircle,
  Download,
  FolderOpen,
  Github,
  Play,
  Sparkles,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { DropZone } from './components/DropZone';
import { LibraryFolder } from './components/LibraryFolder';
import { EngineBadge } from './components/EngineBadge';
import { CloudWizard } from './components/CloudWizard';
import { HistoryPanel } from './components/HistoryPanel';
import { JobCard } from './components/JobCard';
import { PrivacyPanel } from './components/PrivacyPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { useJobQueue } from './hooks/useJobQueue';
import { useCloudLibrary } from './hooks/useCloudLibrary';
import { useEntitlements } from './hooks/useEntitlements';
import { cloudDenyMessage } from './lib/cloud/gates';
import { getSupabase } from './lib/supabase';
import { audioEngine, EngineInfo, warmEngineWhenIdle } from './audio/engine';
import {
  autoRepairOptions,
  CODECS,
  DEFAULT_OPTIONS,
  effectiveBitrateKbps,
  LAYOUTS,
  validateOptions,
} from './audio/codecs';
import { formatDuration } from './audio/format';
import { createHistoryStore, HistoryMode } from './lib/history';
import { agentLog, agentMemory } from './lib/agentDebug';
import { RenderStore } from './lib/renderStore';
import {
  applySettingsPatch,
  effectiveJobOptions,
  loadSettings,
  saveSettings,
} from './lib/settings';
import {
  createPreset,
  loadPresets,
  presetApplyPatch,
  removePreset,
  savePresets,
  upsertPreset,
  UserPreset,
} from './lib/presets';
import { buildShareUrl, parseSettingsFromLocation, settingsFromLocation } from './lib/shareUrl';
import { downloadBuffer, FolderFile, pickSaveFolder, writeFilesToFolder } from './lib/folderSave';
import { checkoutLineItems } from './lib/payments/checkout';
import { jobIsEntitled, jobNeedsFullEncode, paidJobs, unpaidJobs } from './lib/payments/gates';
import { HistoryEntry, Job, JobResult, ProcessingOptions } from './types/audio';

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function compareJobFor(job: Job, completed: Job[]): Job | undefined {
  if (job.status !== 'complete' || !job.result) return undefined;
  return completed.find(
    (other) =>
      other.id !== job.id &&
      Boolean(other.result) &&
      other.name === job.name &&
      other.size === job.size
  );
}

function initialOptions(): ProcessingOptions {
  const stored = loadSettings();
  if (typeof window === 'undefined') return stored;
  return settingsFromLocation(window.location, stored);
}

function App() {
  const [options, setOptions] = useState<ProcessingOptions>(() => initialOptions());
  const [presets, setPresets] = useState<UserPreset[]>(() => loadPresets());
  const [engineInfo, setEngineInfo] = useState<EngineInfo>(() => audioEngine.getInfo());
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyMode, setHistoryMode] = useState<HistoryMode>('local');
  const [storedRenders, setStoredRenders] = useState<Set<string>>(() => new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [stemsJobId, setStemsJobId] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#privacy'
  );

  const [authEmail, setAuthEmail] = useState('');
  const entitlements = useEntitlements();
  const paymentsEnabled = entitlements.paymentsEnabled;
  const cloud = useCloudLibrary({ paymentsEnabled });

  const historyClient = cloud.kind === 'hosted' || cloud.kind === 'byo' ? getSupabase() : null;
  const historyStore = useMemo(
    () =>
      createHistoryStore(
        (reason) => setNotice(`Cloud history unavailable: ${reason}`),
        historyClient
      ),
    [historyClient]
  );
  const renderStore = useMemo(() => new RenderStore(), []);

  const refreshHistory = useCallback(async () => {
    const [entries, stored] = await Promise.all([historyStore.list(20), renderStore.ids()]);
    setHistory(entries);
    setHistoryMode(historyStore.mode);
    setStoredRenders(stored);
  }, [historyStore, renderStore]);

  const recordHistory = useCallback(
    async (job: Job, result: JobResult) => {
      // #region agent log
      agentLog({
        hypothesisId: 'C,E',
        location: 'src/App.tsx:126',
        message: 'Completion persistence started',
        data: { outputBytes: result.blob.size, historyMode: historyStore.mode, ...agentMemory() },
      });
      // #endregion
      const entry = await historyStore.add({
        original_filename: job.name,
        output_filename: result.filename,
        codec: CODECS[job.options.codec].shortLabel,
        bitrate: `${effectiveBitrateKbps(job.options)}k`,
        sample_rate: String(job.options.sampleRate),
        channels: LAYOUTS[job.options.layout].label,
        file_size: result.blob.size,
        preset: job.options.preset,
        bit_depth: CODECS[job.options.codec].lossless ? job.options.bitDepth : null,
        source_size: job.size,
        duration_seconds: job.analysis?.durationSeconds ?? null,
        normalized: job.options.normalize,
        queue_use_id: job.queueUseId,
        file_identity: job.fileIdentity ?? null,
        entitled: jobIsEntitled(job, entitlements.isEntitled, paymentsEnabled),
      });

      await renderStore.put({ id: entry.id, filename: result.filename, blob: result.blob });

      await refreshHistory();
      // #region agent log
      agentLog({
        hypothesisId: 'C,E',
        location: 'src/App.tsx:157',
        message: 'Completion persistence finished',
        data: { entryId: entry.id, ...agentMemory() },
      });
      // #endregion
    },
    [historyStore, refreshHistory, renderStore, entitlements.isEntitled, paymentsEnabled]
  );

  const isJobEntitled = useCallback(
    (job: Job) => jobIsEntitled(job, entitlements.isEntitled, paymentsEnabled),
    [entitlements.isEntitled, paymentsEnabled]
  );

  /**
   * Display and action have to agree. With the gate on, a row with no identity
   * cannot be verified and stays locked; with it off, a stored render is always
   * downloadable, whatever `entitled` an older paywalled build wrote.
   */
  const isHistoryEntryUnlocked = useCallback(
    (entry: HistoryEntry) => {
      if (!paymentsEnabled) return true;
      if (!entry.queue_use_id || !entry.file_identity) return false;
      return entitlements.isEntitled(entry.queue_use_id, entry.file_identity);
    },
    [entitlements, paymentsEnabled]
  );

  const downloadFromHistory = useCallback(
    async (id: string) => {
      const entry = history.find((row) => row.id === id);
      if (!entry) return;
      if (paymentsEnabled) {
        if (!entry.queue_use_id || !entry.file_identity) {
          setNotice('That render is locked until this file is paid.');
          return;
        }
        const decision = await entitlements.canExport(entry.queue_use_id, entry.file_identity);
        if (!decision.allowed) {
          setNotice('Full download stays locked until this file is paid.');
          return;
        }
      }
      const record = await renderStore.get(id);
      if (record) download(record.blob, record.filename);
      else setNotice('That render is no longer stored in this browser.');
    },
    [entitlements, history, paymentsEnabled, renderStore]
  );

  const queue = useJobQueue({
    options,
    onCompleted: recordHistory,
    isEntitled: isJobEntitled,
    paymentsEnabled,
  });

  useEffect(() => {
    const syncPrivacy = () => setPrivacyOpen(window.location.hash === '#privacy');
    syncPrivacy();
    window.addEventListener('hashchange', syncPrivacy);
    return () => window.removeEventListener('hashchange', syncPrivacy);
  }, []);

  const closePrivacy = useCallback(() => {
    setPrivacyOpen(false);
    if (window.location.hash === '#privacy') {
      const url = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', url);
    }
  }, []);

  useEffect(() => audioEngine.subscribe(setEngineInfo), []);
  useEffect(() => warmEngineWhenIdle(), []);
  useEffect(() => void refreshHistory(), [refreshHistory]);
  useEffect(() => saveSettings(options), [options]);
  useEffect(() => savePresets(presets), [presets]);

  const refreshEntitlements = entitlements.refresh;
  const entitlementFingerprint = queue.jobs
    .filter((job) => job.queueUseId && job.fileIdentity)
    .map((job) => `${job.queueUseId}:${job.fileIdentity}`)
    .sort()
    .join('|');
  useEffect(() => {
    if (!paymentsEnabled) return;
    const ids = entitlementFingerprint
      .split('|')
      .filter(Boolean)
      .map((entry) => {
        const [queueUseId, fileIdentity] = entry.split(':');
        return { queueUseId, fileIdentity };
      })
      .filter((entry) => entry.queueUseId && entry.fileIdentity);
    if (ids.length === 0) return;
    void refreshEntitlements(ids);
  }, [entitlementFingerprint, paymentsEnabled, refreshEntitlements, entitlements.userId]);

  useEffect(() => {
    const applyFromUrl = () => {
      const patch = parseSettingsFromLocation(window.location);
      if (!patch) return;
      setOptions(applySettingsPatch(DEFAULT_OPTIONS, patch));
    };
    window.addEventListener('hashchange', applyFromUrl);
    return () => window.removeEventListener('hashchange', applyFromUrl);
  }, []);

  useEffect(() => {
    if (!engineInfo.encoders) return;
    setOptions((current) => {
      const repaired = autoRepairOptions(current, engineInfo.encoders, engineInfo.filters);
      return repaired.codec === current.codec && repaired.layout === current.layout
        ? current
        : repaired;
    });
  }, [engineInfo.encoders, engineInfo.filters]);

  const blockingIssues = [
    ...validateOptions(options, engineInfo.encoders, engineInfo.filters),
    ...queue.jobs
      .filter((job) => job.status === 'queued' && job.optionsOverride)
      .flatMap((job) =>
        validateOptions(
          effectiveJobOptions(options, job.optionsOverride),
          engineInfo.encoders,
          engineInfo.filters
        )
      ),
  ].filter((issue) => issue.level === 'error');
  const completed = queue.jobs.filter((job) => job.status === 'complete');
  const exportableCompleted = paidJobs(completed, entitlements.isEntitled, paymentsEnabled);
  const lockedCompleted = unpaidJobs(completed, entitlements.isEntitled, paymentsEnabled);
  const canProcess = queue.pendingCount > 0 && !queue.isProcessing && blockingIssues.length === 0;

  const copyShareUrl = useCallback(async () => {
    const url = buildShareUrl(options);
    try {
      await navigator.clipboard.writeText(url);
      setShareStatus('Copied. The link holds settings only — no audio.');
    } catch {
      setShareStatus(url);
    }
  }, [options]);

  const saveCompletedToFolder = useCallback(async () => {
    const picked = await pickSaveFolder();
    if (picked.status === 'cancelled') return;

    const files: FolderFile[] = [];
    const stillPreview: Job[] = [];
    for (const job of exportableCompleted) {
      if (!job.result) continue;
      if (paymentsEnabled) {
        const decision = await entitlements.canExport(job.queueUseId, job.fileIdentity ?? '');
        if (!decision.allowed) continue;
        // A file paid for after an unpaid run still holds the capped bytes.
        if (jobNeedsFullEncode(job, true, paymentsEnabled)) {
          stillPreview.push(job);
          continue;
        }
      }
      files.push({
        filename: job.result.filename,
        data: await job.result.blob.arrayBuffer(),
        mimeType: job.result.blob.type,
      });
    }
    if (stillPreview.length > 0) {
      stillPreview.forEach((job) => queue.retry(job.id));
    }
    if (files.length === 0) {
      setNotice(
        stillPreview.length > 0
          ? 'Those files are paid but still hold preview bytes. They are back in the queue for a full encode.'
          : paymentsEnabled
            ? 'Save to folder includes only paid files. Nothing in this batch is unlocked yet.'
            : 'There is no finished render to save yet.'
      );
      return;
    }

    if (picked.status === 'picked' && picked.directory) {
      const written = await writeFilesToFolder(picked.directory, files);
      written.remaining.forEach((file) => downloadBuffer(file.data, file.filename, file.mimeType));
      if (written.remaining.length === 0) {
        setNotice(`Saved ${written.count} file${written.count === 1 ? '' : 's'} to the chosen folder.`);
      } else if (written.count > 0) {
        setNotice(
          `Saved ${written.count} file${written.count === 1 ? '' : 's'}; the rest were downloaded. ${written.error ?? ''}`
        );
      } else {
        setNotice(written.error ?? 'Could not save to that folder.');
      }
      return;
    }

    files.forEach((file) => downloadBuffer(file.data, file.filename, file.mimeType));
    if (picked.status === 'unsupported') {
      setNotice('This browser has no folder picker, so files were downloaded instead.');
    } else {
      setNotice(picked.error ?? 'Could not save to that folder, so files were downloaded instead.');
    }
  }, [entitlements, exportableCompleted, paymentsEnabled, queue]);

  const downloadJob = useCallback(
    async (job: Job): Promise<boolean> => {
      if (!job.result) return false;
      if (paymentsEnabled) {
        const decision = await entitlements.canExport(job.queueUseId, job.fileIdentity ?? '');
        if (!decision.allowed) {
          setNotice('Download stays locked until this file is paid.');
          return false;
        }
        if (jobNeedsFullEncode(job, true, paymentsEnabled)) {
          setNotice('This file is paid. Encode the full length, then download.');
          queue.retry(job.id);
          return false;
        }
      }
      download(job.result.blob, job.result.filename);
      return true;
    },
    [entitlements, paymentsEnabled, queue]
  );

  const saveJobToCloud = useCallback(
    async (job: Job): Promise<boolean> => {
      if (!job.result) return false;
      if (paymentsEnabled) {
        if (jobNeedsFullEncode(job, isJobEntitled(job), paymentsEnabled)) {
          setNotice('Preview files never upload. Encode the full file after purchase, then save.');
          return false;
        }
        const decision = await entitlements.canExport(job.queueUseId, job.fileIdentity ?? '');
        if (!decision.allowed) {
          setNotice('Save to my cloud stays locked until this file is paid.');
          return false;
        }
      }
      if (!cloud.configured) {
        setNotice('Connect My Cloud to store this render. Local download still works.');
        return false;
      }
      if (cloud.kind !== 'local' && !cloud.signedIn) {
        setNotice('Sign in to save this render to your cloud. Local download still works.');
        return false;
      }
      try {
        const result = await cloud.upload({
          queueUseId: job.queueUseId,
          fileIdentity: job.fileIdentity ?? '',
          filename: job.result.filename,
          data: await job.result.blob.arrayBuffer(),
          mimeType: job.result.blob.type || 'application/octet-stream',
          codec: job.options.codec,
          layout: job.options.layout,
          sampleRate: job.options.sampleRate,
          previewSeconds: job.options.previewSeconds,
          entitled: true,
        });
        if (!result.ok) {
          setNotice(`${cloudDenyMessage(result.reason ?? 'failed')} Local download still works.`);
          return false;
        }
        return true;
      } catch (error) {
        setNotice(
          `Cloud save failed. Local download still works. ${
            error instanceof Error ? error.message : ''
          }`
        );
        return false;
      }
    },
    [cloud, entitlements, isJobEntitled, paymentsEnabled]
  );

  const downloadAndSaveToCloud = useCallback(
    async (job: Job) => {
      const downloaded = await downloadJob(job);
      if (!downloaded) return;
      await saveJobToCloud(job);
    },
    [downloadJob, saveJobToCloud]
  );

  const deleteFromCloud = useCallback(
    async (job: Job) => {
      const result = await cloud.remove(job.queueUseId);
      if (!result.ok) {
        setNotice(result.reason ?? 'Could not delete that render from the cloud.');
      }
    },
    [cloud]
  );

  const payForJobs = useCallback(
    async (jobs: Job[]) => {
      const items = checkoutLineItems(
        jobs
          .filter((job) => job.queueUseId && job.fileIdentity)
          .map((job) => ({
            queueUseId: job.queueUseId,
            fileIdentity: job.fileIdentity as string,
            name: job.name,
          }))
      );
      if (items.length === 0) {
        setNotice('This file is not ready to purchase yet.');
        return;
      }
      if (entitlements.isDevUnlockEnabled && !entitlements.isBackendConfigured) {
        setNotice('Stripe is not configured. Use Unlock this file (dev) for a local test grant.');
        return;
      }
      if (!entitlements.userId) {
        setNotice('Sign in to pay for this file. Audio never goes to Stripe.');
        return;
      }
      const result = await entitlements.createCheckout(items);
      if ('error' in result) {
        setNotice(result.error);
        return;
      }
      window.location.assign(result.url);
    },
    [entitlements]
  );

  const unlockDevJob = useCallback(
    (job: Job) => {
      if (!job.fileIdentity) {
        setNotice('Still hashing this file. Try again in a moment.');
        return;
      }
      const decision = entitlements.grantDevUnlock(job.queueUseId, job.fileIdentity);
      if (!decision.allowed) {
        setNotice('Dev unlock is off. Downloads stay locked.');
        return;
      }
      setNotice('This file is unlocked for download (dev grant). Other tracks stay locked.');
    },
    [entitlements]
  );

  const exportStems = useCallback(async (job: Job) => {
    if (!job.result) return;
    if (paymentsEnabled) {
      const decision = await entitlements.canExport(job.queueUseId, job.fileIdentity ?? '');
      if (!decision.allowed) {
        setNotice('Stems stay locked until this file is paid.');
        return;
      }
      // Splitting the pre-purchase preview would hand over a capped render.
      if (jobNeedsFullEncode(job, true, paymentsEnabled)) {
        setNotice('This file is paid. Encode the full length, then export stems.');
        queue.retry(job.id);
        return;
      }
    }
    const picked = await pickSaveFolder();
    if (picked.status === 'cancelled') return;
    setStemsJobId(job.id);
    try {
      const data = new Uint8Array(await job.result.blob.arrayBuffer());
      const stems = await audioEngine.exportStems(
        data,
        job.result.filename,
        job.options.layout
      );
      const files: FolderFile[] = stems.map((stem) => ({
        filename: stem.filename,
        data: stem.data,
        mimeType: 'audio/wav',
      }));
      if (picked.status === 'picked' && picked.directory) {
        const written = await writeFilesToFolder(picked.directory, files);
        written.remaining.forEach((file) => downloadBuffer(file.data, file.filename, file.mimeType));
        if (written.remaining.length === 0) {
          setNotice(`Wrote ${written.count} mono stems into the chosen folder.`);
        } else if (written.count > 0) {
          setNotice(
            `Wrote ${written.count} stems; the rest were downloaded. ${written.error ?? ''}`
          );
        } else {
          setNotice(written.error ?? 'Stems downloaded instead of writing to a folder.');
        }
        return;
      }
      files.forEach((file) => downloadBuffer(file.data, file.filename, file.mimeType));
      if (picked.status === 'unsupported') {
        setNotice('Folder picker unavailable — stems were downloaded as individual WAVs.');
      } else {
        setNotice(picked.error ?? 'Stems downloaded instead of writing to a folder.');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not export stems.');
    } finally {
      setStemsJobId(null);
    }
  }, [entitlements, paymentsEnabled, queue]);

  return (
    <div className="min-h-screen">
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-10 flex flex-wrap items-start justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-violet-500 shadow-lg shadow-cyan-500/20">
              <AudioWaveform className="h-7 w-7 text-slate-950" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Audio<span className="gradient-text">UpScaler</span>
              </h1>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-400">
                Upmix stereo to 4.0, 5.0, 5.1 or 7.1 and re-encode to high resolution lossless —
                entirely in your browser.{' '}
                {paymentsEnabled
                  ? "Preview a track for free; each full download is a separate payment for that file. After that file's purchase you may optionally save the paid render to your cloud — never preview files, never to Stripe."
                  : 'Render full length, download, split stems and export a whole batch to a folder with no account and no payment. Saving a render to a cloud project stays opt-in.'}{' '}
                Recipes, share URLs, folder export and a remembered music library stay on this
                device.
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <EngineBadge info={engineInfo} />
            {paymentsEnabled && entitlements.isAuthConfigured && (
              <form
                className="flex flex-wrap items-center justify-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (authEmail.trim()) void entitlements.signIn(authEmail.trim());
                }}
              >
                {entitlements.userEmail ? (
                  <>
                    <span className="text-[11px] text-slate-400">{entitlements.userEmail}</span>
                    <button
                      type="button"
                      onClick={() => void entitlements.signOut()}
                      className="text-[11px] text-slate-500 underline underline-offset-2"
                    >
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <label className="sr-only" htmlFor="pay-email">
                      Email for per-file checkout
                    </label>
                    <input
                      id="pay-email"
                      type="email"
                      required
                      value={authEmail}
                      onChange={(event) => setAuthEmail(event.target.value)}
                      placeholder="Email to pay for a file"
                      className="w-48 rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-slate-200"
                    />
                    <button
                      type="submit"
                      className="text-[11px] text-cyan-300 underline underline-offset-2"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </form>
            )}
            {paymentsEnabled && entitlements.authNotice && (
              <p className="max-w-xs text-right text-[11px] text-slate-500">{entitlements.authNotice}</p>
            )}
            <a
              href="https://github.com/CyborgCommando11/AudioUpScaler"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 text-xs text-slate-500 transition-colors hover:text-slate-300"
            >
              <Github className="h-3.5 w-3.5" />
              Source
            </a>
          </div>
        </header>

        {notice && (
          <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span className="flex-1">{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-medium underline underline-offset-2"
            >
              Dismiss
            </button>
          </div>
        )}

        {privacyOpen ? (
          <PrivacyPanel onClose={closePrivacy} paymentsEnabled={paymentsEnabled} />
        ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-6">
            <section className="panel p-6">
              <DropZone onFiles={queue.addFiles} disabled={queue.isProcessing} />
              <LibraryFolder onFiles={queue.addFiles} disabled={queue.isProcessing} />

              {queue.jobs.length > 0 && (
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
                  {queue.isProcessing ? (
                    <button
                      type="button"
                      onClick={queue.cancel}
                      className="flex items-center gap-2 rounded-xl bg-rose-500/90 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500"
                    >
                      <StopCircle className="h-4 w-4" />
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={queue.processQueue}
                      disabled={!canProcess}
                      className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-transform enabled:hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Play className="h-4 w-4" />
                      {queue.pendingCount > 0
                        ? `Process ${queue.pendingCount} file${queue.pendingCount === 1 ? '' : 's'}`
                        : 'Nothing queued'}
                    </button>
                  )}

                  {exportableCompleted.length > 1 && (
                    <button
                      type="button"
                      data-testid="download-all"
                      onClick={() =>
                        exportableCompleted.forEach((job, index) =>
                          job.result
                            ? setTimeout(() => void downloadJob(job), index * 350)
                            : undefined
                        )
                      }
                      className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/30"
                    >
                      <Download className="h-4 w-4" />
                      Download all ({exportableCompleted.length}
                      {paymentsEnabled ? ' paid' : ''})
                    </button>
                  )}

                  {paymentsEnabled && lockedCompleted.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void payForJobs(lockedCompleted)}
                      className="flex items-center gap-2 rounded-xl border border-amber-400/40 px-4 py-2.5 text-sm font-medium text-amber-100 transition-colors hover:border-amber-300/60"
                    >
                      Pay for {lockedCompleted.length} file{lockedCompleted.length === 1 ? '' : 's'}
                    </button>
                  )}

                  {exportableCompleted.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void saveCompletedToFolder()}
                      className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/30"
                    >
                      <FolderOpen className="h-4 w-4" />
                      Save to folder
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={queue.clearFinished}
                    disabled={queue.isProcessing}
                    className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:border-white/25 hover:text-slate-200 disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                    Clear finished
                  </button>

                  {queue.totalDurationSeconds > 0 && (
                    <span className="ml-auto text-xs text-slate-500">
                      {queue.jobs.length} file{queue.jobs.length === 1 ? '' : 's'} ·{' '}
                      {formatDuration(queue.totalDurationSeconds)} total
                    </span>
                  )}
                </div>
              )}
            </section>

            {queue.jobs.length === 0 ? (
              <section className="panel flex flex-col items-center gap-3 px-6 py-14 text-center">
                <Sparkles className="h-8 w-8 text-slate-600" />
                <h2 className="text-lg font-semibold text-slate-300">The queue is empty</h2>
                <p className="max-w-md text-sm leading-relaxed text-slate-500">
                  Add files, or remember a music folder to re-open later. Queued files survive a
                  refresh. Every file is upmixed and re-encoded locally with FFmpeg compiled to
                  WebAssembly.
                </p>
              </section>
            ) : (
              <div className="space-y-4">
                {queue.jobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    batchOptions={options}
                    presets={presets}
                    compareJob={compareJobFor(job, completed)}
                    availableEncoders={engineInfo.encoders}
                    onRemove={queue.removeJob}
                    onRetry={queue.retry}
                    onOverride={queue.setJobOverride}
                    onExportStems={(target) => void exportStems(target)}
                    stemsBusy={stemsJobId === job.id}
                    paymentsEnabled={paymentsEnabled}
                    downloadLocked={!isJobEntitled(job)}
                    needsFullEncode={jobNeedsFullEncode(job, isJobEntitled(job), paymentsEnabled)}
                    onEncodeFull={(target) => queue.retry(target.id)}
                    onPay={paymentsEnabled ? (target) => void payForJobs([target]) : undefined}
                    onDevUnlock={unlockDevJob}
                    devUnlockEnabled={entitlements.isDevUnlockEnabled}
                    onDownload={(target) => void downloadJob(target)}
                    cloudLocked={!isJobEntitled(job)}
                    cloudStatus={cloud.statusFor(job.queueUseId)}
                    cloudQuota={cloud.configured ? cloud.quota : null}
                    onSaveToCloud={(target) => void saveJobToCloud(target)}
                    onDownloadAndCloud={(target) => void downloadAndSaveToCloud(target)}
                    onDeleteFromCloud={(target) => void deleteFromCloud(target)}
                  />
                ))}
              </div>
            )}

            <HistoryPanel
              entries={history}
              mode={historyMode}
              downloadableIds={storedRenders}
              entitledIds={
                new Set(history.filter(isHistoryEntryUnlocked).map((entry) => entry.id))
              }
              onDownload={downloadFromHistory}
              onClear={async () => {
                await Promise.all([historyStore.clear(), renderStore.clear()]);
                await refreshHistory();
              }}
              onRemove={async (id) => {
                await Promise.all([historyStore.remove(id), renderStore.remove(id)]);
                await refreshHistory();
              }}
            />
          </div>

          <aside className="space-y-6 lg:sticky lg:top-8 lg:h-fit">
            <CloudWizard
              kind={cloud.kind}
              hostedAvailable={cloud.hostedAvailable}
              signedIn={cloud.signedIn}
              userEmail={cloud.userEmail}
              quota={cloud.quota}
              connectError={cloud.connectError}
              authNotice={cloud.authNotice}
              paymentsEnabled={paymentsEnabled}
              credentials={cloud.credentials}
              onSaveByo={cloud.saveByo}
              onUseLocal={cloud.useLocal}
              onUseHosted={cloud.useHosted}
              onDisconnect={cloud.disconnect}
              onSignIn={(email) => void cloud.signIn(email)}
              onSignOut={() => void cloud.signOut()}
              onTestConnection={cloud.testConnection}
            />
            <section className="panel p-6">
              <h2 className="mb-6 text-lg font-semibold text-slate-100">Render settings</h2>
              <SettingsPanel
                options={options}
                onChange={(patch) => setOptions((current) => ({ ...current, ...patch }))}
                disabled={queue.isProcessing}
                availableEncoders={engineInfo.encoders}
                availableFilters={engineInfo.filters}
                totalDurationSeconds={queue.plannedDurationSeconds}
                paymentsEnabled={paymentsEnabled}
                presets={presets}
                onSavePreset={(name) => {
                  try {
                    setPresets((current) => upsertPreset(current, createPreset(name, options)));
                  } catch (error) {
                    setNotice(error instanceof Error ? error.message : 'Could not save that recipe.');
                  }
                }}
                onApplyPreset={(preset) =>
                  setOptions((current) => applySettingsPatch(current, presetApplyPatch(preset)))
                }
                onDeletePreset={(id) => setPresets((current) => removePreset(current, id))}
                onCopyShareUrl={() => void copyShareUrl()}
                shareStatus={shareStatus}
              />
            </section>
          </aside>
        </div>
        )}

        <footer className="mt-12 border-t border-white/5 pt-6 text-center text-xs text-slate-600">
          <p>
            Powered by FFmpeg compiled to WebAssembly. Every render stays on this device unless
            you press Save to my cloud.{' '}
            {paymentsEnabled
              ? 'Audio is never sent to Stripe. After a per-file purchase you may opt in to store that paid render in your cloud. Preview files never upload.'
              : 'There is no paywall in this build: full-length renders, downloads, stems and folder export need no account.'}{' '}
            <a
              href="#privacy"
              className="text-slate-400 underline underline-offset-2 hover:text-cyan-300"
            >
              Privacy
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}

export default App;
