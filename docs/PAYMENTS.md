# Per-file download payments

> **Status: implemented but disabled by default.** The whole gate described below sits behind one flag, `VITE_PAYMENTS_ENABLED`, which defaults to **false**. A fresh clone with no environment variables encodes full length and allows every export — Download, Download all, history download, save-to-folder, stems and Save to my cloud — with no payment, no account and no lock UI, and makes no entitlement request. Set `VITE_PAYMENTS_ENABLED=true` to restore exactly the per-file model in this document. It stays **per file**; it did not become a lifetime license.

Canonical commerce spec for AudioUpScaler. Preview stays free and fully local. Each file’s full download is a separate paid gate. Each time the user uses the app for a file, they pay for that file.

This is product, not an optional flavour. Do not ship a global `isPremium` flag, a lifetime Studio license as the default, or a subscription as the default.

Lifetime license and subscription are later **maybes**. They are not the v1 model.

**Do not implement Stripe or entitlements in the Slice A queue-stability work.** This file is the commerce spec. Slice F implements it.

---

## The switch

`isPaymentsEnabled()` in `src/lib/payments/config.ts` reads `VITE_PAYMENTS_ENABLED` and is the only place the answer is derived. It is threaded as an explicit `paymentsEnabled` argument through the pure gates in `src/lib/payments/gates.ts`, `useEntitlements`, `useJobQueue`, `useCloudLibrary` and the components, so nothing re-reads the environment ad hoc and every gate can be tested in both states.

| Surface | `VITE_PAYMENTS_ENABLED` unset / false (default) | true |
| --- | --- | --- |
| Encode length | Whatever the user picked, including Full | Free preview; unpaid "Full" is capped at 30 s |
| Download / Download all / Both | Free | Locked per file until that file is paid |
| History download | Free | Locked unless that row's `queue_use_id` + `file_identity` are entitled |
| Save to folder / Stems | Free | Paid files only, re-encoded full length first |
| Save to my cloud | Free, still opt-in per press | After that file's purchase only |
| Entitlement network calls | None. No `can-export`, no auth listener, no Stripe module reached | As specified below |
| Lock icons, "Pay to download", preview copy | Absent | Shown |
| `VITE_PAYMENTS_DEV_UNLOCK` | Irrelevant — nothing to unlock | Test-only per-file bypass |

Everything else — `src/lib/payments/*`, the `entitlements` table and its RLS, and the `create-checkout-session` / `stripe-webhook` / `can-export` Edge Functions — is unchanged and still in the tree, so turning the flag on is a one-variable change rather than a re-implementation.

Persisted state from a payments-on build is ignored, not trusted, when the flag is off: a history row that carries `entitled: false` still downloads, and a cached grant cannot lock anything.

---

## Product rule

Users may decode, upmix, meter, and A/B a **preview** (existing `previewSeconds`: 15 / 30 / 60) for free. The full-length render leaving the tab — Download, Download all, history full-file download, save-to-folder, Save to My Cloud — is locked until **that job/file** has a server-verified payment.

One payment unlocks **that use of that file** only:

| Unlocks | Does not unlock |
| --- | --- |
| Full encode + download of the paid job | Any other track in the batch |
| Retry of a failed encode on the **same** paid job | A different codec / layout / rate / preset of the same source |
| Download of the same paid job after the queue is **restored** | The same source after the job is **cleared** and re-queued |
| Save to My Cloud for **that** paid file | A global “Studio” or account-wide premium state |

The user said “each time.” A different track is a new payment. Clearing the job and dropping the file in again is a new payment.

---

## File identity (not job id)

Job ids are too fragile as the only key. Slice A restores the queue from IndexedDB and may recreate `File` objects; history rows and cloud objects will not share the React job id.

Bind each entitlement to a **stable file identity**, stored per signed-in user in Supabase:

```
file_identity = SHA-256( source_bytes || "\n" || settings_canonical )
settings_canonical = codec + "|" + layout + "|" + sampleRate + "|" + preset
```

Example: `flac|7.1|96000|cinematic`.

Use the raw source `ArrayBuffer` (the bytes the user dropped), not the filename, MIME type, or job id. Hash in a worker so the UI thread does not stall on library tracks.

`settings_canonical` is exactly codec, layout, sample rate, and upmix preset — the four knobs that define a distinct paid product. Spatial fine-tuning, loudness, bit depth, and bitrate ride along with that product for v1 and do **not** mint a new identity. Changing codec, layout, rate, or preset is a different product and a new payment.

### Queue-use id (so “each time” is real)

`file_identity` says *what* was purchased. It must not become a forever license for that hash. Persist a `queue_use_id` (UUID) on the queue record when the file is enqueued:

- **Same restored queue:** `queue_use_id` is written to IndexedDB with the source bytes. Refresh / crash restore keeps it. The paid job stays unlocked.
- **Job cleared, then re-queued:** new `queue_use_id`. Same bytes and settings still require a new payment.
- **Failed checkout:** reuse the same `queue_use_id` and the same Stripe idempotency key so a retry cannot double-charge.
- **Failed encode after a successful payment:** same `queue_use_id`, already entitled, no new Checkout.

Server unique key for a paid row: `(user_id, queue_use_id)`. Store `file_identity` on the row for audit and for matching a restored job whose React `id` changed.

---

## Batch of N files

A batch of N files is **N entitlements**. Paying for one must not unlock the other N−1.

One Stripe Checkout session with **N line items** is allowed (one redirect, N products). The webhook must insert **N entitlement rows**, one per `queue_use_id` / `file_identity` in the session metadata. If the user pays for a subset (or a later session covers only one line), only those rows become `paid`.

Download all includes **only paid** completed jobs. Unpaid jobs stay in the list, locked, and are omitted from the zip / multi-download.

---

## What stays free vs what is locked

### Free (no account required to audition)

- Drop, queue, cancel, remove.
- Cheap probe + prefix waveform (Slice A).
- Preview encode at 15 / 30 / 60 seconds.
- `ComparePlayer` and `ChannelMeter` on the preview.
- Settings edits (patch-only, as today).

Copy must be honest: never label a truncated preview as a full download.

### Locked until **that file** is paid

- **Download** on the job card.
- **Download all** (paid items only).
- History **full-file** download of an unpaid or preview-only row.
- Save-to-folder (`showDirectoryPicker`, Slice D).
- **Save to My Cloud** (Slice G) — upload is allowed only **after that file’s purchase**, per file.

Process may run before payment, but the bytes on disk stay preview-capped until entitlement is verified. After payment, re-encode the full file locally (or unlock a full `ArrayBuffer` already on-device). Audio never goes to Stripe.

A history row created from a **paid** full encode may stay downloadable after the job is removed from the queue — that artifact was already purchased. Re-queueing the source to make a **new** render is a new payment.

---

## Charge / no-charge matrix

| Event | Charge? |
| --- | --- |
| First full-download (or full encode) of a queued file | Yes |
| Another track in the same batch | Yes (its own entitlement) |
| Same source, different codec / layout / rate / preset | Yes |
| Job cleared, same file dropped in again | Yes |
| Checkout fails (card decline, close tab, webhook miss) then retry | No — same `queue_use_id`, idempotent Checkout |
| Encode fails after payment, user hits retry | No |
| Refresh / crash; Slice A restores the same queue | No — still unlocked |
| Download again on the already-paid restored job | No |
| Save to My Cloud for a file already paid in this use | No extra charge |

---

## Client state (fail closed)

There is no account-wide premium boolean.

The client holds a set of entitled `queue_use_id`s (and the matching `file_identity`) fetched from Supabase under RLS. Download buttons ask a server `can-export` (or equivalent) and **fail closed**: if Auth is missing, the network is down and no valid signed cache exists, or the row is not `paid`, the control stays locked.

Offline: cache a **signed, expiring** entitlement for the paid `queue_use_id`s only; re-validate when online. A cached grant must not unlock a newly queued file with the same `file_identity`.

The app still boots with no environment variables. Payments simply stay unavailable (everything remains a free preview) until Supabase + Stripe are configured. That is not a back door to full downloads.

---

## Backend

There is no separate app server. Entitlements cannot be trusted if they are checked only in the browser.

- **Auth:** Supabase magic-link / email. Required before Checkout. Restore purchase = sign in again and read `entitlements` via RLS.
- **Processor:** Stripe Checkout + webhook signature verification on a Supabase Edge Function. Taxes: Stripe Tax. No crypto-only gate.
- **Edge Function `create-checkout-session`** (authenticated): accepts one or more `{ queue_use_id, file_identity, filename }` line items; returns a Checkout URL. Stripe idempotency key: `checkout:{user_id}:{sorted queue_use_ids}`. Writes `pending` rows. Returns HTTP 501 with the documented body when Stripe secrets are missing.
- **Edge Function `stripe-webhook`:** raw body + `Stripe-Signature`. On `checkout.session.completed`, upsert one `paid` row per line item. Never trust the browser to mark paid. `supabase/config.toml` sets `verify_jwt = false` for this function. Returns HTTP 501 with a documented payload when webhook secrets are missing.
- **Edge Function `can-export`:** `{ queue_use_id, file_identity }` → allow / deny. Fail closed. A paid check also returns a signed, expiring grant for the offline cache.

`entitlements` table (per user, per use — not `kind: studio`):

| Column | Role |
| --- | --- |
| `id` | UUID primary key |
| `user_id` | Auth user |
| `queue_use_id` | This enqueue / restore identity |
| `file_identity` | `SHA-256(bytes \|\| settings)` |
| `settings` | jsonb: codec, layout, sampleRate, preset |
| `source_filename` | Display only |
| `stripe_checkout_session_id` | Dedupe webhook |
| `stripe_payment_intent_id` | Receipts / refunds |
| `status` | `pending` \| `paid` \| `failed` \| `consumed` |
| `paid_at` | Set by webhook only |
| `created_at` | |

Unique: `(user_id, queue_use_id)`. Unique: `stripe_checkout_session_id` (nullable until paid). RLS: a user can read only their rows. Writes from the webhook use the service role.

`consumed` is optional: set when the user clears the job if you want the server to match the “each time” rule even if a stale client retries the old `queue_use_id`. A restored queue must **not** consume.

A **dev/test bypass** (`VITE_PAYMENTS_DEV_UNLOCK`) writes a local grant for one `queue_use_id`. It defaults OFF. Production without Stripe stays fail-closed: preview works, downloads stay locked.

This is end-user checkout, not a Cloud Agent paying for APIs. Do not implement Stripe/x402 agent-pay plugins.

---

## Slice G — My Cloud is per file (done)

Upload remains **after that file’s purchase**, per file. Preview bytes never upload. A paid file in a batch may sync; its unpaid neighbours must not. A cloud failure must not block a local download that is already entitled.

Hosted vs BYO Supabase is the storage target; the gate is the per-file entitlement, not “this account is premium.” See [`docs/MY_CLOUD.md`](MY_CLOUD.md).

---

## Later maybes (not v1)

- Lifetime “Studio unlock” (account + device license).
- Monthly / annual subscription.
- Pay-what-you-want or credits for long 192 kHz 7.1 encodes.
- Gift codes, studio seats, family / device transfer.

If any of these ship later, they grant entitlements by writing the same per-file rows (or a clearly separate `license` table). They must not introduce a client-side `isPremium` shortcut that skips `can-export`.

---

## Slice F done when

Judged with `VITE_PAYMENTS_ENABLED=true`; with the flag off, points 2–5 are vacuous because nothing is locked.

1. Preview is free and local; no audio is uploaded to collect payment.
2. Every locked surface above checks a **per-file** server entitlement and fails closed.
3. A batch of N requires N entitlements; one Checkout with N line items is OK.
4. Failed checkout and failed-encode retry do not double-charge.
5. Restored queue keeps paid jobs unlocked; cleared + re-queued jobs charge again.
6. No global premium flag. Lifetime / subscription are absent or explicitly later.
