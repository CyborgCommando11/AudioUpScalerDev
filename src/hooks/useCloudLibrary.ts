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
import { CloudLibrary } from '../lib/cloud/library';
import {
  CloudKind,
  CloudObject,
  CloudQuota,
  CloudSyncStatus,
  CloudUploadInput,
  CloudUploadResult,
} from '../lib/cloud/types';

export function useCloudLibrary() {
  const [connection, setConnection] = useState<CloudConnection>(() => getCloudConnection());
  const [userId, setUserId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [quota, setQuota] = useState<CloudQuota>({ usedBytes: 0, limitBytes: 0 });
  const [connectError, setConnectError] = useState<string | null>(null);

  const library = useMemo(
    () => new CloudLibrary(null, { userId: null, configured: false }),
    []
  );

  useEffect(() => subscribeCloud(setConnection), []);

  useEffect(() => {
    let cancelled = false;
    const subscriptions: Array<() => void> = [];

    const apply = async (id: string | null) => {
      if (cancelled) return;
      setUserId(id);
      if (connection.kind === 'local') {
        library.configure(new IndexedDbCloudBackend(), { userId: id, configured: Boolean(id) });
      } else if (connection.client && id) {
        library.configure(new SupabaseCloudBackend(connection.client), {
          userId: id,
          configured: true,
        });
      } else {
        library.configure(null, { userId: id, configured: false });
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
    void supabase.auth.getUser().then(({ data }) => apply(data.user?.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      void apply(session?.user.id ?? null);
    });
    subscriptions.push(() => data.subscription.unsubscribe());

    return () => {
      cancelled = true;
      subscriptions.forEach((unsubscribe) => unsubscribe());
    };
  }, [connection, library]);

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
    disconnectCloud();
  }, []);

  return {
    kind: connection.kind as CloudKind,
    credentials: connection.credentials,
    userId,
    signedIn: Boolean(userId),
    configured: connection.kind !== 'none',
    quota,
    connectError,
    statusFor,
    objectFor,
    upload,
    remove,
    saveByo,
    useLocal,
    useHosted,
    disconnect,
    hostedAvailable: Boolean(hostedCredentials()),
  };
}
