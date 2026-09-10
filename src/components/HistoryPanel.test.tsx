import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HistoryPanel } from './HistoryPanel';
import { HistoryEntry } from '../types/audio';

const entry = (patch: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id: 'entry-1',
  original_filename: 'track.mp3',
  output_filename: 'track_7.1_96kHz_24bit.flac',
  codec: 'FLAC',
  bitrate: '18432k',
  sample_rate: '96000',
  channels: '7.1 Surround',
  file_size: 4 * 1024 * 1024,
  processed_at: new Date().toISOString(),
  ...patch,
});

describe('HistoryPanel', () => {
  it('summarises each render', () => {
    render(
      <HistoryPanel entries={[entry()]} mode="local" onClear={vi.fn()} onRemove={vi.fn()} />
    );

    expect(screen.getByText('track.mp3')).toBeInTheDocument();
    expect(screen.getByText('FLAC')).toBeInTheDocument();
    expect(screen.getByText('96 kHz')).toBeInTheDocument();
    expect(screen.getByText('4.0 MB')).toBeInTheDocument();
    expect(screen.getByText('just now')).toBeInTheDocument();
  });

  it('adds the render details when they were recorded', () => {
    render(
      <HistoryPanel
        entries={[
          entry({ preset: 'cinematic', bit_depth: 24, duration_seconds: 185, normalized: true }),
        ]}
        mode="local"
        onClear={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(screen.getByText('Cinematic · 24-bit · 3:05 · normalised')).toBeInTheDocument();
  });

  it('omits details that were never recorded', () => {
    render(
      <HistoryPanel
        entries={[entry({ preset: 'matrix', normalized: false })]}
        mode="local"
        onClear={vi.fn()}
        onRemove={vi.fn()}
      />
    );

    expect(screen.getByText('Matrix decode')).toBeInTheDocument();
    expect(screen.queryByText(/normalised/)).not.toBeInTheDocument();
  });

  it('distinguishes cloud-backed history from browser-local history', () => {
    const { unmount } = render(
      <HistoryPanel entries={[]} mode="local" onClear={vi.fn()} onRemove={vi.fn()} />
    );
    expect(screen.getByText('This browser')).toBeInTheDocument();
    unmount();

    render(<HistoryPanel entries={[]} mode="cloud" onClear={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getByText('Supabase')).toBeInTheDocument();
  });

  it('hides the clear action until there is something to clear', () => {
    const { unmount } = render(
      <HistoryPanel entries={[]} mode="local" onClear={vi.fn()} onRemove={vi.fn()} />
    );
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
    expect(screen.getByText('Rendered files will be listed here.')).toBeInTheDocument();
    unmount();

    render(<HistoryPanel entries={[entry()]} mode="local" onClear={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument();
  });

  it('offers a download only for renders still held on disk', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();

    render(
      <HistoryPanel
        entries={[entry({ id: 'kept' }), entry({ id: 'evicted', original_filename: 'gone.mp3' })]}
        mode="local"
        onClear={vi.fn()}
        onRemove={vi.fn()}
        downloadableIds={new Set(['kept'])}
        entitledIds={new Set(['kept'])}
        onDownload={onDownload}
      />
    );

    const downloads = screen.getAllByRole('button', { name: /^Download / });
    expect(downloads).toHaveLength(1);

    await user.click(downloads[0]);
    expect(onDownload).toHaveBeenCalledWith('kept');
  });

  it('hides downloads entirely when nothing is stored', () => {
    render(<HistoryPanel entries={[entry()]} mode="local" onClear={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /^Download / })).not.toBeInTheDocument();
  });

  it('locks a stored preview-only history row until that file is paid', () => {
    render(
      <HistoryPanel
        entries={[entry({ id: 'preview' })]}
        mode="local"
        onClear={vi.fn()}
        onRemove={vi.fn()}
        downloadableIds={new Set(['preview'])}
        entitledIds={new Set()}
        onDownload={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /^Download / })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Full download locked/)).toBeInTheDocument();
  });

  it('removes a single entry on request', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();

    render(
      <HistoryPanel entries={[entry()]} mode="local" onClear={vi.fn()} onRemove={onRemove} />
    );

    await user.click(screen.getByRole('button', { name: 'Delete history entry for track.mp3' }));
    expect(onRemove).toHaveBeenCalledWith('entry-1');
  });
});
