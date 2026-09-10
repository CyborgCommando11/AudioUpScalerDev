# AudioUpScaler product roadmap

Living plan for the local-first upmixer. Preview processing stays on the device. **Each file’s full download is a separate paid gate** (not a lifetime Studio unlock). Cloud upload is opt-in after **that file’s** purchase, never required to audition a track. Canonical commerce spec: [`docs/PAYMENTS.md`](PAYMENTS.md).

Identity that must not change:

- Patch-only settings updates (two edits in the same tick must not clobber each other).
- Encoder probe before the first render; `libopus` stays unlisted (wasm core traps).
- FFmpeg core loaded via blob URL (Vite rewrites root-relative worker imports with `?import`).
- WebAssembly trap → discard the core and reload. Ordinary exit codes must not reload.
- Rendered audio stored as `ArrayBuffer`, not `Blob` (IndexedDB + `fake-indexeddb`).
- UI shows the file sample rate from FFmpeg logs, never `AudioAnalysis.sampleRate` (Web Audio resample rate).
- The app boots with no environment variables. Supabase is optional.

---

## Slice A — Stability (now)

User-reported: the tab reloads the first time a track is added from a music library; a short WAV from the picker does not reproduce it. Strongest hypothesis is a tab crash / OOM from full-file `decodeAudioData` of a large library track, plus jobs living only in React state so a refresh empties the queue. Secondary: Vite full reload in `npm run dev`, and DropZone `<input type="file">` / click handling.

1. **Stop full-decoding on add.** Probe duration and channels cheaply (container headers, then FFmpeg `-i` once the engine is warm). Waveforms come from a leading prefix (about 15–30 seconds / a few MB), never from `arrayBuffer` + `decodeAudioData` of the entire file. Full decode must not block queueing.
2. **Guard large files.** If byte size (or a decoded-sample budget) would blow the tab, skip the waveform, show a clear JobCard message, and still enqueue the file.
3. **Persist the queue.** Store pending source audio as `ArrayBuffer`s in IndexedDB (RenderStore pattern or a sibling). A crash or refresh restores the queue. Recreate `File` from buffer + name + type. Cap the store so it does not fight the 512 MB render budget.
4. **Harden DropZone.** Real button semantics (`type="button"`), `preventDefault` so a drop cannot navigate the page, no double-firing overlay click, keep clearing the input value after `change`. Tests cover the file-input `change` event, not only drag-and-drop.
5. **Warm the engine on idle** after first paint so the first Process is not a cold 32 MB WASM fetch. Do not `load()` on every file add. Do not reload the core on ordinary exit codes. Keep blob-URL core loading.

Out of scope for Slice A: payments, Stripe, audio upload, new engines, new spatial knobs.

---

## Slice B — Spatial desk (done)

Shipped on `agent/spatial-fine-tuning-26a1`. A mixing desk for the existing engines, still patch-only settings.

- Front width and centre extract.
- Independent rear vs side level and delay (defaults remain 18 ms rear / 9 ms side).
- Surround HPF separate from LFE LPF; surround LPF; optional front HPF.
- Phase invert; surround reverb (`aecho` mix / delay / decay); LFE slope.
- Named snapshots: Film, Music, Night, Dialogue, Club — stored like settings, applied as patches.
- Reset this engine vs reset all spatial; import / export spatial JSON.
- Matrix honours width, extract, levels and polarity; delay / crossovers / echo stay cinematic (documented in the UI).
- ChannelMeter mute / solo is a reading aid only. ComparePlayer can A/B two completed snapshot renders.

---

## Slice C — New engines (done)

Shipped on `agent/upmix-engines-26a1`. Existing Direct / Matrix / Cinematic engines stay. No Dolby / DTS / Neural / Pro Logic branding.

| Engine | Intent |
| --- | --- |
| Dialogue / Night | Centre-forward, ducked surrounds, stronger LFE low-pass, light compression on FC. |
| Music / Concert | Weaker centre, wider fronts, hall `aecho` on surrounds, little LFE. |
| Decorrelated ambient | 10 ms Haas delay on FR plus mild `aphaser` / `aecho` on surrounds. |
| Bass-managed Direct | Direct copy **with** LFE crossover (Direct still writes `LFE=0`). |
| Downmix-safe | In-phase coefficients that survive a later fold-back to stereo without combing. |
| Passthrough remix | Skip the stereo fold; remap the source layout to the target. |
| Custom | Cinematic graph with every spatial control unlocked. |

4.0 and 5.0 layouts remain a maybe.

---

## Slice D — Local integrations (done)

Shipped on `agent/local-integrations-26a1`. Local-first; audio never uploads. Per-file payments stay plan-only (Slice F).

- **Named user presets** — engine + spatial desk + codec stored in `localStorage` and applied as one patch.
- **Shareable settings URLs** — `#s=` (or `?s=`) JSON of the recipe, never audio.
- **Save to folder** via `showDirectoryPicker` for album batches; sequential download when the API is missing.
- **Channel stems** — 6 or 8 mono 24-bit WAVs from a completed 5.1 / 7.1 render, written to a folder or downloaded.
- **Metadata copy** — `-map_metadata 0` into FLAC / ALAC / AAC / MP3. Attached cover art is copied with `-c:v copy` into FLAC and M4A when FFmpeg reported a video stream; the encode retries without the picture if copy fails. MP3 cover mapping is deferred (wasm/id3 attached-pic is unreliable).
- **Binaural headphone preview** — Web Audio HRTF panners at ITU speaker angles; documented ITU-R BS.775 fold if the device is stereo or `PannerNode` is missing. `sofalizer` is not in the wasm core.
- **Multichannel Web Audio output** — Auto/Speakers uses discrete channels when `AudioContext.destination.maxChannelCount` is ≥ 6 / 8.
- **Per-job overrides** — a queued track can use a different engine or saved recipe than the batch desk.

Out of scope: Stripe, audio upload, Slice E remembered folders / media-server plugins.

---

## Slice E — Remember music folder (done)

Shipped on `agent/library-folder-26a1`. Local-first; audio never uploads. Per-file payments stay plan-only (Slice F).

- **Remember a music folder** via `showDirectoryPicker` with read permission.
- Persist the directory handle in IndexedDB. A later visit uses `queryPermission` / `requestPermission` and re-opens the folder without the full picker when the browser allows it.
- Browse and filter audio files in that folder plus one album / artist subfolder, then add them to the existing queue (`useJobQueue.addFiles`).
- File-input DropZone stays as the fallback when File System Access is missing.

This is the original “first add from music library refreshes” follow-through: permission + persisted handles + the queue IndexedDB from Slice A.

**Later, optional — not the default:** a Jellyfin / Navidrome / Plex plugin that downloads a chosen track into the tab. No Spotify or YouTube ingest.

---

## Slice F — Payments: preview free, pay per file to download (plan only)

Users may preview for free. **Each file’s full download is a separate paid gate.** One payment unlocks that job/file only — not a global `isPremium` flag, not a lifetime license, not a subscription. Full rules, identity hash, batch line items, and no-double-charge cases: [`docs/PAYMENTS.md`](PAYMENTS.md). **Do not implement Stripe in the Slice A PR.**

### Constraints

- There is no app server today. Entitlements cannot be trusted if they are checked only in the client.
- Backend: Supabase (Auth + tables + Edge Functions). Processor: Stripe (or equivalent). Webhooks verify signatures server-side.
- Preview stays fully local: decode, upmix, A/B player, meters. Never upload audio to collect payment.
- Until **that file** is entitled: Process may run, but output is preview-capped (existing `previewSeconds` 15 / 30 / 60). Download, Download all (paid items only), history full-file download, save-to-folder, and Save to My Cloud are locked. `ComparePlayer` can play the preview. Copy is honest — no fake “download” that silently truncates.
- After **that file’s** payment: unlock full-length encode and download of the `ArrayBuffer` already on-device (or re-encode the full file locally). Audio still does not go to Stripe.
- Bind entitlement to `SHA-256(source bytes + codec|layout|rate|preset)` plus a persisted `queue_use_id` so a restored queue stays unlocked and a cleared + re-queued file charges again. Job id alone is too fragile.
- Batch of N files = N entitlements. One Checkout with N line items is OK; paying for 1 must not unlock the other N−1.
- Same job: failed checkout must not double-charge; retry of a failed encode after payment must not charge again.
- Client fails closed: if entitlement cannot be verified, downloads stay locked.
- Offline: cache a signed per-file entitlement with expiry; re-validate when online. A cached grant must not unlock a newly queued file.
- Accessibility and taxes: Stripe Tax; no crypto-only gate.
- This is end-user checkout, not a Cloud Agent paying for APIs. Do not implement Stripe/x402 agent-pay plugins.

### Recommended commerce (default)

**Default: per-file Checkout** — each use of a file for a full download is its own paid entitlement. See [`docs/PAYMENTS.md`](PAYMENTS.md).

Later maybes (not v1, not the default):

- Lifetime “Studio unlock” (account + device license).
- Subscription (monthly / annual).
- Pay-what-you-want or credits after the per-file model exists.

Restore purchase via magic-link / email (Supabase Auth): sign-in returns the user’s **per-file** entitlement rows, not an account-wide premium flag. Stripe Customer Portal for receipts and refunds. Gift codes and studio seats later.

### Suggested backend sketch (not built yet)

- `entitlements` table: `user_id`, `queue_use_id`, `file_identity`, `status` (`pending` \| `paid` \| `failed`), Stripe session ids — **not** `kind: studio`. Schema in [`docs/PAYMENTS.md`](PAYMENTS.md).
- Edge Function `create-checkout-session` (authenticated; one or more line items).
- Edge Function `stripe-webhook` (raw body + signature verification; never trust the browser).
- Client reads per-file entitlement through RLS; download buttons call a `can-export` function that fails closed.

---

## Slice G — Easy Supabase “My Cloud” after that file’s purchase (plan only)

After **that file’s** purchase (per-file entitlement in [`docs/PAYMENTS.md`](PAYMENTS.md)), users may optionally upload that paid full render to **their** cloud, not a shared app bucket by default. Unpaid neighbours in a batch must not upload. **Do not implement in the Slice A PR.**

### Onboarding

In-app **Connect your Supabase** wizard:

- Project URL + anon key (already `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
- One-click SQL pack in `supabase/migrations/` that creates Auth-ready tables: per-file `entitlements` (see [`docs/PAYMENTS.md`](PAYMENTS.md)), `user_library` metadata, Storage bucket `renders` with RLS so `user_id` can only read/write their own objects.

Two modes:

| Mode | Who stores the audio | Notes |
| --- | --- | --- |
| **Hosted** | The app’s Supabase project | User signs in. **Per-file** paid renders can sync to their library. This **is** uploading audio they chose to store — opt-in, after that file’s purchase, never for preview files. |
| **BYO Supabase** | The user’s project | Paste their credentials. This is the easy integration platform. Ship a copy-paste migration and a checklist: enable Storage, Auth email, RLS policies. |

### UI

On a completed paid job the actions are **Download locally** | **Save to my cloud** | **Both**. Show sync state, quota, and delete-from-cloud.

Keep existing history **metadata** sync separate from audio blob sync. A cloud failure must not block local download.

---

## Other ideas

- **Watermark-free previews** that are simply truncated (preferred) vs an audible watermark.
- Family / device license transfer.
- License file sidecar downloaded with the audio.
- Bandcamp-like name-your-price for indie musicians.
- Credits that apply to long 192 kHz 7.1 encodes (CPU time is real).
- Team workspace: shared recipes, not shared audio, unless every member is entitled.
- Preset marketplace (JSON only).
- Optional EQ / house-curve import.
- Desktop Tauri shell later if WASM memory remains the wall.
- Accessibility: keyboard DropZone, screen-reader entitlement state.
- Privacy page: what never leaves the device vs what leaves after opt-in.
- Abuse: preview looping to reconstruct a full track — accept residual risk; do not DRM the WAV.

---

## What “done” looks like per slice

| Slice | Ships when |
| --- | --- |
| A | Adding a large library track does not crash the tab; refresh restores the queue; first Process is not a cold core fetch; picker `change` is tested. |
| B | Spatial snapshots round-trip as JSON; mix-desk knobs drive matrix + cinematic graphs; named snapshots apply as patches; meters mute/solo; ComparePlayer can A/B two snapshot renders. |
| C | Dialogue/Night, Music/Concert, bass-managed Direct, decorrelated ambient, downmix-safe, passthrough remix, and Custom ship without trademarked names. |
| D | Presets + share URLs + folder export work offline with no env vars. |
| E | Remembered folder works (picker, persisted handle, permission restore, filter into the queue). A media-server plugin stays optional and later. |
| F | Preview is free and local; each file’s full download is locked until a server-verified **per-file** entitlement; batch = N entitlements; fail closed. See [`docs/PAYMENTS.md`](PAYMENTS.md). |
| G | A file may opt in to hosted or BYO cloud only after **that file’s** purchase; preview files never upload; local download still works when sync fails. |
