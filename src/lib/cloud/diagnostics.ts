import { SupabaseClient } from '@supabase/supabase-js';
import { CloudBackend } from './backend';
import { CloudKind, RENDERS_BUCKET, SupabaseCredentials, USER_LIBRARY_TABLE } from './types';

/**
 * "Test connection" has to say what is actually wrong, so every probe funnels
 * its error through one classifier and one message table. The wire formats
 * differ (fetch rejections, GoTrue JSON, PostgREST codes, Storage messages)
 * but the user only cares which of these six things to go and fix.
 */
export type ConnectionFailure =
  | 'bad-url'
  | 'bad-key'
  | 'service-key'
  | 'auth-disabled'
  | 'bucket-missing'
  | 'table-missing'
  | 'rls'
  | 'cors'
  | 'network'
  | 'unknown';

export type CloudCheckId =
  | 'reachable'
  | 'auth'
  | 'signed-in'
  | 'bucket'
  | 'table'
  | 'upload'
  | 'delete';

export type CloudCheckState = 'pass' | 'fail' | 'skipped';

export interface CloudCheck {
  id: CloudCheckId;
  label: string;
  state: CloudCheckState;
  detail: string;
  /** What to change to turn this row green. */
  hint?: string;
}

export interface CloudConnectionReport {
  ok: boolean;
  checks: CloudCheck[];
}

export const CHECK_LABELS: Record<CloudCheckId, string> = {
  reachable: 'Project reachable with this anon key',
  auth: 'Auth email sign-in enabled',
  'signed-in': 'Signed in',
  bucket: `Storage bucket "${RENDERS_BUCKET}" exists`,
  table: `Table "${USER_LIBRARY_TABLE}" with RLS policies`,
  upload: 'Can upload to your own folder',
  delete: 'Can delete your own object',
};

const FAILURE_MESSAGES: Record<ConnectionFailure, string> = {
  'bad-url': 'That host does not answer. Check the project ref or URL.',
  'bad-key': 'The project rejected that anon key. Copy it again from Project Settings → API.',
  'service-key': 'That is a service role key. Paste the anon (public) key instead.',
  'auth-disabled': 'Email sign-in is off. Turn on Authentication → Sign In / Providers → Email.',
  'bucket-missing': `No "${RENDERS_BUCKET}" bucket. Run the SQL pack, which creates it privately.`,
  'table-missing': `No "${USER_LIBRARY_TABLE}" table. Run the SQL pack in the SQL editor.`,
  rls: 'Row-level security refused that path. Run the SQL pack so objects under your user id are allowed.',
  cors: 'The browser could not reach that project. It may be paused, or CORS is blocking this origin.',
  network: 'The network request failed. Check that you are online and the project is running.',
  unknown: 'The project answered with an error this app does not recognise.',
};

export function connectionFailureMessage(failure: ConnectionFailure): string {
  return FAILURE_MESSAGES[failure];
}

interface ErrorShape {
  message: string;
  status?: number;
  code?: string;
  name?: string;
}

function shapeOf(error: unknown): ErrorShape {
  if (!error) return { message: '' };
  if (typeof error === 'string') return { message: error };
  const record = error as Record<string, unknown>;
  return {
    message: typeof record.message === 'string' ? record.message : String(error),
    status:
      typeof record.status === 'number'
        ? record.status
        : typeof record.statusCode === 'number'
          ? record.statusCode
          : undefined,
    code: typeof record.code === 'string' ? record.code : undefined,
    name: typeof record.name === 'string' ? record.name : undefined,
  };
}

export function classifyConnectionError(error: unknown): ConnectionFailure {
  const { message, status, code, name } = shapeOf(error);
  const text = message.toLowerCase();

  if (code === '42P01' || text.includes('does not exist') || text.includes('schema cache')) {
    return 'table-missing';
  }
  if (code === '42501' || text.includes('row-level security') || text.includes('row level security')) {
    return 'rls';
  }
  if (text.includes('bucket not found') || text.includes('no such bucket')) return 'bucket-missing';
  if (text.includes('service_role')) return 'service-key';
  if (
    text.includes('email logins are disabled') ||
    text.includes('email_provider_disabled') ||
    text.includes('signups not allowed') ||
    text.includes('provider is not enabled')
  ) {
    return 'auth-disabled';
  }
  if (text.includes('invalid api key') || text.includes('no api key') || text.includes('jwt')) {
    return 'bad-key';
  }
  if (status === 401 || status === 403) return 'bad-key';
  if (
    text.includes('getaddrinfo') ||
    text.includes('enotfound') ||
    text.includes('name not resolved') ||
    status === 404
  ) {
    return 'bad-url';
  }
  if (
    name === 'TypeError' ||
    text.includes('failed to fetch') ||
    text.includes('load failed') ||
    text.includes('cors')
  ) {
    return 'cors';
  }
  if (text.includes('network') || text.includes('timeout') || text.includes('aborted')) {
    return 'network';
  }
  return 'unknown';
}

function pass(id: CloudCheckId, detail: string): CloudCheck {
  return { id, label: CHECK_LABELS[id], state: 'pass', detail };
}

function fail(id: CloudCheckId, failure: ConnectionFailure, detail?: string): CloudCheck {
  return {
    id,
    label: CHECK_LABELS[id],
    state: 'fail',
    detail: detail || connectionFailureMessage(failure),
    hint: connectionFailureMessage(failure),
  };
}

function skip(id: CloudCheckId, detail: string, hint?: string): CloudCheck {
  return { id, label: CHECK_LABELS[id], state: 'skipped', detail, hint };
}

function report(checks: CloudCheck[]): CloudConnectionReport {
  return { ok: checks.every((check) => check.state !== 'fail'), checks };
}

interface AuthSettings {
  external?: Record<string, boolean>;
  disable_signup?: boolean;
}

const PROBE_FOLDER = '__connection-test';

export interface SupabaseConnectionTestOptions {
  client: SupabaseClient;
  credentials: Pick<SupabaseCredentials, 'url' | 'anonKey'>;
  userId: string | null;
  fetchImpl?: typeof fetch;
}

export async function runSupabaseConnectionTest({
  client,
  credentials,
  userId,
  fetchImpl = fetch,
}: SupabaseConnectionTestOptions): Promise<CloudConnectionReport> {
  const checks: CloudCheck[] = [];

  let settings: AuthSettings | null = null;
  try {
    const response = await fetchImpl(`${credentials.url}/auth/v1/settings`, {
      headers: { apikey: credentials.anonKey, Authorization: `Bearer ${credentials.anonKey}` },
    });
    if (!response.ok) {
      checks.push(fail('reachable', classifyConnectionError({ status: response.status })));
    } else {
      settings = (await response.json()) as AuthSettings;
      checks.push(pass('reachable', `${credentials.url} answered.`));
    }
  } catch (error) {
    checks.push(fail('reachable', classifyConnectionError(error)));
  }

  if (settings) {
    const emailOn = settings.external?.email === true;
    checks.push(
      emailOn
        ? pass('auth', 'Magic-link email sign-in is on.')
        : fail('auth', 'auth-disabled')
    );
  } else {
    checks.push(skip('auth', 'Not checked — the project did not answer.'));
  }

  try {
    const { error } = await client.storage.from(RENDERS_BUCKET).list('', { limit: 1 });
    if (error) {
      const failure = classifyConnectionError(error);
      checks.push(
        failure === 'rls'
          ? pass('bucket', 'Bucket exists and is private (RLS answered).')
          : fail('bucket', failure, error.message)
      );
    } else {
      checks.push(pass('bucket', 'Bucket exists.'));
    }
  } catch (error) {
    checks.push(fail('bucket', classifyConnectionError(error)));
  }

  try {
    const { error } = await client.from(USER_LIBRARY_TABLE).select('queue_use_id').limit(1);
    if (error) {
      const failure = classifyConnectionError(error);
      checks.push(
        failure === 'rls'
          ? pass('table', 'Table exists and RLS is enforcing ownership.')
          : fail('table', failure, error.message)
      );
    } else {
      checks.push(pass('table', 'Table exists and is readable.'));
    }
  } catch (error) {
    checks.push(fail('table', classifyConnectionError(error)));
  }

  if (!userId) {
    checks.push(
      skip('signed-in', 'Not signed in.', 'Send yourself an email link, then test again.'),
      skip('upload', 'Needs a session — objects live under your user id.'),
      skip('delete', 'Needs a session — objects live under your user id.')
    );
    return report(checks);
  }

  checks.push(pass('signed-in', 'A session exists on this project.'));

  const path = `${userId}/${PROBE_FOLDER}/probe.bin`;
  let uploaded = false;
  try {
    const { error } = await client.storage
      .from(RENDERS_BUCKET)
      .upload(path, new Uint8Array([1]).buffer, {
        upsert: true,
        contentType: 'application/octet-stream',
      });
    if (error) {
      checks.push(fail('upload', classifyConnectionError(error), error.message));
    } else {
      uploaded = true;
      checks.push(pass('upload', `Wrote ${path}.`));
    }
  } catch (error) {
    checks.push(fail('upload', classifyConnectionError(error)));
  }

  if (!uploaded) {
    checks.push(skip('delete', 'Nothing was written, so there is nothing to delete.'));
    return report(checks);
  }

  try {
    const { error } = await client.storage.from(RENDERS_BUCKET).remove([path]);
    checks.push(
      error
        ? fail('delete', classifyConnectionError(error), error.message)
        : pass('delete', 'Removed the probe object again.')
    );
  } catch (error) {
    checks.push(fail('delete', classifyConnectionError(error)));
  }

  return report(checks);
}

/**
 * The same checklist for the "This browser" mode, so the button is never a
 * dead control. IndexedDB stands in for Storage and the device id for Auth.
 */
export async function runLocalConnectionTest(
  backend: CloudBackend
): Promise<CloudConnectionReport> {
  const checks: CloudCheck[] = [];

  const userId = await backend.currentUserId().catch(() => null);
  if (!userId) {
    checks.push(fail('reachable', 'unknown', 'This browser has no storage available.'));
    return report(checks);
  }

  checks.push(pass('reachable', 'IndexedDB in this browser.'));
  checks.push(pass('auth', 'No sign-in needed — this device keeps its own id.'));
  checks.push(pass('signed-in', `Device id ${userId}.`));

  const probe = {
    queueUseId: `${PROBE_FOLDER}-${Date.now()}`,
    fileIdentity: PROBE_FOLDER,
    storagePath: '',
    filename: 'probe.bin',
    mimeType: 'application/octet-stream',
    byteSize: 1,
    createdAt: new Date().toISOString(),
  };

  try {
    await backend.list(userId);
    checks.push(pass('bucket', 'The local render store opened.'));
    checks.push(pass('table', 'The local library index opened.'));
  } catch (error) {
    checks.push(fail('bucket', classifyConnectionError(error)));
    checks.push(skip('table', 'Not checked — the local store did not open.'));
    return report(checks);
  }

  try {
    await backend.upload(userId, probe, new Uint8Array([1]).buffer);
    checks.push(pass('upload', 'Wrote a probe row under this device id.'));
  } catch (error) {
    checks.push(fail('upload', classifyConnectionError(error)));
    checks.push(skip('delete', 'Nothing was written, so there is nothing to delete.'));
    return report(checks);
  }

  try {
    await backend.remove(userId, probe.queueUseId);
    checks.push(pass('delete', 'Removed the probe row again.'));
  } catch (error) {
    checks.push(fail('delete', classifyConnectionError(error)));
  }

  return report(checks);
}

export function notConnectedReport(kind: CloudKind): CloudConnectionReport {
  return report([
    skip(
      'reachable',
      kind === 'none'
        ? 'Pick a mode first — this browser, your own Supabase, or the hosted project.'
        : 'Nothing to test in this mode.'
    ),
  ]);
}
