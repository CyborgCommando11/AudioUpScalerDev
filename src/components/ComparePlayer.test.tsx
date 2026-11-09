import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComparePlayer } from './ComparePlayer';

describe('ComparePlayer', () => {
  it('offers a third stem when an alternate snapshot render is provided', async () => {
    const user = userEvent.setup();
    render(
      <ComparePlayer
        originalUrl="blob:orig"
        processedUrl="blob:a"
        originalPeaks={[0.2]}
        processedPeaks={[0.4]}
        processedLabel="Film"
        alternateUrl="blob:b"
        alternatePeaks={[0.5]}
        alternateLabel="Music"
      />
    );

    expect(screen.getByRole('button', { name: 'Film' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Music' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Music' }));
    expect(screen.getByRole('button', { name: 'Music' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('stays on original vs processed when there is no alternate', () => {
    render(
      <ComparePlayer
        originalUrl="blob:orig"
        processedUrl="blob:a"
        originalPeaks={[]}
        processedPeaks={[]}
      />
    );

    expect(screen.getByRole('button', { name: 'Original' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Processed' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Music' })).not.toBeInTheDocument();
  });

  it('does not preload a huge processed output', () => {
    const { container } = render(
      <ComparePlayer
        originalUrl="blob:orig"
        processedUrl="blob:huge"
        originalPeaks={[]}
        processedPeaks={[]}
        processedBytes={33 * 1024 * 1024}
      />
    );

    expect(container.querySelector('audio')).toHaveAttribute('preload', 'none');
  });

  it('offers headphone and speaker folds for a surround render', () => {
    render(
      <ComparePlayer
        originalUrl="blob:orig"
        processedUrl="blob:a"
        originalPeaks={[]}
        processedPeaks={[]}
        layout="5.1"
      />
    );

    expect(screen.getByRole('group', { name: 'Preview fold' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Headphones/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Speakers/ })).toBeInTheDocument();
    expect(screen.getByText(/HRTF|ITU-R BS\.775|stereo output/i)).toBeInTheDocument();
  });

  it('drops the alternate control and selection when that URL disappears', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ComparePlayer
        originalUrl="blob:orig"
        processedUrl="blob:a"
        originalPeaks={[]}
        processedPeaks={[]}
        processedLabel="Film"
        alternateUrl="blob:b"
        alternatePeaks={[]}
        alternateLabel="Music"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Music' }));
    expect(screen.getByRole('button', { name: 'Music' })).toHaveAttribute('aria-pressed', 'true');

    rerender(
      <ComparePlayer
        originalUrl="blob:orig"
        processedUrl="blob:a"
        originalPeaks={[]}
        processedPeaks={[]}
        processedLabel="Film"
      />
    );

    expect(screen.queryByRole('button', { name: 'Music' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Film' })).toHaveAttribute('aria-pressed', 'true');
  });
});
