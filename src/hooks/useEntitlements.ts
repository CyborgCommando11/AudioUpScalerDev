import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckoutLineItem } from '../lib/payments/checkout';
import { EntitlementClient } from '../lib/payments/client';
import { isPaymentsEnabled } from '../lib/payments/config';
import { ExportDecision } from '../lib/payments/entitlements';
import { getCloudConnection, getHostedSupabase } from '../lib/cloud/connection';

const UNLOCKED: ExportDecision = { allowed: true, reason: 'free' };

/**
 * With `VITE_PAYMENTS_ENABLED` off there is no client, no auth listener and no
 * entitlement request: every surface reports unlocked. Any state persisted by
 * an earlier build with the gate on is simply not read.
 */
export function useEntitlements() {
  const paymentsEnabled = useMemo(() => isPaymentsEnabled(), []);
  const client = useMemo(
    () => (paymentsEnabled ? new EntitlementClient() : null),
    [paymentsEnabled]
  );
  const clientRef = useRef(client);
  clientRef.current = client;

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authConfigured, setAuthConfigured] = useState(
    () => paymentsEnabled && Boolean(getHostedSupabase())
  );

  useEffect(() => {
    if (!paymentsEnabled) return;

    const supabase = getHostedSupabase();
    clientRef.current?.setSupabase(supabase);
    setAuthConfigured(Boolean(supabase));

    if (!supabase) {
      clientRef.current?.setSessionUser(null);
      setUserId(null);
      setUserEmail(null);
      setRevision((value) => value + 1);
      return;
    }

    const apply = (id: string | null, email: string | null) => {
      clientRef.current?.setSessionUser(id);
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
  }, [paymentsEnabled]);

  const isEntitled = useCallback(
    (queueUseId: string, fileIdentity: string) => {
      void revision;
      if (!client) return true;
      return client.isEntitled(queueUseId, fileIdentity);
    },
    [client, revision]
  );

  const canExport = useCallback(
    async (queueUseId: string, fileIdentity: string): Promise<ExportDecision> => {
      if (!client) return UNLOCKED;
      const decision = await client.canExport(queueUseId, fileIdentity);
      setRevision((value) => value + 1);
      return decision;
    },
    [client]
  );

  const refresh = useCallback(
    async (ids: Array<{ queueUseId: string; fileIdentity: string }>) => {
      if (!client) return;
      await client.refresh(ids);
      setRevision((value) => value + 1);
    },
    [client]
  );

  const grantDevUnlock = useCallback(
    (queueUseId: string, fileIdentity: string): ExportDecision => {
      if (!client) return UNLOCKED;
      const decision = client.grantDevUnlock(queueUseId, fileIdentity);
      setRevision((value) => value + 1);
      return decision;
    },
    [client]
  );

  const createCheckout = useCallback(
    async (items: CheckoutLineItem[]) => {
      if (!client) return { error: 'Payments are disabled in this build.' };
      return client.createCheckoutSession(items);
    },
    [client]
  );

  const signIn = useCallback(
    async (email: string) => {
      if (!paymentsEnabled) return;
      const supabase = getHostedSupabase();
      if (!supabase) {
        setAuthNotice('Supabase is not configured.');
        return;
      }
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      setAuthNotice(error ? error.message : `Check ${email} for a sign-in link.`);
    },
    [paymentsEnabled]
  );

  const signOut = useCallback(async () => {
    const supabase = getHostedSupabase();
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  useEffect(() => {
    if (!paymentsEnabled) return;
    const onOnline = () => setRevision((value) => value + 1);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [paymentsEnabled]);

  return {
    paymentsEnabled,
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
    isDevUnlockEnabled: client?.isDevUnlockEnabled ?? false,
    isBackendConfigured: client?.isBackendConfigured ?? false,
    isAuthConfigured: authConfigured,
    cloudKind: getCloudConnection().kind,
  };
}
