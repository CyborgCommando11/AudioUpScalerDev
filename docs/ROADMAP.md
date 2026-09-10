# AudioUpScaler product roadmap

Living plan for the local-first upmixer. Preview processing stays on the device. Payment unlocks export. Cloud upload is opt-in after purchase, never required to audition a track.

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

## Slice B — Spatial desk (later)

A mixing desk for the existing engines, still patch-only settings.

- Front width and centre extract.
- Independent rear vs side level and delay.
- Surround HPF separate from LFE LPF; surround LPF; optional front HPF.
- Phase invert; surround reverb (`aecho`); LFE slope.
- Mute / solo on `ChannelMeter`.
- Named snapshots: Film, Music, Night, Dialogue, Club.
- Import / export spatial JSON.
- `ComparePlayer` A/B of two spatial snapshots.

---

## Slice C — New engines (later)

Do not brand as Dolby / DTS Neural.

| Engine | Intent |
| --- | --- |
| Dialogue / Night | Centre-forward, ducked surrounds, conservative LFE. |
| Music / Concert | Wider sides, longer rear delay, musical LFE. |
| Decorrelated ambient | Extra decorrelation so surrounds do not collapse to mono in a room. |
| Bass-managed Direct | Direct today writes `LFE=0`; this variant applies the crossover. |
| ITU / downmix-safe | Coefficients that survive a later fold-back to stereo. |
| Passthrough remix | Skip the stereo fold when the source is already surround. |
| Custom | User-owned matrix / graph. |

Maybe 4.0 and 5.0 layouts.

---

## Slice D — Local integrations (later)

- Named user presets (beyond spatial snapshots).
- Shareable settings URLs.
- `showDirectoryPicker` save-to-folder.
- Channel stems export.
- Metadata / cover-art copy into the render.
- Binaural headphone preview.
- Multichannel Web Audio output.
- Per-job option overrides.

---

## Slice E — Library integrations (later)

1. File System Access: remember a music folder, re-open without a picker every time.
2. Optional Jellyfin / Navidrome / Plex plugin that downloads a chosen track into the tab.

No Spotify or YouTube ingest.

---

## Slice F — Payments: preview free, pay to download (plan only)

Users may use the app to preview. Downloading the full render to local disk requires payment. **Do not implement in the Slice A PR.**

### Constraints

- There is no app server today. Entitlements cannot be trusted if they are checked only in the client.
- Backend: Supabase (Auth + tables + Edge Functions). Processor: Stripe (or equivalent). Webhooks verify signatures server-side.
- Preview stays fully local: decode, upmix, A/B player, meters. Never upload audio to collect payment.
- Until entitled: Process may run, but output is preview-capped (existing `previewSeconds` 15 / 30 / 60). Download, Download all, history download, and save-to-folder are locked. `ComparePlayer` can play the preview. Copy is honest — no fake “download” that silently truncates.
- After payment: unlock full-length encode and download of the `ArrayBuffer` already on-device (or re-encode the full file locally). Audio still does not go to Stripe.
- Client fails closed: if entitlement cannot be verified, downloads stay locked.
- Offline: cache a signed entitlement with expiry; re-validate when online.
- Accessibility and taxes: Stripe Tax; no crypto-only gate.
- This is end-user checkout, not a Cloud Agent paying for APIs. Do not implement Stripe/x402 agent-pay plugins.

### Recommended commerce (default)

**Default: one-time “Studio unlock”** — a lifetime license tied to account + device — **plus optional per-track credits** for people who do not want a license.

Alternatives to keep on the table:

- Subscription (monthly / annual) for people who want receipts and easy refunds.
- Pay-per-download only.
- Pay-what-you-want after the first unlock (Bandcamp-like, see extras).

Restore purchase via magic-link / email (Supabase Auth). Stripe Customer Portal for receipts and refunds. Gift codes and studio seats later.

### Suggested backend sketch (not built yet)

- `entitlements` table: `user_id`, `kind` (`studio` | `credits`), `credits_remaining`, `expires_at`, `stripe_customer_id`.
- Edge Function `create-checkout-session` (authenticated).
- Edge Function `stripe-webhook` (raw body + signature verification; never trust the browser).
- Client reads entitlement through RLS; download buttons call a `can-export` function that fails closed.

---

## Slice G — Easy Supabase “My Cloud” after purchase (plan only)

After purchase, users may optionally upload the paid full render to **their** cloud, not a shared app bucket by default. **Do not implement in the Slice A PR.**

### Onboarding

In-app **Connect your Supabase** wizard:

- Project URL + anon key (already `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
- One-click SQL pack in `supabase/migrations/` that creates Auth-ready tables: `entitlements`, `user_library` metadata, Storage bucket `renders` with RLS so `user_id` can only read/write their own objects.

Two modes:

| Mode | Who stores the audio | Notes |
| --- | --- | --- |
| **Hosted** | The app’s Supabase project | User signs in. Paid renders can sync to their library. This **is** uploading audio they chose to store — opt-in, after purchase, never for preview files. |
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
| B | Spatial snapshots round-trip as JSON; A/B compares two snapshots; meters mute/solo. |
| C | At least Dialogue/Night, Music/Concert, and bass-managed Direct, without trademarked names. |
| D | Presets + share URLs + folder export work offline with no env vars. |
| E | Remembered folder works; a media-server plugin is optional and downloads into the tab. |
| F | Preview is free and local; download is locked until a server-verified entitlement; fail closed. |
| G | Paid users can opt in to hosted or BYO cloud; preview files never upload; local download still works when sync fails. |
