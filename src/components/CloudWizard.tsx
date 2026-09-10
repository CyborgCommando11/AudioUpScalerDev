import { useState } from 'react';
import { Check, Cloud, Copy, HardDrive, KeyRound, Link2, Unplug } from 'lucide-react';
import { formatBytes } from '../audio/format';
import { CloudKind, CloudQuota } from '../lib/cloud/types';
import { BYO_CHECKLIST, BYO_SQL_PACK } from '../lib/cloud/sqlPack';
import { validateSupabaseCredentials } from '../lib/cloud/credentials';

export interface CloudWizardProps {
  kind: CloudKind;
  hostedAvailable: boolean;
  signedIn: boolean;
  userEmail?: string | null;
  quota: CloudQuota;
  connectError?: string | null;
  authNotice?: string | null;
  onSaveByo: (url: string, anonKey: string) => void;
  onUseLocal: () => void;
  onUseHosted: () => void;
  onDisconnect: () => void;
  onSignIn: (email: string) => void;
  onSignOut: () => void;
}

function kindLabel(kind: CloudKind): string {
  if (kind === 'hosted') return 'Hosted Supabase';
  if (kind === 'byo') return 'Your Supabase';
  if (kind === 'local') return 'This browser';
  return 'Not connected';
}

export function CloudWizard({
  kind,
  hostedAvailable,
  signedIn,
  userEmail,
  quota,
  connectError,
  authNotice,
  onSaveByo,
  onUseLocal,
  onUseHosted,
  onDisconnect,
  onSignIn,
  onSignOut,
}: CloudWizardProps) {
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [email, setEmail] = useState('');
  const [copied, setCopied] = useState(false);
  const [formErrors, setFormErrors] = useState<{ url?: string; anonKey?: string }>({});

  const submitByo = () => {
    const check = validateSupabaseCredentials(url, anonKey);
    setFormErrors(check.errors);
    if (!check.ok) return;
    onSaveByo(check.url, check.anonKey);
  };

  const copySql = async () => {
    try {
      await navigator.clipboard.writeText(BYO_SQL_PACK);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="panel p-6" data-testid="cloud-wizard">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-100">
            <Cloud className="h-5 w-5 text-cyan-300" />
            My Cloud
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Optional. After <span className="text-slate-300">that file&apos;s</span> purchase you
            may upload the paid full render. Preview files never upload. A cloud failure never
            blocks a local download. Audio never goes to Stripe.
          </p>
        </div>
        <span
          className={`chip ${
            kind === 'none'
              ? 'border-white/15 bg-white/5 text-slate-300'
              : 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200'
          }`}
        >
          {kind === 'local' ? <HardDrive className="h-3.5 w-3.5" /> : <Cloud className="h-3.5 w-3.5" />}
          {kindLabel(kind)}
        </span>
      </header>

      {kind !== 'none' && (
        <p className="mb-4 text-xs text-slate-400" data-testid="cloud-quota">
          Quota {formatBytes(quota.usedBytes)} / {formatBytes(quota.limitBytes)}
          {kind === 'local' ? ' · this browser only' : ''}
        </p>
      )}

      {kind === 'hosted' && (
        <p className="mb-4 rounded-xl border border-cyan-400/20 bg-cyan-400/10 px-3 py-2 text-xs leading-relaxed text-cyan-100">
          Hosted mode uses this app&apos;s Supabase project. Saving to My Cloud{' '}
          <strong>uploads audio you chose to store</strong> — opt-in, after that file&apos;s
          purchase, never for preview files. History metadata sync stays separate from the audio
          blob.
        </p>
      )}

      {kind === 'byo' && (
        <p className="mb-4 rounded-xl border border-violet-400/20 bg-violet-400/10 px-3 py-2 text-xs leading-relaxed text-violet-100">
          Audio is stored in <span className="font-mono">{userEmail ? 'your project' : 'the project you pasted'}</span>.
          Only objects under your user id can be read or written (RLS). History metadata sync is
          still separate from the render bytes.
        </p>
      )}

      <div className="space-y-4">
        {hostedAvailable && kind !== 'hosted' && (
          <button
            type="button"
            onClick={onUseHosted}
            className="w-full rounded-xl border border-white/15 px-3 py-2 text-left text-xs text-slate-200 hover:border-cyan-400/40"
          >
            Use the app&apos;s hosted Supabase
          </button>
        )}

        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Bring your own Supabase
          </p>
          <ol className="mb-3 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-slate-500">
            {BYO_CHECKLIST.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
          <div className="mb-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copySql()}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-white/30"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'SQL copied' : 'Copy SQL pack'}
            </button>
          </div>
          <label className="field-label" htmlFor="byo-url">
            Project URL
          </label>
          <div className="mb-2 flex items-center gap-2">
            <Link2 className="h-3.5 w-3.5 flex-shrink-0 text-slate-500" />
            <input
              id="byo-url"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://your-project.supabase.co"
              className="select-input py-2 text-xs"
              autoComplete="off"
            />
          </div>
          {formErrors.url && (
            <p className="mb-2 text-[11px] text-rose-300" role="alert">
              {formErrors.url}
            </p>
          )}
          <label className="field-label" htmlFor="byo-anon">
            Anon key
          </label>
          <div className="mb-2 flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 flex-shrink-0 text-slate-500" />
            <input
              id="byo-anon"
              type="password"
              value={anonKey}
              onChange={(event) => setAnonKey(event.target.value)}
              placeholder="eyJ… or sb_publishable_…"
              className="select-input py-2 text-xs"
              autoComplete="off"
            />
          </div>
          {formErrors.anonKey && (
            <p className="mb-2 text-[11px] text-rose-300" role="alert">
              {formErrors.anonKey}
            </p>
          )}
          <button
            type="button"
            onClick={submitByo}
            data-testid="connect-byo"
            className="mt-1 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 px-3 py-2 text-xs font-semibold text-slate-950"
          >
            Connect my project
          </button>
        </div>

        {kind !== 'local' && (
          <button
            type="button"
            onClick={onUseLocal}
            data-testid="connect-local"
            className="w-full rounded-xl border border-dashed border-white/15 px-3 py-2 text-xs text-slate-400 hover:border-white/30 hover:text-slate-200"
          >
            Try in this browser (local library, not a Supabase project)
          </button>
        )}

        {kind !== 'none' && (
          <button
            type="button"
            onClick={onDisconnect}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-400 hover:border-rose-400/40 hover:text-rose-200"
          >
            <Unplug className="h-3.5 w-3.5" />
            Disconnect cloud
          </button>
        )}

        {connectError && (
          <p className="text-[11px] text-rose-300" role="alert">
            {connectError}
          </p>
        )}

        {(kind === 'hosted' || kind === 'byo') && (
          <form
            className="rounded-xl border border-white/10 bg-black/20 p-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (email.trim()) onSignIn(email.trim());
            }}
          >
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Sign in
            </p>
            {signedIn ? (
              <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span className="truncate">{userEmail ?? 'Signed in'}</span>
                <button type="button" onClick={onSignOut} className="underline underline-offset-2">
                  Sign out
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <label className="sr-only" htmlFor="cloud-email">
                  Email for My Cloud
                </label>
                <input
                  id="cloud-email"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-xs text-slate-200"
                />
                <button type="submit" className="text-xs text-cyan-300 underline underline-offset-2">
                  Email link
                </button>
              </div>
            )}
            {authNotice && <p className="mt-2 text-[11px] text-slate-500">{authNotice}</p>}
          </form>
        )}
      </div>
    </section>
  );
}
