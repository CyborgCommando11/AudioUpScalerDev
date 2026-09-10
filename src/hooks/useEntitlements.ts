import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { CheckoutLineItem } from '../lib/payments/checkout';
import { EntitlementClient } from '../lib/payments/client';
import { ExportDecision } from '../lib/payments/entitlements';

export function useEntitlements() {
  const client = useMemo(() => new EntitlementClient(), []);
  const clientRef = useRef(client);
  clientRef.current = client;

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return undefined;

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

    return () => data.subscription.unsubscribe();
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
    isAuthConfigured: Boolean(supabase),
  };
}
