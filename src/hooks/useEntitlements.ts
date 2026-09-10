import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckoutLineItem } from '../lib/payments/checkout';
import { EntitlementClient } from '../lib/payments/client';
import { ExportDecision } from '../lib/payments/entitlements';
import { getCloudConnection, subscribeCloud } from '../lib/cloud/connection';
import { getSupabase } from '../lib/supabase';

export function useEntitlements() {
  const client = useMemo(() => new EntitlementClient(), []);
  const clientRef = useRef(client);
  clientRef.current = client;

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authConfigured, setAuthConfigured] = useState(() => Boolean(getSupabase()));

  useEffect(() => {
    let unsubscribeAuth: (() => void) | undefined;

    const attach = () => {
      unsubscribeAuth?.();
      unsubscribeAuth = undefined;
      const supabase = getSupabase();
      clientRef.current.setSupabase(supabase);
      setAuthConfigured(Boolean(supabase));

      if (!supabase) {
        clientRef.current.setSessionUser(null);
        setUserId(null);
        setUserEmail(null);
        setRevision((value) => value + 1);
        return;
      }

      const apply = (id: string | null, email: string | null) => {
        clientRef.current.setSessionUser(id);
        setUserId(id);
        setUserEmail(email);
        setRevision((value) => value + 1);
      };

      void supabase.auth.getSession().then(({ data }) => {
        apply(data.session?.user.id ?? null, data.session?.user.email ?? null);
      });

      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        apply(session?.user.id ?? null, session?.user.email ?? null);
      });
      unsubscribeAuth = () => data.subscription.unsubscribe();
    };

    attach();
    const unsubscribeCloud = subscribeCloud(() => attach());
    return () => {
      unsubscribeAuth?.();
      unsubscribeCloud();
    };
  }, []);

  const isEntitled = useCallback(
    (queueUseId: string, fileIdentity: string) => {
      void revision;
      return client.isEntitled(queueUseId, fileIdentity);
    },
    [client, revision]
  );

  const canExport = useCallback(
    async (queueUseId: string, fileIdentity: string): Promise<ExportDecision> => {
      const decision = await client.canExport(queueUseId, fileIdentity);
      setRevision((value) => value + 1);
      return decision;
    },
    [client]
  );

  const refresh = useCallback(
    async (ids: Array<{ queueUseId: string; fileIdentity: string }>) => {
      await client.refresh(ids);
      setRevision((value) => value + 1);
    },
    [client]
  );

  const grantDevUnlock = useCallback(
    (queueUseId: string, fileIdentity: string): ExportDecision => {
      const decision = client.grantDevUnlock(queueUseId, fileIdentity);
      setRevision((value) => value + 1);
      return decision;
    },
    [client]
  );

  const createCheckout = useCallback(
    async (items: CheckoutLineItem[]) => client.createCheckoutSession(items),
    [client]
  );

  const signIn = useCallback(async (email: string) => {
    const supabase = getSupabase();
    if (!supabase) {
      setAuthNotice('Supabase is not configured.');
      return;
    }
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    setAuthNotice(error ? error.message : `Check ${email} for a sign-in link.`);
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  useEffect(() => {
    const onOnline = () => setRevision((value) => value + 1);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  return {
    userId,
    userEmail,
    isEntitled,
    canExport,
    refresh,
    grantDevUnlock,
    createCheckout,
    signIn,
    signOut,
    authNotice,
    isDevUnlockEnabled: client.isDevUnlockEnabled,
    isBackendConfigured: client.isBackendConfigured,
    isAuthConfigured: authConfigured,
    cloudKind: getCloudConnection().kind,
  };
}
