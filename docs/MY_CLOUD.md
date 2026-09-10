# My Cloud (Slice G)

Optional upload of a **paid full render** to the user’s Supabase project (hosted or BYO). Preview files never upload. A cloud failure must not block a local download that is already entitled. Audio never goes to Stripe.

History **metadata** (`processing_history`) stays a separate sync path from the audio blob (`user_library` + Storage bucket `renders`).

## Modes

| Mode | Who stores the audio | How to enable |
| --- | --- | --- |
| **Hosted** | The app’s Supabase project (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`) | Sign in. Copy must stay honest: this **uploads audio they chose to store** — opt-in, after that file’s purchase, never preview files. |
| **BYO Supabase** | The user’s project | Paste project URL + anon key in the in-app wizard. No rebuild. Credentials live in `localStorage`. |
| **This browser** | IndexedDB on this device | Wizard option so Save to my cloud is not a dead button when no project is configured. Not a hosted bucket. |

The app still boots with **no environment variables**. Cloud is optional.

## Deploy checklist (hosted or BYO)

1. Enable **Authentication → Email** (magic link).
2. Enable **Storage**.
3. Apply migrations in `supabase/migrations/` (or paste the SQL pack from the wizard / `src/lib/cloud/sqlPack.ts`):
   - `20260910140000_create_entitlements.sql` — per-file entitlements (Slice F). Not a lifetime license.
   - `20260910180000_create_user_library_and_renders.sql` — `user_library` + private `renders` bucket + RLS.
4. Confirm RLS: a user can only read/write Storage objects whose first folder is `auth.uid()`, and `user_library.storage_path` must start with `auth.uid()/`.
5. Hosted app: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` at build time. Users can still paste a different project at runtime (BYO).
6. Never put the **service role** key in the browser. Stripe secrets stay in Edge Functions only.

## Client gates

Upload asks the same per-file `canExport` path as Download:

- Unpaid / missing identity / unsigned-in (hosted & BYO) → refuse.
- `previewSeconds > 0` → refuse (preview bytes never upload).
- Paid full render → upload `{user_id}/{queue_use_id}/{filename}` and upsert `user_library`.
- Quota exceeded → refuse; local download still works.

A working in-memory Storage double (`MemoryCloudBackend`) covers unit tests. `IndexedDbCloudBackend` covers the local wizard path. A live hosted upload needs a real project; this environment typically does not have one.

## What never changes

- Settings updates are patches, not whole option objects.
- Rendered audio in IndexedDB is an `ArrayBuffer`, not a `Blob`.
- FFmpeg core is loaded via blob URL. `libopus` stays unlisted.
- Per-file payments stay per file. My Cloud is not a lifetime Studio unlock.
