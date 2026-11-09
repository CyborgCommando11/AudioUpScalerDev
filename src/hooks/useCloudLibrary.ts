import { useCallback, useEffect, useMemo, useState } from 'react';
import { IndexedDbCloudBackend, SupabaseCloudBackend } from '../lib/cloud/backend';
import { hostedCredentials } from '../lib/cloud/credentials';
import {
  CloudConnection,
  connectByo,
  connectHosted,
  connectLocal,
  disconnectCloud,
  getCloudConnection,
  quotaLimitFor,
  subscribeCloud,
} from '../lib/cloud/connection';
import {
  CloudConnectionReport,
  notConnectedReport,
  runLocalConnectionTest,
  runSupabaseConnectionTest,
} from '../lib/cloud/diagnostics';
import { CloudLibrary } from '../lib/cloud/library';
import {
  CloudKind,
  CloudObject,
  CloudQuota,
  CloudSyncStatus,
  CloudUploadInput,
  CloudUploadResult,
} from '../lib/cloud/types';

export interface UseCloudLibraryOptions {
  paymentsEnabled?: boolean;
}

export function useCloudLibrary({ paymentsEnabled = true }: UseCloudLibraryOptions = {}) {
  const [connection, setConnection] = useState<CloudConnection>(() => getCloudConnection());
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [quota, setQuota] = useState<CloudQuota>({ usedBytes: 0, limitBytes: 0 });
  const [connectError, setConnectError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const library = useMemo(
    () => new CloudLibrary(null, { userId: null, configured: false }),
    []
  );

  useEffect(() => subscribeCloud(setConnection), []);

  useEffect(() => {
    let cancelled = false;
    const subscriptions: Array<() => void> = [];

    const apply = async (id: string | null, email: string | null = null) => {
      if (cancelled) return;
      setUserId(id);
      setUserEmail(email);
      if (connection.kind === 'local') {
        library.configure(new IndexedDbCloudBackend(), {
          userId: id,
          configured: Boolean(id),
          paymentsEnabled,
        });
      } else if (connection.client && id) {
        library.configure(new SupabaseCloudBackend(connection.client), {
          userId: id,
          configured: true,
          paymentsEnabled,
        });
      } else {
        library.configure(null, { userId: id, configured: false, paymentsEnabled });
      }
      try {
        await library.refresh();
        if (cancelled) return;
        setQuota(await library.quota(quotaLimitFor(connection.kind)));
      } catch {
        if (cancelled) return;
        setQuota({ usedBytes: 0, limitBytes: quotaLimitFor(connection.kind) });
      }
      if (cancelled) return;
      setRevision((value) => value + 1);
    };

    if (connection.kind === 'local') {
      const backend = new IndexedDbCloudBackend();
      void backend.currentUserId().then((id) => apply(id));
      return () => {
        cancelled = true;
      };
    }

    if (!connection.client) {
      void apply(null);
      return () => {
        cancelled = true;
      };
    }

    const supabase = connection.client;
    void supabase.auth
      .getUser()
      .then(({ data }) => apply(data.user?.id ?? null, data.user?.email ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      void apply(session?.user.id ?? null, session?.user.email ?? null);
    });
    subscriptions.push(() => data.subscription.unsubscribe());

    return () => {
      cancelled = true;
      subscriptions.forEach((unsubscribe) => unsubscribe());
    };
  }, [connection, library, paymentsEnabled]);

  const bumpQuota = useCallback(async () => {
    try {
      setQuota(await library.quota(quotaLimitFor(connection.kind)));
    } catch {
      // Quota is informational.
    }
    setRevision((value) => value + 1);
  }, [connection.kind, library]);

  const upload = useCallback(
    async (input: CloudUploadInput): Promise<CloudUploadResult> => {
      const result = await library.upload(input, quotaLimitFor(connection.kind));
      await bumpQuota();
      return result;
    },
    [bumpQuota, connection.kind, library]
  );

  const remove = useCallback(
    async (queueUseId: string) => {
      const result = await library.remove(queueUseId);
      await bumpQuota();
      return result;
    },
    [bumpQuota, library]
  );

  const statusFor = useCallback(
    (queueUseId: string): CloudSyncStatus => {
      void revision;
      return library.statusFor(queueUseId);
    },
    [library, revision]
  );

  const objectFor = useCallback(
    (queueUseId: string): CloudObject | undefined => {
      void revision;
      return library.objectFor(queueUseId);
    },
    [library, revision]
  );

  const saveByo = useCallback((url: string, anonKey: string) => {
    setConnectError(null);
    try {
      connectByo(url, anonKey);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not connect that project.';
      setConnectError(message);
      throw error;
    }
  }, []);

  const useLocal = useCallback(() => {
    setConnectError(null);
    connectLocal();
  }, []);

  const useHosted = useCallback(() => {
    setConnectError(null);
    connectHosted();
  }, []);

  const disconnect = useCallback(() => {
    setConnectError(null);
    setAuthNotice(null);
    disconnectCloud();
  }, []);

  /**
   * Auth belongs to whichever project the user picked, not to the hosted
   * payments project — a BYO magic link has to create a session on the pasted
   * client or its upload gate never sees a user.
   */
  const signIn = useCallback(
    async (email: string) => {
      const client = connection.client;
      if (!client) {
        setAuthNotice('This browser mode keeps a device identity — no sign-in needed.');
        return;
      }
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      setAuthNotice(error ? error.message : `Check ${email} for a sign-in link.`);
    },
    [connection.client]
  );

  const signOut = useCallback(async () => {
    const client = connection.client;
    if (!client) return;
    await client.auth.signOut();
    setAuthNotice(null);
  }, [connection.client]);

  const testConnection = useCallback(async (): Promise<CloudConnectionReport> => {
    if (connection.kind === 'local') {
      return runLocalConnectionTest(new IndexedDbCloudBackend());
    }
    if (!connection.client || !connection.credentials) {
      return notConnectedReport(connection.kind);
    }
    return runSupabaseConnectionTest({
      client: connection.client,
      credentials: connection.credentials,
      userId,
    });
  }, [connection, userId]);

  return {
    kind: connection.kind as CloudKind,
    credentials: connection.credentials,
    userId,
    userEmail,
    signedIn: Boolean(userId),
    configured: connection.kind !== 'none',
    quota,
    connectError,
    authNotice,
    statusFor,
    objectFor,
    upload,
    remove,
    saveByo,
    useLocal,
    useHosted,
    disconnect,
    signIn,
    signOut,
    testConnection,
    hostedAvailable: Boolean(hostedCredentials()),
  };
}
