import { useCallback, useEffect, useRef, useState } from 'react';
import { Job, JobResult, ProcessingOptions, SourceStreamInfo } from '../types/audio';
import { analyseAudio, inspectSource, placeholderAnalysis } from '../audio/analyze';
import { renderedSeconds } from '../audio/codecs';
import { parseAttachedPic, parseDurationFromLog, parseSourceStream } from '../audio/command';
import { audioEngine, CancelledError } from '../audio/engine';
import { effectiveJobOptions } from '../lib/settings';
import { encodeOptionsForJob } from '../lib/payments/gates';
import {
  hashFileIdentityOffThread,
  newQueueUseId,
  productSettingsOf,
  settingsCanonical,
} from '../lib/payments/identity';
import {
  canPersistSource,
  QUEUE_SKIP_PERSIST_NOTICE,
  QueueStore,
  queueStore as defaultQueueStore,
} from '../lib/queueStore';

export interface UseJobQueueOptions {
  options: ProcessingOptions;
  onCompleted?: (job: Job, result: JobResult) => void;
  store?: QueueStore;
  isEntitled?: (job: Job) => boolean;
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

export function useJobQueue({
  options,
  onCompleted,
  store = defaultQueueStore,
  isEntitled,
}: UseJobQueueOptions) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const jobsRef = useRef<Job[]>([]);
  const optionsRef = useRef(options);
  const cancelledRef = useRef(false);
  const completedRef = useRef(onCompleted);
  const storeRef = useRef(store);
  const entitledRef = useRef(isEntitled);

  jobsRef.current = jobs;
  optionsRef.current = options;
  completedRef.current = onCompleted;
  storeRef.current = store;
  entitledRef.current = isEntitled;

  const patchJob = useCallback((id: string, patch: Partial<Job>) => {
    setJobs((current) => current.map((job) => (job.id === id ? { ...job, ...patch } : job)));
  }, []);

  const persistMeta = useCallback(async (id: string, patch: Partial<Job>) => {
    await storeRef.current.updateMeta(id, {
      status: patch.status,
      message: patch.message,
      notice: patch.notice,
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

  const inspectJob = useCallback(
    async (job: Job) => {
      const persistable = canPersistSource(job.size);
      const latest = jobsRef.current.find((entry) => entry.id === job.id) ?? job;
      if (persistable) {
        await storeRef.current.put({
          id: job.id,
          file: job.file,
          status: latest.status,
          message: latest.message,
          options: latest.options,
          optionsOverride: latest.optionsOverride,
          queueUseId: latest.queueUseId,
          fileIdentity: latest.fileIdentity,
        });
      }

      const inspected = await inspectSource(job.file, (file) => audioEngine.probe(file));
      const notice = joinNotices(
        inspected.notice,
        persistable ? undefined : QUEUE_SKIP_PERSIST_NOTICE
      );

      const live = jobsRef.current.find((entry) => entry.id === job.id) ?? latest;
      const canonical = settingsCanonical(
        productSettingsOf(effectiveJobOptions(optionsRef.current, live.optionsOverride))
      );
      let fileIdentity = live.fileIdentity;
      try {
        const bytes = await job.file.arrayBuffer();
        fileIdentity = await hashFileIdentityOffThread(bytes, canonical);
      } catch {
        fileIdentity = live.fileIdentity;
      }

      const patch = { ...inspected, notice, fileIdentity };
      patchJob(job.id, patch);
      if (persistable) await persistMeta(job.id, patch);
    },
    [patchJob, persistMeta]
  );

  const addFiles = useCallback(
    (files: File[]) => {
      const created = files.map((file) => createJob(file, optionsRef.current));
      setJobs((current) => [...current, ...created]);
      created.forEach((job) => {
        void inspectJob(job);
      });
    },
    [inspectJob]
  );

  const removeJob = useCallback((id: string) => {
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
        void storeRef.current.remove(job.id);
      });
      return current.filter((job) => !finished.includes(job));
    });
  }, []);

  const setJobOverride = useCallback(
    (id: string, override: Partial<ProcessingOptions> | undefined) => {
      const optionsOverride =
        override && Object.keys(override).length > 0 ? override : null;
      const current = jobsRef.current.find((entry) => entry.id === id);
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

      void (async () => {
        try {
          const bytes = await current.file.arrayBuffer();
          const fileIdentity = await hashFileIdentityOffThread(bytes, nextCanonical);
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
        entitled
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
      if (!analysis) {
        const inspected = await inspectSource(job.file, (file) => audioEngine.probe(file));
        if (inspected.analysis || inspected.source || inspected.notice) {
          patchJob(job.id, inspected);
        }
      }

      const latest = jobsRef.current.find((entry) => entry.id === job.id);
      const knownAnalysis = latest?.analysis ?? analysis;

      patchJob(job.id, { status: 'loading', message: 'Starting the FFmpeg engine' });

      let sourceInfo: SourceStreamInfo | undefined = latest?.source;
      let durationSeconds = knownAnalysis?.durationSeconds ?? 0;

      const result = await audioEngine.run(job.file, jobOptions, {
        durationSeconds:
          durationSeconds > 0 ? renderedSeconds(jobOptions, durationSeconds) : undefined,
        copyCover: Boolean(sourceInfo?.hasCover ?? job.source?.hasCover),
        onProgress: (progress) =>
          patchJob(job.id, {
            status: 'processing',
            progress,
            message: 'Rendering channels',
          }),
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
              patchJob(job.id, {
                analysis: current?.analysis
                  ? { ...current.analysis, durationSeconds: parsedDuration }
                  : { ...placeholderAnalysis(parsedDuration), durationSeconds: parsedDuration },
              });
            }
          }
        },
      });

      const blob = new Blob([result.data], { type: result.mimeType });
      const outputAnalysis = await analyseAudio(blob);

      const jobResult: JobResult = {
        blob,
        filename: result.filename,
        url: URL.createObjectURL(blob),
        peaks: outputAnalysis?.peaks ?? [],
        channelPeaks: outputAnalysis?.channelPeaks ?? [],
        elapsedMs: result.elapsedMs,
      };

      patchJob(job.id, {
        status: 'complete',
        progress: 100,
        message: result.fellBackToMatrix
          ? 'Complete (advanced graph unsupported, matrix used)'
          : 'Complete',
        result: jobResult,
      });

      await storeRef.current.remove(job.id);

      completedRef.current?.(
        { ...job, options: jobOptions, analysis: knownAnalysis ?? undefined },
        jobResult
      );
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
          await persistMeta(next.id, { status: 'error', message: 'Failed' });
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
      entitled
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
