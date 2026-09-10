# My Cloud (Slice G)

Optional upload of a render **the user chose to store**, to their Supabase project (hosted or BYO) or to this browser. Preview files never upload. A cloud failure must not block a local download. Audio never goes to Stripe.

While `VITE_PAYMENTS_ENABLED` is true, upload is additionally gated on that file's purchase, exactly as in [`PAYMENTS.md`](PAYMENTS.md). With payments off — the default — the only gate is the user pressing **Save to my cloud**.

History **metadata** (`processing_history`) stays a separate sync path from the audio blob (`user_library` + Storage bucket `renders`).

## Modes

The wizard opens on a three-path chooser, each with its tradeoff stated in plain language.

| Mode | Who stores the audio | How to enable | Tradeoff |
| --- | --- | --- | --- |
| **This browser** | IndexedDB on this device | One click, the default | No setup and nothing leaves the device, but it is gone if you clear site data and it does not follow you to another browser |
| **BYO Supabase** | The user's own project | Paste a project URL or bare ref plus the anon key. No rebuild; credentials live in `localStorage` | Real off-device storage you own, at the cost of about five minutes of Supabase setup |
| **Hosted** | The app's Supabase project (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`) | Sign in. Only offered when the build has those env vars | Nothing to configure, but the audio sits in someone else's project |

The app still boots with **no environment variables**. Cloud is optional.

## Bring your own project

`src/lib/cloud/credentials.ts` normalises what people actually paste:

- A bare project ref — `abc123def456` — becomes `https://abc123def456.supabase.co`.
- Whitespace and trailing slashes are trimmed; a missing scheme becomes `https://`.
- A pasted dashboard URL (`https://supabase.com/dashboard/project/<ref>/...`) is rejected with the ref it found, because the dashboard host is not the API host.
- A `service_role` key is refused by name — that key must never reach a browser.

The wizard shows the URL it will actually use before you connect, copies the whole SQL pack in one click alongside a "what this creates" summary, and deep-links `https://supabase.com/dashboard/project/<ref>/sql/new` once the ref is known. `supabase/migrations/` remains the source of truth for that SQL.

## Test connection

`src/lib/cloud/diagnostics.ts` runs the checklist and maps failures to something actionable rather than "something went wrong":

| Check | Passes when | Typical failure |
| --- | --- | --- |
| Project reachable | `GET /auth/v1/settings` answers with the anon key | bad URL, bad key, CORS, offline |
| Email sign-in enabled | that settings payload reports an email provider | Auth → Email is off |
| Signed in | there is a session | sign in first; the write probes are skipped without one |
| `renders` bucket | `storage.from('renders').list()` answers | bucket missing, or storage RLS |
| `user_library` table | a one-row select answers | migration not applied (`42P01`) |
| Can upload | a tiny probe object writes to `{auth.uid()}/__connection-test/probe.bin` | storage insert policy missing (`42501`) |
| Can delete | that probe is removed again | storage delete policy missing |

An RLS refusal on the probe path is reported as proof the object exists, not as a missing bucket. The probe is always cleaned up when the upload succeeded.

Disconnecting or switching projects clears the stored credentials and mode only. Local library rows and renders stay where they are.

## Deploy checklist (hosted or BYO)

1. Enable **Authentication → Email** (magic link).
2. Enable **Storage**.
3. Apply migrations in `supabase/migrations/` (or paste the SQL pack from the wizard / `src/lib/cloud/sqlPack.ts`):
   - `20260910140000_create_entitlements.sql` — per-file entitlements (Slice F). Only used when payments are enabled. Not a lifetime license.
   - `20260910180000_create_user_library_and_renders.sql` — `user_library` + private `renders` bucket + RLS.
4. Confirm RLS: a user can only read/write Storage objects whose first folder is `auth.uid()`, and `user_library.storage_path` must start with `auth.uid()/`.
5. Hosted app: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` at build time. Users can still paste a different project at runtime (BYO).
6. Never put the **service role** key in the browser. Stripe secrets stay in Edge Functions only.

## Client gates

`decideCloudUpload` refuses, in this order:

- Not configured / not signed in (hosted & BYO) / missing rendered audio → refuse.
- `previewSeconds > 0` → refuse (preview bytes never upload) — payments-enabled builds only, since an off build has no reason to call a chosen preview length a lock.
- Unpaid or missing identity → refuse — payments-enabled builds only.
- Otherwise upload `{user_id}/{queue_use_id}/{filename}` and upsert `user_library`.
- Quota exceeded → refuse; local download still works.

A working in-memory Storage double (`MemoryCloudBackend`) covers unit tests. `IndexedDbCloudBackend` covers the local wizard path, and `runLocalConnectionTest` runs the same checklist against it. A live hosted upload needs a real project; this environment typically does not have one.

## What never changes

- Settings updates are patches, not whole option objects.
- Rendered audio in IndexedDB is an `ArrayBuffer`, not a `Blob`.
- FFmpeg core is loaded via blob URL. `libopus` stays unlisted.
- Storage objects stay under `{auth.uid()}/…`. Making setup easier did not weaken RLS.
- Per-file payments stay per file when enabled. My Cloud is not a lifetime Studio unlock.
