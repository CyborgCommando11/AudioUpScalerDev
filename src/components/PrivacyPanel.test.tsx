import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PrivacyPanel } from './PrivacyPanel';

describe('PrivacyPanel', () => {
  it('states what never leaves and what is opt-in after a per-file purchase', () => {
    render(<PrivacyPanel onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /What stays on this device/i })).toBeInTheDocument();
    expect(screen.getByText(/Never leaves this browser/i)).toBeInTheDocument();
    expect(screen.getByText(/Leaves only if you opt in/i)).toBeInTheDocument();
    expect(screen.getByText(/Stripe never receives audio/i)).toBeInTheDocument();
    expect(screen.getByText(/never a preview/i)).toBeInTheDocument();
    expect(screen.queryByText(/lifetime/i)).toBeInTheDocument();
    expect(screen.getByText(/No dark patterns/i)).toBeInTheDocument();
  });

  it('returns to the mixer without a required account pitch', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<PrivacyPanel onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: /Back to the mixer/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/sign up to continue/i)).not.toBeInTheDocument();
  });
});
