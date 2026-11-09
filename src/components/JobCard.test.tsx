import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { JobCard } from './JobCard';
import { DEFAULT_OPTIONS } from '../audio/codecs';
import { Job } from '../types/audio';

function makeJob(patch: Partial<Job> = {}): Job {
  return {
    id: 'job-1',
    file: new File(['audio'], 'track.mp3', { type: 'audio/mpeg' }),
    name: 'track.mp3',
    size: 1024 * 500,
    status: 'queued',
    progress: 0,
    message: 'Waiting in queue',
    options: { ...DEFAULT_OPTIONS },
    queueUseId: 'use-job-1',
    ...patch,
  };
}

function renderCard(job: Job) {
  const onRemove = vi.fn();
  const onDownload = vi.fn();
  const onRetry = vi.fn();

  render(<JobCard job={job} onRemove={onRemove} onDownload={onDownload} onRetry={onRetry} downloadLocked={false} />);
  return { onRemove, onDownload, onRetry };
}

const completedJob = (patch: Partial<Job> = {}) =>
  makeJob({
    status: 'complete',
    progress: 100,
    message: 'Complete',
    source: { codec: 'mp3', sampleRate: 44100, layout: 'stereo', bitrateKbps: 320 },
    result: {
      blob: new Blob(['x'.repeat(2048)]),
      filename: 'track_7.1_96kHz_24bit.flac',
      url: 'blob:result',
      peaks: [0.2, 0.8],
      channelPeaks: [0.9, 0.9, 0.5, 0.1, 0.7, 0.7, 0.7, 0.7],
      elapsedMs: 1500,
    },
    ...patch,
  });

describe('JobCard', () => {
  it('shows what FFmpeg read and what it wrote', () => {
    renderCard(completedJob());

    expect(screen.getByText('44.1 kHz · stereo · MP3')).toBeInTheDocument();
    expect(screen.getByText('96 kHz · 7.1 · 24-bit FLAC')).toBeInTheDocument();
  });

  it('describes a lossy target by its bitrate instead of bit depth', () => {
    renderCard(
      completedJob({
        options: { ...DEFAULT_OPTIONS, codec: 'aac', bitrateKbps: 512, sampleRate: 48000 },
      })
    );

    expect(screen.getByText('48 kHz · 7.1 · 512 kbps AAC')).toBeInTheDocument();
  });

  it('shows PCM sources without their decoder suffix', () => {
    renderCard(
      completedJob({
        source: { codec: 'pcm_s16le', sampleRate: 48000, layout: 'stereo', bitrateKbps: 1536 },
      })
    );

    expect(screen.getByText('48 kHz · stereo · PCM')).toBeInTheDocument();
  });

  it('omits the conversion summary until FFmpeg has reported the source', () => {
    renderCard(completedJob({ source: undefined }));
    expect(screen.queryByText(/kHz · stereo/)).not.toBeInTheDocument();
  });

  it('reports the encode result', () => {
    renderCard(completedJob());

    expect(screen.getByText('1.5 s')).toBeInTheDocument();
    expect(screen.getByText('2.0 KB')).toBeInTheDocument();
    expect(screen.getByText('track_7.1_96kHz_24bit.flac')).toBeInTheDocument();
  });

  it('meters every rendered channel', () => {
    renderCard(completedJob());

    expect(screen.getByText('Channel peaks')).toBeInTheDocument();
    expect(screen.getAllByRole('meter')).toHaveLength(8);
    expect(screen.getByRole('meter', { name: 'LFE peak level' })).toHaveAttribute(
      'aria-valuenow',
      '-20'
    );
  });

  it('downloads the render on request', async () => {
    const user = userEvent.setup();
    const { onDownload } = renderCard(completedJob());

    await user.click(screen.getByRole('button', { name: /Download locally/ }));
    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it('keeps Download locked until that file is paid', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();
    const onPay = vi.fn();
    render(
      <JobCard
        job={completedJob()}
        onRemove={vi.fn()}
        onDownload={onDownload}
        onRetry={vi.fn()}
        downloadLocked
        onPay={onPay}
      />
    );

    expect(screen.getByRole('button', { name: /Download locked/ })).toBeDisabled();
    expect(screen.getByText(/This is a free preview/)).toBeInTheDocument();
    const lockedCloud = screen.getByRole('button', { name: /Save to my cloud/ });
    expect(lockedCloud).toBeDisabled();
    expect(lockedCloud).toHaveAttribute('aria-describedby', 'job-1-entitlement');
    expect(screen.getByRole('button', { name: /^Pay to download$/ })).toHaveAttribute(
      'aria-describedby',
      'job-1-entitlement'
    );

    await user.click(screen.getByRole('button', { name: /^Pay to download$/ }));
    expect(onPay).toHaveBeenCalledTimes(1);
    expect(onDownload).not.toHaveBeenCalled();
  });

  it('unlocks Download after a per-file grant', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();
    const onDevUnlock = vi.fn();
    const { rerender } = render(
      <JobCard
        job={completedJob()}
        onRemove={vi.fn()}
        onDownload={onDownload}
        onRetry={vi.fn()}
        downloadLocked
        onDevUnlock={onDevUnlock}
        devUnlockEnabled
      />
    );

    await user.click(screen.getByRole('button', { name: /Unlock this file \(dev\)/ }));
    expect(onDevUnlock).toHaveBeenCalledTimes(1);

    rerender(
      <JobCard
        job={completedJob()}
        onRemove={vi.fn()}
        onDownload={onDownload}
        onRetry={vi.fn()}
        downloadLocked={false}
      />
    );

    await user.click(screen.getByRole('button', { name: /Download locally/ }));
    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it('offers Save to my cloud and Both on a paid full render', async () => {
    const user = userEvent.setup();
    const onSaveToCloud = vi.fn();
    const onDownloadAndCloud = vi.fn();
    const onDownload = vi.fn();
    render(
      <JobCard
        job={completedJob({ options: { ...DEFAULT_OPTIONS, previewSeconds: 0 } })}
        onRemove={vi.fn()}
        onDownload={onDownload}
        onRetry={vi.fn()}
        downloadLocked={false}
        cloudLocked={false}
        cloudStatus="idle"
        onSaveToCloud={onSaveToCloud}
        onDownloadAndCloud={onDownloadAndCloud}
      />
    );

    await user.click(screen.getByRole('button', { name: /^Save to my cloud$/ }));
    expect(onSaveToCloud).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: /^Both$/ }));
    expect(onDownloadAndCloud).toHaveBeenCalledTimes(1);
    expect(onDownload).not.toHaveBeenCalled();
  });

  it('keeps Save to my cloud locked on a paid preview until the full encode', () => {
    render(
      <JobCard
        job={completedJob({ options: { ...DEFAULT_OPTIONS, previewSeconds: 30 } })}
        onRemove={vi.fn()}
        onDownload={vi.fn()}
        onRetry={vi.fn()}
        downloadLocked={false}
        needsFullEncode
        onEncodeFull={vi.fn()}
      />
    );

    expect(screen.getByTestId('cloud-preview-locked')).toBeDisabled();
    expect(screen.getByTestId('encode-full')).toBeInTheDocument();
  });

  it('shows no lock and no payment copy when payments are disabled', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();
    render(
      <JobCard
        job={completedJob({ options: { ...DEFAULT_OPTIONS, previewSeconds: 0 } })}
        onRemove={vi.fn()}
        onDownload={onDownload}
        onRetry={vi.fn()}
        onSaveToCloud={vi.fn()}
        onPay={vi.fn()}
        downloadLocked={false}
        cloudLocked={false}
        cloudStatus="idle"
        paymentsEnabled={false}
      />
    );

    expect(screen.queryByTestId('download-locked')).not.toBeInTheDocument();
    expect(screen.queryByTestId('cloud-locked')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pay to download$/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/free preview/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/paid/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('save-to-cloud')).toHaveAttribute(
      'title',
      'Uploads audio you chose to store. Nothing uploads until you press this.'
    );
    expect(screen.getByTestId('cloud-sync-status')).toHaveTextContent(
      /nothing leaves the tab until you press Save/
    );

    await user.click(screen.getByTestId('download-ready'));
    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it('offers channel stems for a completed surround render', async () => {
    const user = userEvent.setup();
    const onExportStems = vi.fn();
    render(
      <JobCard
        job={completedJob()}
        onRemove={vi.fn()}
        onDownload={vi.fn()}
        onRetry={vi.fn()}
        onExportStems={onExportStems}
        downloadLocked={false}
      />
    );

    await user.click(screen.getByRole('button', { name: /^Stems$/ }));
    expect(onExportStems).toHaveBeenCalledTimes(1);
  });

  it('lets a queued job use a different engine than the batch', async () => {
    const user = userEvent.setup();
    const onOverride = vi.fn();
    render(
      <JobCard
        job={makeJob()}
        onRemove={vi.fn()}
        onDownload={vi.fn()}
        onRetry={vi.fn()}
        onOverride={onOverride}
        batchOptions={DEFAULT_OPTIONS}
      />
    );

    expect(screen.getByText(/Uses the batch render settings/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Engine for track.mp3'), 'dialogue');
    expect(onOverride).toHaveBeenCalledWith('job-1', { preset: 'dialogue' });
  });

  it('lets a failed job go back into the queue', async () => {
    const user = userEvent.setup();
    const { onRetry } = renderCard(
      makeJob({ status: 'error', error: 'FFmpeg exited with code 1', message: 'Failed' })
    );

    expect(screen.getByText('FFmpeg exited with code 1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Return to queue/ }));
    expect(onRetry).toHaveBeenCalledWith('job-1');
  });

  it('offers the same recovery after a cancellation', async () => {
    const user = userEvent.setup();
    const { onRetry } = renderCard(makeJob({ status: 'cancelled', message: 'Cancelled' }));

    await user.click(screen.getByRole('button', { name: /Return to queue/ }));
    expect(onRetry).toHaveBeenCalledWith('job-1');
  });

  it('does not offer recovery while a render is in flight', () => {
    renderCard(makeJob({ status: 'processing', progress: 42, message: 'Rendering channels' }));

    expect(screen.queryByRole('button', { name: /Return to queue/ })).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '42');
    expect(screen.getByText('Rendering channels')).toBeInTheDocument();
  });

  it('shows Finalizing output instead of a frozen render label at 100%', () => {
    renderCard(makeJob({ status: 'processing', progress: 100, message: 'Finalizing output' }));

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByText('Finalizing output')).toBeInTheDocument();
    expect(screen.queryByText('Rendering channels')).not.toBeInTheDocument();
  });

  it('explains when a completed large render has no channel meter', () => {
    renderCard(
      completedJob({
        notice:
          'Channel meter skipped for this large render to protect browser memory. The complete file is still available.',
        result: {
          ...completedJob().result!,
          channelPeaks: [],
        },
      })
    );

    expect(screen.getByText(/Channel meter skipped for this large render/)).toBeInTheDocument();
    expect(screen.queryByText('Channel peaks')).not.toBeInTheDocument();
    expect(screen.getByTestId('download-ready')).toBeInTheDocument();
  });

  it('shows a large-file notice while the job stays queued', () => {
    renderCard(
      makeJob({
        notice: 'Waveform skipped — this file is too large to decode safely in the tab.',
      })
    );

    expect(
      screen.getByText(/Waveform skipped — this file is too large to decode safely in the tab/)
    ).toBeInTheDocument();
  });

  it('removes a job on request', async () => {
    const user = userEvent.setup();
    const { onRemove } = renderCard(makeJob());

    await user.click(screen.getByRole('button', { name: 'Remove track.mp3' }));
    expect(onRemove).toHaveBeenCalledWith('job-1');
  });
});
