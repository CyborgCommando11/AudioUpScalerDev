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
});
