import { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CloudWizard } from './CloudWizard';
import { HOSTED_QUOTA_BYTES } from '../lib/cloud/types';

const TEST_ANON_JWT =
  'eyJhbGciOiJub25lIn0.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIn0.c2ln';

function renderWizard(patch: Partial<ComponentProps<typeof CloudWizard>> = {}) {
  const onSaveByo = vi.fn();
  render(
    <CloudWizard
      kind="none"
      hostedAvailable={false}
      signedIn={false}
      quota={{ usedBytes: 0, limitBytes: HOSTED_QUOTA_BYTES }}
      onSaveByo={onSaveByo}
      onUseLocal={vi.fn()}
      onUseHosted={vi.fn()}
      onDisconnect={vi.fn()}
      onSignIn={vi.fn()}
      onSignOut={vi.fn()}
      {...patch}
    />
  );
  return { onSaveByo };
}

describe('CloudWizard', () => {
  it('shows hosted copy that this uploads audio they chose to store', () => {
    renderWizard({ kind: 'hosted' });
    expect(screen.getByText(/uploads audio you chose to store/i)).toBeInTheDocument();
    expect(screen.getByText(/never for preview files/i)).toBeInTheDocument();
  });

  it('rejects an incomplete BYO form', async () => {
    const user = userEvent.setup();
    const { onSaveByo } = renderWizard();

    await user.click(screen.getByTestId('connect-byo'));
    expect(screen.getByText(/Project URL is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Anon key is required/i)).toBeInTheDocument();
    expect(onSaveByo).not.toHaveBeenCalled();
  });

  it('rejects http hosted URLs and a service-role key', async () => {
    const user = userEvent.setup();
    const { onSaveByo } = renderWizard();
    const service =
      'eyJhbGciOiJub25lIn0.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UifQ.c2ln';

    await user.type(screen.getByLabelText('Project URL'), 'http://abcd.supabase.co');
    await user.type(screen.getByLabelText('Anon key'), service);
    await user.click(screen.getByTestId('connect-byo'));

    expect(screen.getByText(/Use HTTPS/i)).toBeInTheDocument();
    expect(screen.getByText(/never the service role key/i)).toBeInTheDocument();
    expect(onSaveByo).not.toHaveBeenCalled();
  });

  it('connects a valid BYO project', async () => {
    const user = userEvent.setup();
    const { onSaveByo } = renderWizard();

    await user.type(screen.getByLabelText('Project URL'), 'https://abcd.supabase.co');
    await user.type(screen.getByLabelText('Anon key'), TEST_ANON_JWT);
    await user.click(screen.getByTestId('connect-byo'));

    expect(onSaveByo).toHaveBeenCalledWith('https://abcd.supabase.co', TEST_ANON_JWT);
  });

  it('offers a local-browser stand-in', async () => {
    const user = userEvent.setup();
    const onUseLocal = vi.fn();
    renderWizard({ onUseLocal });
    await user.click(screen.getByTestId('connect-local'));
    expect(onUseLocal).toHaveBeenCalledTimes(1);
  });
});
