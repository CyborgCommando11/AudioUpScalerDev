import { useCallback, useEffect, useRef, useState } from 'react';
import { Job, JobResult, ProcessingOptions, SourceStreamInfo } from '../types/audio';
import {
  analyseAudio,
  canFullDecodeOutput,
  inspectSource,
  LARGE_RENDER_METER_NOTICE,
  placeholderAnalysis,
} from '../audio/analyze';
import { LAYOUTS, renderedSeconds } from '../audio/codecs';
import {
  codecSupportsCover,
  parseAttachedPic,
  parseDurationFromLog,
  parseSourceStream,
} from '../audio/command';
import { audioEngine, CancelledError } from '../audio/engine';
import { effectiveJobOptions } from '../lib/settings';
import { isPaymentsEnabled } from '../lib/payments/config';
import { encodeOptionsForJob } from '../lib/payments/gates';
import {
  hashFileIdentityOffThread,
  newQueueUseId,
  productSettingsOf,
  settingsCanonical,
} from '../lib/payments/identity';
import {
  canPersistSource,
  QUEUE_EVICTED_NOTICE,
  QUEUE_PERSIST_FAILED_NOTICE,
  QUEUE_SKIP_PERSIST_NOTICE,
  QueueStore,
  queueStore as defaultQueueStore,
} from '../lib/queueStore';

export interface UseJobQueueOptions {
  options: ProcessingOptions;
  onCompleted?: (job: Job, result: JobResult) => void | string | Promise<void | string>;
  store?: QueueStore;
  isEntitled?: (job: Job) => boolean;
  paymentsEnabled?: boolean;
}

function createJob(file: File, options: ProcessingOptions): Job {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    file,
    name: file.name,
    size: file.size,
    status: 'queued',
    progress: 0,
    message: 'Waiting in queue',
    options,
    queueUseId: newQueueUseId(),
  };
}

function joinNotices(...parts: Array<string | undefined>): string | undefined {
  const present = parts.filter((part): part is string => Boolean(part));
  return present.length > 0 ? present.join(' ') : undefined;
}

export const COMPLETION_PERSIST_FAILED_NOTICE =
  'Render is complete and downloadable, but browser history could not save it.';

/** Reuse an exact backing buffer; copy only pooled/subarray views. */
export function exactArrayBuffer(data: Uint8Array): ArrayBuffer {
  if (
    data.buffer instanceof ArrayBuffer &&
    data.byteOffset === 0 &&
    data.byteLength === data.buffer.byteLength
  ) {
    return data.buffer;
  }
  return data.slice().buffer;
}

export function useJobQueue({
  options,
  onCompleted,
  store = defaultQueueStore,
  isEntitled,
  paymentsEnabled = isPaymentsEnabled(),
}: UseJobQueueOptions) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const jobsRef = useRef<Job[]>([]);
  const optionsRef = useRef(options);
  const cancelledRef = useRef(false);
  const completedRef = useRef(onCompleted);
  const storeRef = useRef(store);
  const entitledRef = useRef(isEntitled);
  const paymentsEnabledRef = useRef(paymentsEnabled);
  const jobEpochRef = useRef(new Map<string, number>());
  const overrideEpochRef = useRef(new Map<string, number>());
  const inspectTailRef = useRef(Promise.resolve());

  jobsRef.current = jobs;
  optionsRef.current = options;
  completedRef.current = onCompleted;
  storeRef.current = store;
  entitledRef.current = isEntitled;
  paymentsEnabledRef.current = paymentsEnabled;

  const patchJob = useCallback((id: string, patch: Partial<Job>) => {
    setJobs((current) => current.map((job) => (job.id === id ? { ...job, ...patch } : job)));
  }, []);

  const persistMeta = useCallback(async (id: string, patch: Partial<Job>) => {
    await storeRef.current.updateMeta(id, {
      status: patch.status,
      message: patch.message,
      notice: patch.notice,
      error: patch.error,
      analysis: patch.analysis,
      source: patch.source,
      options: patch.options,
      optionsOverride: patch.optionsOverride,
      queueUseId: patch.queueUseId,
      fileIdentity: patch.fileIdentity,
    });
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const restored = await storeRef.current.restore();
      if (cancelled || restored.length === 0) return;

      setJobs((current) => {
        if (current.length === 0) return restored;
        const have = new Set(current.map((job) => job.id));
        return [...restored.filter((job) => !have.has(job.id)), ...current];
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [store]);

  const jobAlive = useCallback((id: string, epoch: number) => {
    return (jobEpochRef.current.get(id) ?? 0) === epoch && jobsRef.current.some((job) => job.id === id);
  }, []);

  const markEvicted = useCallback(
    (ids: string[]) => {
      ids.forEach((id) => {
        if (jobsRef.current.some((job) => job.id === id)) {
          patchJob(id, { notice: joinNotices(QUEUE_EVICTED_NOTICE) });
        }
      });
    },
    [patchJob]
  );

  const inspectJob = useCallback(
    async (job: Job) => {
      const epoch = jobEpochRef.current.get(job.id) ?? 0;
      const persistable = canPersistSource(job.size);

      if (persistable) {
        if (!jobAlive(job.id, epoch)) return;
        const latest = jobsRef.current.find((entry) => entry.id === job.id) ?? job;
        const result = await storeRef.current.put({
          id: job.id,
          file: job.file,
          status: latest.status,
          message: latest.message,
          notice: latest.notice,
          error: latest.error,
          options: latest.options,
          optionsOverride: latest.optionsOverride,
          queueUseId: latest.queueUseId,
          fileIdentity: latest.fileIdentity,
        });
        if (!jobAlive(job.id, epoch)) {
          await storeRef.current.remove(job.id);
          return;
        }
        markEvicted(result.evicted);
        if (!result.stored) {
          patchJob(job.id, {
            notice: joinNotices(latest.notice, QUEUE_PERSIST_FAILED_NOTICE),
          });
        } else {
          const current = jobsRef.current.find((entry) => entry.id === job.id);
          if (current && jobAlive(job.id, epoch)) {
            await persistMeta(job.id, {
              optionsOverride: current.optionsOverride,
              options: current.options,
              notice: current.notice,
              error: current.error,
              status: current.status,
              message: current.message,
            });
          }
        }
      }

      const inspected = await inspectSource(job.file, (file) => audioEngine.probe(file));
      if (!jobAlive(job.id, epoch)) return;

      const persistNotice = persistable
        ? jobsRef.current.find((entry) => entry.id === job.id)?.notice
        : QUEUE_SKIP_PERSIST_NOTICE;
      const notice = joinNotices(inspected.notice, persistNotice);

      const live = jobsRef.current.find((entry) => entry.id === job.id) ?? job;
      const canonical = settingsCanonical(
        productSettingsOf(effectiveJobOptions(optionsRef.current, live.optionsOverride))
      );
      let fileIdentity = live.fileIdentity;
      if (paymentsEnabledRef.current) {
        try {
          const bytes = await job.file.arrayBuffer();
          if (!jobAlive(job.id, epoch)) return;
          fileIdentity = await hashFileIdentityOffThread(bytes, canonical);
        } catch {
          fileIdentity = live.fileIdentity;
        }
      }

      if (!jobAlive(job.id, epoch)) return;

      const patch = { ...inspected, notice, fileIdentity };
      patchJob(job.id, patch);
      if (persistable && jobAlive(job.id, epoch)) {
        const current = jobsRef.current.find((entry) => entry.id === job.id);
        await persistMeta(job.id, {
          ...patch,
          optionsOverride: current?.optionsOverride,
          options: current?.options,
        });
        if (!jobAlive(job.id, epoch)) await storeRef.current.remove(job.id);
      }
    },
    [jobAlive, markEvicted, patchJob, persistMeta]
  );

  const addFiles = useCallback(
    (files: File[]) => {
      const created = files.map((file) => createJob(file, optionsRef.current));
      setJobs((current) => [...current, ...created]);
      created.forEach((job) => {
        inspectTailRef.current = inspectTailRef.current
          .then(() => inspectJob(job))
          .catch(() => undefined);
      });
    },
    [inspectJob]
  );

  const removeJob = useCallback((id: string) => {
    jobEpochRef.current.set(id, (jobEpochRef.current.get(id) ?? 0) + 1);
    setJobs((current) => {
      const target = current.find((job) => job.id === id);
      if (target?.result) URL.revokeObjectURL(target.result.url);
      return current.filter((job) => job.id !== id);
    });
    void storeRef.current.remove(id);
  }, []);

  const clearFinished = useCallback(() => {
    setJobs((current) => {
      const finished = current.filter(
        (job) => job.status === 'complete' || job.status === 'error' || job.status === 'cancelled'
      );
      finished.forEach((job) => {
        if (job.result) URL.revokeObjectURL(job.result.url);
        jobEpochRef.current.set(job.id, (jobEpochRef.current.get(job.id) ?? 0) + 1);
        void storeRef.current.remove(job.id);
      });
      return current.filter((job) => !finished.includes(job));
    });
  }, []);

  const setJobOverride = useCallback(
    (id: string, override: Partial<ProcessingOptions> | undefined) => {
      const current = jobsRef.current.find((entry) => entry.id === id);
      const optionsOverride =
        override === undefined
          ? null
          : Object.keys(override).length === 0
            ? null
            : { ...(current?.optionsOverride ?? {}), ...override };
      const previousCanonical = current
        ? settingsCanonical(
            productSettingsOf(effectiveJobOptions(optionsRef.current, current.optionsOverride))
          )
        : '';
      const nextCanonical = settingsCanonical(
        productSettingsOf(effectiveJobOptions(optionsRef.current, optionsOverride))
      );
      patchJob(id, { optionsOverride });
      void persistMeta(id, { optionsOverride });

      if (!current || previousCanonical === nextCanonical) return;

      const epoch = (overrideEpochRef.current.get(id) ?? 0) + 1;
      overrideEpochRef.current.set(id, epoch);

      if (paymentsEnabledRef.current) void (async () => {
        try {
          const bytes = await current.file.arrayBuffer();
          const fileIdentity = await hashFileIdentityOffThread(bytes, nextCanonical);
          if (overrideEpochRef.current.get(id) !== epoch) return;
          patchJob(id, { fileIdentity });
          await persistMeta(id, { fileIdentity });
        } catch {
          // Identity stays at the last known hash; downloads remain locked.
        }
      })();
    },
    [patchJob, persistMeta]
  );

  const runJob = useCallback(
    async (job: Job) => {
      const latestBefore = jobsRef.current.find((entry) => entry.id === job.id) ?? job;
      const entitled = entitledRef.current?.(latestBefore) ?? false;
      const jobOptions = encodeOptionsForJob(
        effectiveJobOptions(optionsRef.current, latestBefore.optionsOverride),
        entitled,
        paymentsEnabledRef.current
      );

      patchJob(job.id, {
        status: 'analyzing',
        progress: 0,
        message: 'Inspecting source audio',
        options: jobOptions,
        error: undefined,
      });
      await persistMeta(job.id, {
        status: 'analyzing',
        message: 'Inspecting source audio',
        options: jobOptions,
      });

      const analysis = job.analysis;
      let inspectedAnalysis = analysis;
      if (!analysis) {
        const inspected = await inspectSource(job.file, (file) => audioEngine.probe(file));
        inspectedAnalysis = inspected.analysis ?? analysis;
        if (inspected.analysis || inspected.source || inspected.notice) {
          patchJob(job.id, inspected);
        }
      }

      const latest = jobsRef.current.find((entry) => entry.id === job.id);
      let knownAnalysis = latest?.analysis ?? inspectedAnalysis ?? analysis;

      patchJob(job.id, { status: 'loading', message: 'Starting the FFmpeg engine' });

      let sourceInfo: SourceStreamInfo | undefined = latest?.source;
      let durationSeconds = knownAnalysis?.durationSeconds ?? 0;

      const result = await audioEngine.run(job.file, jobOptions, {
        durationSeconds:
          durationSeconds > 0 ? renderedSeconds(jobOptions, durationSeconds) : undefined,
        copyCover:
          (sourceInfo?.hasCover ?? job.source?.hasCover) !== false &&
          codecSupportsCover(jobOptions.codec),
        onProgress: (progress) => {
          patchJob(job.id, {
            status: 'processing',
            progress,
            message: progress >= 100 ? 'Finalizing output' : 'Rendering channels',
          });
        },
        onLog: (line) => {
          if (!sourceInfo) {
            const parsed = parseSourceStream(line);
            if (parsed) {
              sourceInfo = parsed;
              patchJob(job.id, { source: parsed });
            }
          }
          if (sourceInfo && parseAttachedPic(line) && !sourceInfo.hasCover) {
            sourceInfo = { ...sourceInfo, hasCover: true };
            patchJob(job.id, { source: sourceInfo });
          }
          if (durationSeconds <= 0) {
            const parsedDuration = parseDurationFromLog(line);
            if (parsedDuration != null && parsedDuration > 0) {
              durationSeconds = parsedDuration;
              const current = jobsRef.current.find((entry) => entry.id === job.id);
              knownAnalysis = current?.analysis
                ? { ...current.analysis, durationSeconds: parsedDuration }
                : { ...placeholderAnalysis(parsedDuration), durationSeconds: parsedDuration };
              patchJob(job.id, {
                analysis: knownAnalysis,
              });
            }
          }
        },
      });

      const outputBuffer = exactArrayBuffer(result.data);
      const blob = new Blob([outputBuffer], { type: result.mimeType });
      const outputDuration = renderedSeconds(jobOptions, durationSeconds);
      const fullDecodeSafe = canFullDecodeOutput(
        outputDuration,
        jobOptions.sampleRate,
        LAYOUTS[jobOptions.layout].channels
      );
      const outputAnalysis = fullDecodeSafe
        ? await analyseAudio(blob, 240, { maxBytes: blob.size })
        : null;
      const resultUrl = URL.createObjectURL(blob);

      const jobResult: JobResult = {
        blob,
        data: outputBuffer,
        filename: result.filename,
        url: resultUrl,
        peaks: outputAnalysis?.peaks ?? [],
        channelPeaks: outputAnalysis?.channelPeaks ?? [],
        elapsedMs: result.elapsedMs,
      };

      const analysisForHistory = knownAnalysis ?? undefined;

      patchJob(job.id, {
        status: 'complete',
        progress: 100,
        message: result.fellBackToMatrix
          ? 'Complete (advanced graph unsupported, matrix used)'
          : 'Complete',
        result: jobResult,
        notice: joinNotices(
          jobsRef.current.find((entry) => entry.id === job.id)?.notice,
          fullDecodeSafe ? undefined : LARGE_RENDER_METER_NOTICE
        ),
      });

      jobEpochRef.current.set(job.id, (jobEpochRef.current.get(job.id) ?? 0) + 1);
      void storeRef.current.remove(job.id).catch(() => {
        patchJob(job.id, {
          notice: joinNotices(
            jobsRef.current.find((entry) => entry.id === job.id)?.notice,
            COMPLETION_PERSIST_FAILED_NOTICE
          ),
        });
      });

      const completed = completedRef.current;
      if (completed) {
        void Promise.resolve(
          completed({ ...job, options: jobOptions, analysis: analysisForHistory }, jobResult)
        )
          .then((completionNotice) => {
            if (!completionNotice) return;
            patchJob(job.id, {
              notice: joinNotices(
                jobsRef.current.find((entry) => entry.id === job.id)?.notice,
                completionNotice
              ),
            });
          })
          .catch(() => {
            patchJob(job.id, {
              notice: joinNotices(
                jobsRef.current.find((entry) => entry.id === job.id)?.notice,
                COMPLETION_PERSIST_FAILED_NOTICE
              ),
            });
          });
      }
    },
    [patchJob, persistMeta]
  );

  const processQueue = useCallback(async () => {
    if (isProcessing) return;

    cancelledRef.current = false;
    setIsProcessing(true);

    try {
      for (;;) {
        if (cancelledRef.current) break;

        const next = jobsRef.current.find((job) => job.status === 'queued');
        if (!next) break;

        try {
          await runJob(next);
        } catch (error) {
          if (error instanceof CancelledError || cancelledRef.current) {
            patchJob(next.id, {
              status: 'cancelled',
              progress: 0,
              message: 'Cancelled',
            });
            await persistMeta(next.id, { status: 'cancelled', message: 'Cancelled' });
            break;
          }
          const message = error instanceof Error ? error.message : 'Unknown processing error';
          patchJob(next.id, {
            status: 'error',
            progress: 0,
            message: 'Failed',
            error: message,
          });
          await persistMeta(next.id, { status: 'error', message: 'Failed', error: message });
        }
      }
    } finally {
      setIsProcessing(false);
    }
  }, [isProcessing, patchJob, persistMeta, runJob]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    audioEngine.cancel();
  }, []);

  const retry = useCallback(
    (id: string) => {
      setJobs((current) =>
        current.map((job) => {
          if (job.id !== id) return job;
          if (job.result) URL.revokeObjectURL(job.result.url);

          return {
            ...job,
            status: 'queued',
            progress: 0,
            message: 'Waiting in queue',
            error: undefined,
            result: undefined,
            source: undefined,
          };
        })
      );
      void persistMeta(id, { status: 'queued', message: 'Waiting in queue' });
    },
    [persistMeta]
  );

  useEffect(
    () => () => {
      jobsRef.current.forEach((job) => job.result && URL.revokeObjectURL(job.result.url));
    },
    []
  );

  const pendingCount = jobs.filter((job) => job.status === 'queued').length;
  const totalDurationSeconds = jobs.reduce(
    (total, job) => total + (job.analysis?.durationSeconds ?? 0),
    0
  );
  /** Audio the current settings would actually encode, honouring the preview limit. */
  const plannedDurationSeconds = jobs.reduce((total, job) => {
    const entitled = entitledRef.current?.(job) ?? false;
    const jobOptions = encodeOptionsForJob(
      effectiveJobOptions(options, job.optionsOverride),
      entitled,
      paymentsEnabled
    );
    return total + renderedSeconds(jobOptions, job.analysis?.durationSeconds ?? 0);
  }, 0);

  return {
    jobs,
    isProcessing,
    pendingCount,
    totalDurationSeconds,
    plannedDurationSeconds,
    addFiles,
    removeJob,
    clearFinished,
    processQueue,
    cancel,
    retry,
    setJobOverride,
  };
}
