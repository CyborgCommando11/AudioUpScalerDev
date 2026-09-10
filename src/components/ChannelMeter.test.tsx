import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChannelMeter } from './ChannelMeter';
import { LAYOUTS } from '../audio/codecs';

describe('ChannelMeter', () => {
  it('labels every channel of the rendered layout', () => {
    render(
      <ChannelMeter
        names={LAYOUTS['7.1'].channelNames}
        peaks={[0.9, 0.9, 0.5, 0.1, 0.6, 0.6, 0.6, 0.6]}
      />
    );

    LAYOUTS['7.1'].channelNames.forEach((name) => {
      expect(screen.getByText(name)).toBeInTheDocument();
    });
    expect(screen.getAllByRole('meter')).toHaveLength(8);
  });

  it('reports each level in dBFS', () => {
    render(<ChannelMeter names={['FL', 'FR']} peaks={[1, 0.5]} />);

    expect(screen.getByText('0.0 dBFS')).toBeInTheDocument();
    expect(screen.getByText('-6.0 dBFS')).toBeInTheDocument();
  });

  it('exposes the level to assistive technology', () => {
    render(<ChannelMeter names={['LFE']} peaks={[0.5]} />);

    const meter = screen.getByRole('meter', { name: 'LFE peak level' });
    expect(meter).toHaveAttribute('aria-valuenow', '-6');
    expect(meter).toHaveAttribute('aria-valuemin', '-60');
    expect(meter).toHaveAttribute('aria-valuemax', '0');
  });

  it('falls back to positional names when the layout is unknown', () => {
    render(<ChannelMeter names={[]} peaks={[0.5, 0.5]} />);

    expect(screen.getByText('Ch 1')).toBeInTheDocument();
    expect(screen.getByText('Ch 2')).toBeInTheDocument();
  });

  it('renders nothing without levels', () => {
    const { container } = render(<ChannelMeter names={['FL']} peaks={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows a silent channel as an empty bar', () => {
    render(<ChannelMeter names={['LFE']} peaks={[0]} />);

    expect(screen.getByText('-∞ dBFS')).toBeInTheDocument();
    expect(screen.getByRole('meter').firstElementChild).toHaveStyle({ width: '0%' });
  });

  it('lets a channel be muted and soloed without removing the meter', async () => {
    const user = userEvent.setup();
    render(<ChannelMeter names={['FL', 'FR']} peaks={[1, 0.5]} />);

    await user.click(screen.getByRole('button', { name: 'Mute FL' }));
    expect(screen.getByRole('button', { name: 'Unmute FL' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Solo FR' }));
    expect(screen.getByRole('button', { name: 'Unsolo FR' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('meter')).toHaveLength(2);
  });
});
