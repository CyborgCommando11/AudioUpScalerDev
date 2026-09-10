import { SupabaseClient } from '@supabase/supabase-js';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import {
  classifyConnectionError,
  connectionFailureMessage,
  notConnectedReport,
  runLocalConnectionTest,
  runSupabaseConnectionTest,
} from './diagnostics';
import { IndexedDbCloudBackend, MemoryCloudBackend } from './backend';

const CREDENTIALS = { url: 'https://abcd.supabase.co', anonKey: 'anon-key-1234567890' };

function settingsResponse(email: boolean): Response {
  return {
    ok: true,
    status: 200,
    json: async () => ({ external: { email } }),
  } as unknown as Response;
}

interface FakeClientBehaviour {
  bucket?: { error?: { message: string; status?: number } };
  table?: { error?: { message: string; code?: string } };
  upload?: { error?: { message: string } };
  remove?: { error?: { message: string } };
}

function fakeClient(behaviour: FakeClientBehaviour = {}): SupabaseClient {
  const removed: string[] = [];
  return {
    removed,
    storage: {
      from: () => ({
        list: async () => ({ data: [], error: behaviour.bucket?.error ?? null }),
        upload: async () => ({ data: null, error: behaviour.upload?.error ?? null }),
        remove: async (paths: string[]) => {
          removed.push(...paths);
          return { data: null, error: behaviour.remove?.error ?? null };
        },
      }),
    },
    from: () => ({
      select: () => ({
        limit: async () => ({ data: [], error: behaviour.table?.error ?? null }),
      }),
    }),
  } as unknown as SupabaseClient;
}

function stateOf(report: { checks: Array<{ id: string; state: string }> }, id: string): string {
  return report.checks.find((check) => check.id === id)?.state ?? 'missing';
}

describe('classifyConnectionError', () => {
  it('names each thing a user has to go and fix', () => {
    expect(classifyConnectionError({ message: 'Invalid API key' })).toBe('bad-key');
    expect(classifyConnectionError({ status: 401, message: 'Unauthorized' })).toBe('bad-key');
    expect(classifyConnectionError({ message: 'Bucket not found' })).toBe('bucket-missing');
    expect(
      classifyConnectionError({ code: '42P01', message: 'relation "user_library" does not exist' })
    ).toBe('table-missing');
    expect(
      classifyConnectionError({ message: 'new row violates row-level security policy' })
    ).toBe('rls');
    expect(classifyConnectionError({ message: 'Email logins are disabled' })).toBe('auth-disabled');
    expect(classifyConnectionError(new TypeError('Failed to fetch'))).toBe('cors');
    expect(classifyConnectionError({ message: 'getaddrinfo ENOTFOUND nope.supabase.co' })).toBe(
      'bad-url'
    );
    expect(classifyConnectionError({ message: 'request timeout' })).toBe('network');
    expect(classifyConnectionError({ message: 'kaboom' })).toBe('unknown');
  });

  it('gives every failure an actionable message', () => {
    expect(connectionFailureMessage('bucket-missing')).toMatch(/SQL pack/i);
    expect(connectionFailureMessage('service-key')).toMatch(/anon \(public\) key/i);
    expect(connectionFailureMessage('auth-disabled')).toMatch(/Authentication/i);
  });
});

describe('runSupabaseConnectionTest', () => {
  it('passes every row and cleans up its probe object', async () => {
    const client = fakeClient();
    const report = await runSupabaseConnectionTest({
      client,
      credentials: CREDENTIALS,
      userId: 'user-1',
      fetchImpl: async () => settingsResponse(true),
    });

    expect(report.ok).toBe(true);
    expect(stateOf(report, 'reachable')).toBe('pass');
    expect(stateOf(report, 'auth')).toBe('pass');
    expect(stateOf(report, 'upload')).toBe('pass');
    expect(stateOf(report, 'delete')).toBe('pass');
    expect((client as unknown as { removed: string[] }).removed).toEqual([
      'user-1/__connection-test/probe.bin',
    ]);
  });

  it('blames the key, not the bucket, when the project rejects it', async () => {
    const report = await runSupabaseConnectionTest({
      client: fakeClient(),
      credentials: CREDENTIALS,
      userId: null,
      fetchImpl: async () => ({ ok: false, status: 401 }) as Response,
    });

    expect(report.ok).toBe(false);
    const reachable = report.checks.find((check) => check.id === 'reachable');
    expect(reachable?.state).toBe('fail');
    expect(reachable?.hint).toMatch(/anon key/i);
    expect(stateOf(report, 'auth')).toBe('skipped');
  });

  it('reports email sign-in being off separately from reachability', async () => {
    const report = await runSupabaseConnectionTest({
      client: fakeClient(),
      credentials: CREDENTIALS,
      userId: null,
      fetchImpl: async () => settingsResponse(false),
    });

    expect(stateOf(report, 'reachable')).toBe('pass');
    expect(stateOf(report, 'auth')).toBe('fail');
  });

  it('flags a missing bucket and a missing table by name', async () => {
    const report = await runSupabaseConnectionTest({
      client: fakeClient({
        bucket: { error: { message: 'Bucket not found' } },
        table: { error: { code: '42P01', message: 'relation does not exist' } },
      }),
      credentials: CREDENTIALS,
      userId: null,
      fetchImpl: async () => settingsResponse(true),
    });

    expect(stateOf(report, 'bucket')).toBe('fail');
    expect(stateOf(report, 'table')).toBe('fail');
  });

  it('treats an RLS refusal as proof the objects exist', async () => {
    const report = await runSupabaseConnectionTest({
      client: fakeClient({
        bucket: { error: { message: 'new row violates row-level security policy' } },
        table: { error: { message: 'row-level security policy' } },
      }),
      credentials: CREDENTIALS,
      userId: null,
      fetchImpl: async () => settingsResponse(true),
    });

    expect(stateOf(report, 'bucket')).toBe('pass');
    expect(stateOf(report, 'table')).toBe('pass');
  });

  it('skips the write probes until there is a session', async () => {
    const report = await runSupabaseConnectionTest({
      client: fakeClient(),
      credentials: CREDENTIALS,
      userId: null,
      fetchImpl: async () => settingsResponse(true),
    });

    expect(stateOf(report, 'signed-in')).toBe('skipped');
    expect(stateOf(report, 'upload')).toBe('skipped');
    expect(report.ok).toBe(true);
  });

  it('does not claim a delete after a refused upload', async () => {
    const report = await runSupabaseConnectionTest({
      client: fakeClient({ upload: { error: { message: 'row-level security policy' } } }),
      credentials: CREDENTIALS,
      userId: 'user-1',
      fetchImpl: async () => settingsResponse(true),
    });

    expect(stateOf(report, 'upload')).toBe('fail');
    expect(stateOf(report, 'delete')).toBe('skipped');
    expect(report.ok).toBe(false);
  });

  it('maps a browser fetch rejection to a reachability failure', async () => {
    const report = await runSupabaseConnectionTest({
      client: fakeClient(),
      credentials: CREDENTIALS,
      userId: null,
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch');
      },
    });

    expect(report.checks[0].hint).toMatch(/paused, or CORS/i);
  });
});

describe('runLocalConnectionTest', () => {
  it('exercises the browser store end to end', async () => {
    const factory = new IDBFactory();
    const backend = new IndexedDbCloudBackend(factory, window.localStorage);
    const report = await runLocalConnectionTest(backend);

    expect(report.ok).toBe(true);
    expect(stateOf(report, 'reachable')).toBe('pass');
    expect(stateOf(report, 'upload')).toBe('pass');
    expect(stateOf(report, 'delete')).toBe('pass');

    const userId = (await backend.currentUserId()) as string;
    expect(await backend.list(userId)).toEqual([]);
  });

  it('fails the write row when the backend refuses', async () => {
    const backend = new MemoryCloudBackend('other-user');
    const report = await runLocalConnectionTest({
      ...backend,
      kind: 'memory',
      currentUserId: async () => 'user-1',
      list: async () => [],
      upload: async () => {
        throw new Error('RLS: path must start with user id');
      },
      remove: async () => undefined,
      quota: async () => ({ usedBytes: 0, limitBytes: 0 }),
    });

    expect(stateOf(report, 'upload')).toBe('fail');
    expect(report.ok).toBe(false);
  });
});

describe('notConnectedReport', () => {
  it('asks the user to pick a mode first', () => {
    const report = notConnectedReport('none');
    expect(report.ok).toBe(true);
    expect(report.checks[0].detail).toMatch(/Pick a mode first/i);
  });
});
