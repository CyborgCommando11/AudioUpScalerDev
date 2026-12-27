import { useCallback, useEffect, useRef, useState } from 'react';
import { Job, JobResult, ProcessingOptions, SourceStreamInfo } from '../types/audio';
import { analyseAudio } from '../audio/analyze';
import { renderedSeconds } from '../audio/codecs';
import { audioEngine, CancelledError } from '../audio/engine';
import { parseSourceStream } from '../audio/command';

export interface UseJobQueueOptions {
  options: ProcessingOptions;
  onCompleted?: (job: Job, result: JobResult) => void;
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
  };
}

export function useJobQueue({ options, onCompleted }: UseJobQueueOptions) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const jobsRef = useRef<Job[]>([]);
  const optionsRef = useRef(options);
  const cancelledRef = useRef(false);
  const completedRef = useRef(onCompleted);

  jobsRef.current = jobs;
  optionsRef.current = options;
  completedRef.current = onCompleted;

  const patchJob = useCallback((id: string, patch: Partial<Job>) => {
    setJobs((current) => current.map((job) => (job.id === id ? { ...job, ...patch } : job)));
  }, []);

  const addFiles = useCallback(
    (files: File[]) => {
      const created = files.map((file) => createJob(file, optionsRef.current));
      setJobs((current) => [...current, ...created]);

      created.forEach(async (job) => {
        const analysis = await analyseAudio(job.file);
        if (analysis) patchJob(job.id, { analysis });
      });
    },
    [patchJob]
  );

  const removeJob = useCallback((id: string) => {
    setJobs((current) => {
      const target = current.find((job) => job.id === id);
      if (target?.result) URL.revokeObjectURL(target.result.url);
      return current.filter((job) => job.id !== id);
    });
  }, []);

  const clearFinished = useCallback(() => {
    setJobs((current) => {
      const finished = current.filter(
        (job) => job.status === 'complete' || job.status === 'error' || job.status === 'cancelled'
      );
      finished.forEach((job) => job.result && URL.revokeObjectURL(job.result.url));
      return current.filter((job) => !finished.includes(job));
    });
  }, []);

  const runJob = useCallback(
    async (job: Job) => {
      const jobOptions = optionsRef.current;

      patchJob(job.id, {
        status: 'analyzing',
        progress: 0,
        message: 'Inspecting source audio',
        options: jobOptions,
        error: undefined,
      });

      const analysis = job.analysis ?? (await analyseAudio(job.file));
      if (analysis) patchJob(job.id, { analysis });

      patchJob(job.id, { status: 'loading', message: 'Starting the FFmpeg engine' });

      let sourceInfo: SourceStreamInfo | undefined;

      const result = await audioEngine.run(job.file, jobOptions, {
        durationSeconds: analysis
          ? renderedSeconds(jobOptions, analysis.durationSeconds)
          : undefined,
        onProgress: (progress) =>
          patchJob(job.id, {
            status: 'processing',
            progress,
            message: 'Rendering channels',
          }),
        onLog: (line) => {
          if (sourceInfo) return;
          const parsed = parseSourceStream(line);
          if (parsed) {
            sourceInfo = parsed;
            patchJob(job.id, { source: parsed });
          }
        },
      });

      // Copy into an owned ArrayBuffer so newer TypeScript DOM typings do not
      // reject Uint8Array<ArrayBufferLike> (which may include SharedArrayBuffer).
      const outputBytes = new Uint8Array(result.data.byteLength);
      outputBytes.set(result.data);
      const blob = new Blob([outputBytes.buffer], { type: result.mimeType });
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
          ? 'Complete (cinematic graph unsupported, matrix used)'
          : 'Complete',
        result: jobResult,
      });

      completedRef.current?.(
        { ...job, options: jobOptions, analysis: analysis ?? undefined },
        jobResult
      );
    },
    [patchJob]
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
            break;
          }
          patchJob(next.id, {
            status: 'error',
            progress: 0,
            message: 'Failed',
            error: error instanceof Error ? error.message : 'Unknown processing error',
          });
        }
      }
    } finally {
      setIsProcessing(false);
    }
  }, [isProcessing, patchJob, runJob]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    audioEngine.cancel();
  }, []);

  const retry = useCallback((id: string) => {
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
  }, []);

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
  const plannedDurationSeconds = jobs.reduce(
    (total, job) => total + renderedSeconds(options, job.analysis?.durationSeconds ?? 0),
    0
  );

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
  };
}
