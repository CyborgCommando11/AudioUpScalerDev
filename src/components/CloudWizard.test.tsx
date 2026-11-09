import { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CloudWizard } from './CloudWizard';
import { HOSTED_QUOTA_BYTES } from '../lib/cloud/types';
import { CloudConnectionReport } from '../lib/cloud/diagnostics';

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

async function openByo(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId('choose-byo'));
}

describe('CloudWizard', () => {
  it('offers three paths with their tradeoffs before asking for anything', () => {
    renderWizard();

    expect(screen.getByTestId('connect-local')).toBeInTheDocument();
    expect(screen.getByTestId('choose-byo')).toBeInTheDocument();
    expect(screen.getByTestId('connect-hosted')).toBeDisabled();
    expect(screen.getByText(/No setup at all/i)).toBeInTheDocument();
    expect(screen.getByText(/Lost if you clear site data/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Project URL or ref/i)).not.toBeInTheDocument();
  });

  it('shows hosted copy that this uploads audio they chose to store', () => {
    renderWizard({ kind: 'hosted', hostedAvailable: true });
    expect(screen.getAllByText(/uploads audio you chose to store/i).length).toBeGreaterThan(0);
  });

  it('keeps the copy honest when payments are switched off', () => {
    renderWizard({ kind: 'local', paymentsEnabled: false });
    expect(screen.getByText(/Nothing uploads on its own/i)).toBeInTheDocument();
    expect(screen.queryByText(/that file’s purchase/i)).not.toBeInTheDocument();
  });

  it('rejects an incomplete BYO form', async () => {
    const user = userEvent.setup();
    const { onSaveByo } = renderWizard();
    await openByo(user);

    await user.click(screen.getByTestId('connect-byo'));
    expect(screen.getByText(/Project URL is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Anon key is required/i)).toBeInTheDocument();
    expect(onSaveByo).not.toHaveBeenCalled();
  });

  it('rejects http hosted URLs and a service-role key', async () => {
    const user = userEvent.setup();
    const { onSaveByo } = renderWizard();
    await openByo(user);
    const service =
      'eyJhbGciOiJub25lIn0.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UifQ.c2ln';

    await user.type(screen.getByLabelText(/Project URL or ref/i), 'http://abcd.supabase.co');
    await user.type(screen.getByLabelText('Anon key'), service);
    await user.click(screen.getByTestId('connect-byo'));

    expect(screen.getByText(/Use HTTPS/i)).toBeInTheDocument();
    expect(screen.getByText(/never the service role key/i)).toBeInTheDocument();
    expect(onSaveByo).not.toHaveBeenCalled();
  });

  it('connects a valid BYO project', async () => {
    const user = userEvent.setup();
    const { onSaveByo } = renderWizard();
    await openByo(user);

    await user.type(screen.getByLabelText(/Project URL or ref/i), 'https://abcd.supabase.co');
    await user.type(screen.getByLabelText('Anon key'), TEST_ANON_JWT);
    await user.click(screen.getByTestId('connect-byo'));

    expect(onSaveByo).toHaveBeenCalledWith('https://abcd.supabase.co', TEST_ANON_JWT);
  });

  it('expands a bare project ref and shows where it will connect', async () => {
    const user = userEvent.setup();
    const { onSaveByo } = renderWizard();
    await openByo(user);

    await user.type(screen.getByLabelText(/Project URL or ref/i), '  abc123/ ');
    expect(screen.getByTestId('byo-url-preview')).toHaveTextContent('https://abc123.supabase.co');
    expect(screen.getByTestId('sql-editor-link')).toHaveAttribute(
      'href',
      'https://supabase.com/dashboard/project/abc123/sql/new'
    );

    await user.type(screen.getByLabelText('Anon key'), TEST_ANON_JWT);
    await user.click(screen.getByTestId('connect-byo'));
    expect(onSaveByo).toHaveBeenCalledWith('https://abc123.supabase.co', TEST_ANON_JWT);
  });

  it('offers a local-browser stand-in', async () => {
    const user = userEvent.setup();
    const onUseLocal = vi.fn();
    renderWizard({ onUseLocal });
    await user.click(screen.getByTestId('connect-local'));
    expect(onUseLocal).toHaveBeenCalledTimes(1);
  });

  it('reports every checklist row after Test connection', async () => {
    const user = userEvent.setup();
    const report: CloudConnectionReport = {
      ok: false,
      checks: [
        { id: 'reachable', label: 'Project reachable', state: 'pass', detail: 'answered' },
        {
          id: 'bucket',
          label: 'Bucket exists',
          state: 'fail',
          detail: 'Bucket not found',
          hint: 'Run the SQL pack.',
        },
        { id: 'upload', label: 'Can upload', state: 'skipped', detail: 'Needs a session' },
      ],
    };
    renderWizard({ kind: 'byo', onTestConnection: vi.fn().mockResolvedValue(report) });

    await user.click(screen.getByTestId('test-connection'));

    expect(await screen.findByTestId('connection-report')).toHaveAttribute('data-ok', 'false');
    expect(screen.getByTestId('check-reachable')).toHaveAttribute('data-state', 'pass');
    expect(screen.getByTestId('check-bucket')).toHaveAttribute('data-state', 'fail');
    expect(screen.getByText('Run the SQL pack.')).toBeInTheDocument();
    expect(screen.getByTestId('check-upload')).toHaveAttribute('data-state', 'skipped');
  });

  it('promises existing local renders survive a disconnect', async () => {
    const user = userEvent.setup();
    const onDisconnect = vi.fn();
    renderWizard({ kind: 'local', onDisconnect });

    expect(screen.getByText(/Renders already saved in this browser stay where they are/i)).toBeInTheDocument();
    await user.click(screen.getByTestId('disconnect-cloud'));
    expect(onDisconnect).toHaveBeenCalledTimes(1);
  });
});
