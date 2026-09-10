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

  it('promises nothing about payment when payments are disabled', () => {
    render(<PrivacyPanel onClose={vi.fn()} paymentsEnabled={false} />);

    expect(screen.getByText(/Downloads are not gated in this build/i)).toBeInTheDocument();
    expect(screen.getByText(/Every encode, preview or full length/i)).toBeInTheDocument();
    expect(screen.getByText(/uploads audio you chose to store/i)).toBeInTheDocument();
    expect(screen.queryByText(/Pay to download/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Stripe Checkout/i)).not.toBeInTheDocument();
    expect(screen.getByText(/no lock icons/i)).toBeInTheDocument();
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
