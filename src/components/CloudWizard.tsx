import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  ExternalLink,
  HardDrive,
  KeyRound,
  Link2,
  Loader2,
  MinusCircle,
  Server,
  Unplug,
  XCircle,
} from 'lucide-react';
import { formatBytes } from '../audio/format';
import { CloudKind, CloudQuota, SupabaseCredentials } from '../lib/cloud/types';
import { BYO_SQL_PACK, SQL_PACK_CREATES } from '../lib/cloud/sqlPack';
import {
  normaliseProjectUrl,
  sqlEditorUrlFor,
  validateSupabaseCredentials,
} from '../lib/cloud/credentials';
import { CloudCheck, CloudConnectionReport } from '../lib/cloud/diagnostics';

export interface CloudWizardProps {
  kind: CloudKind;
  hostedAvailable: boolean;
  signedIn: boolean;
  userEmail?: string | null;
  quota: CloudQuota;
  connectError?: string | null;
  authNotice?: string | null;
  paymentsEnabled?: boolean;
  credentials?: SupabaseCredentials | null;
  onSaveByo: (url: string, anonKey: string) => void;
  onUseLocal: () => void;
  onUseHosted: () => void;
  onDisconnect: () => void;
  onSignIn: (email: string) => void;
  onSignOut: () => void;
  onTestConnection?: () => Promise<CloudConnectionReport>;
}

function kindLabel(kind: CloudKind): string {
  if (kind === 'hosted') return 'Hosted Supabase';
  if (kind === 'byo') return 'Your Supabase';
  if (kind === 'local') return 'This browser';
  return 'Not connected';
}

interface PathCardProps {
  active: boolean;
  title: string;
  tagline: string;
  tradeoff: string;
  icon: React.ReactNode;
  testId: string;
  onSelect: () => void;
  disabled?: boolean;
}

function PathCard({
  active,
  title,
  tagline,
  tradeoff,
  icon,
  testId,
  onSelect,
  disabled = false,
}: PathCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled || active}
      aria-pressed={active}
      data-testid={testId}
      className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-default ${
        active
          ? 'border-cyan-400/50 bg-cyan-400/10'
          : 'border-white/10 hover:border-white/30 disabled:opacity-40'
      }`}
    >
      <span className="flex items-center gap-2 text-xs font-semibold text-slate-100">
        {icon}
        {title}
        {active && <span className="text-[10px] font-normal text-cyan-300">· in use</span>}
      </span>
      <span className="mt-1 block text-[11px] leading-relaxed text-slate-400">{tagline}</span>
      <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">{tradeoff}</span>
    </button>
  );
}

function CheckRow({ check }: { check: CloudCheck }) {
  const icon =
    check.state === 'pass' ? (
      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-300" aria-hidden />
    ) : check.state === 'fail' ? (
      <XCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-rose-300" aria-hidden />
    ) : (
      <MinusCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-slate-500" aria-hidden />
    );

  return (
    <li className="flex items-start gap-2" data-testid={`check-${check.id}`} data-state={check.state}>
      {icon}
      <span className="min-w-0">
        <span
          className={`block text-[11px] font-medium ${
            check.state === 'pass'
              ? 'text-emerald-200'
              : check.state === 'fail'
                ? 'text-rose-200'
                : 'text-slate-400'
          }`}
        >
          {check.label}
        </span>
        <span className="block text-[11px] leading-relaxed text-slate-500">{check.detail}</span>
        {check.state === 'fail' && check.hint && check.hint !== check.detail && (
          <span className="block text-[11px] leading-relaxed text-amber-200">{check.hint}</span>
        )}
      </span>
    </li>
  );
}

export function CloudWizard({
  kind,
  hostedAvailable,
  signedIn,
  userEmail,
  quota,
  connectError,
  authNotice,
  paymentsEnabled = true,
  credentials,
  onSaveByo,
  onUseLocal,
  onUseHosted,
  onDisconnect,
  onSignIn,
  onSignOut,
  onTestConnection,
}: CloudWizardProps) {
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [email, setEmail] = useState('');
  const [copied, setCopied] = useState(false);
  const [showByo, setShowByo] = useState(false);
  const [formErrors, setFormErrors] = useState<{ url?: string; anonKey?: string }>({});
  const [report, setReport] = useState<CloudConnectionReport | null>(null);
  const [testing, setTesting] = useState(false);

  const normalisedUrl = useMemo(() => normaliseProjectUrl(url), [url]);
  const sqlEditorUrl = useMemo(
    () => sqlEditorUrlFor(normalisedUrl || credentials?.url || ''),
    [credentials?.url, normalisedUrl]
  );
  const byoOpen = showByo || kind === 'byo';

  const submitByo = () => {
    const check = validateSupabaseCredentials(url, anonKey);
    setFormErrors(check.errors);
    if (!check.ok) return;
    setReport(null);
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

  const runTest = async () => {
    if (!onTestConnection) return;
    setTesting(true);
    try {
      setReport(await onTestConnection());
    } finally {
      setTesting(false);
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
            Optional, and off until you pick a mode. Saving{' '}
            <span className="text-slate-300">uploads audio you chose to store</span>, one render at
            a time.{' '}
            {paymentsEnabled
              ? 'Only after that file’s purchase, never preview files.'
              : 'Nothing uploads on its own, and a cloud failure never blocks a local download.'}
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

      <div className="space-y-4">
        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Where should renders live?
          </p>
          <PathCard
            active={kind === 'local'}
            testId="connect-local"
            onSelect={onUseLocal}
            icon={<HardDrive className="h-3.5 w-3.5 text-slate-300" />}
            title="This browser"
            tagline="No setup at all. Renders go into IndexedDB on this device."
            tradeoff="Lost if you clear site data, and not shared with your other machines."
          />
          <PathCard
            active={kind === 'byo'}
            testId="choose-byo"
            onSelect={() => setShowByo(true)}
            icon={<Server className="h-3.5 w-3.5 text-slate-300" />}
            title="Bring your own Supabase"
            tagline="Paste a project ref or URL plus the anon key. Nothing to rebuild."
            tradeoff="Two minutes of setup: enable email sign-in, run one SQL pack."
          />
          <PathCard
            active={kind === 'hosted'}
            testId="connect-hosted"
            onSelect={onUseHosted}
            disabled={!hostedAvailable}
            icon={<Cloud className="h-3.5 w-3.5 text-slate-300" />}
            title="Hosted"
            tagline={
              hostedAvailable
                ? 'This app’s own Supabase project. Sign in and go.'
                : 'Unavailable — this build has no VITE_SUPABASE_URL / ANON_KEY set.'
            }
            tradeoff={
              hostedAvailable
                ? 'Your audio sits in the operator’s bucket under your user id.'
                : 'Ask whoever deployed this build, or use one of the modes above.'
            }
          />
        </div>

        {kind === 'byo' && (
          <p className="rounded-xl border border-violet-400/20 bg-violet-400/10 px-3 py-2 text-xs leading-relaxed text-violet-100">
            Audio is stored in{' '}
            <span className="font-mono">{credentials?.url ?? 'the project you pasted'}</span>. Only
            objects under your user id can be read or written (RLS). History metadata sync is still
            separate from the render bytes.
          </p>
        )}

        {kind === 'hosted' && (
          <p className="rounded-xl border border-cyan-400/20 bg-cyan-400/10 px-3 py-2 text-xs leading-relaxed text-cyan-100">
            Hosted mode uses this app&apos;s Supabase project. Saving to My Cloud{' '}
            <strong>uploads audio you chose to store</strong> — opt-in, one render at a time.
            History metadata sync stays separate from the audio blob.
          </p>
        )}

        {byoOpen && (
          <div className="rounded-xl border border-white/10 bg-black/20 p-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {kind === 'byo' ? 'Switch project' : 'Bring your own Supabase'}
            </p>

            <label className="field-label" htmlFor="byo-url">
              Project URL or ref
            </label>
            <div className="mb-1 flex items-center gap-2">
              <Link2 className="h-3.5 w-3.5 flex-shrink-0 text-slate-500" />
              <input
                id="byo-url"
                type="text"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="abcdefgh  or  https://abcdefgh.supabase.co"
                className="select-input py-2 text-xs"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            {normalisedUrl && normalisedUrl !== url.trim() && (
              <p className="mb-2 text-[11px] text-slate-500" data-testid="byo-url-preview">
                Will connect to <span className="font-mono text-slate-300">{normalisedUrl}</span>
              </p>
            )}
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
                spellCheck={false}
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
              {kind === 'byo' ? 'Use this project instead' : 'Connect my project'}
            </button>

            <div className="mt-3 border-t border-white/10 pt-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copySql()}
                  data-testid="copy-sql"
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-white/30"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? 'SQL copied' : 'Copy the whole SQL pack'}
                </button>
                {sqlEditorUrl && (
                  <a
                    href={sqlEditorUrl}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="sql-editor-link"
                    className="flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-white/30"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open the SQL editor
                  </a>
                )}
              </div>
              <p className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                What this creates
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-slate-500">
                {SQL_PACK_CREATES.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {kind !== 'none' && onTestConnection && (
          <div>
            <button
              type="button"
              onClick={() => void runTest()}
              disabled={testing}
              data-testid="test-connection"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50 disabled:opacity-50"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {testing ? 'Testing…' : 'Test connection'}
            </button>
            {report && (
              <ul
                className="mt-3 space-y-2 rounded-xl border border-white/10 bg-black/20 p-3"
                data-testid="connection-report"
                data-ok={report.ok ? 'true' : 'false'}
              >
                {report.checks.map((check) => (
                  <CheckRow key={check.id} check={check} />
                ))}
              </ul>
            )}
          </div>
        )}

        {kind !== 'none' && (
          <button
            type="button"
            onClick={() => {
              setReport(null);
              onDisconnect();
            }}
            data-testid="disconnect-cloud"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-400 hover:border-rose-400/40 hover:text-rose-200"
          >
            <Unplug className="h-3.5 w-3.5" />
            Disconnect
          </button>
        )}

        {kind !== 'none' && (
          <p className="text-[11px] leading-relaxed text-slate-500">
            Renders already saved in this browser stay where they are when you switch modes.
          </p>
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
              Sign in to {kind === 'byo' ? 'your project' : 'the hosted project'}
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
