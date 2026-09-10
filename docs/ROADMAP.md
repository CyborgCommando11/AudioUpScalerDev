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

4.0 and 5.0 layouts shipped in Slice H.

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

## Slice F — Payments: preview free, pay per file to download (implemented but disabled by default)

Shipped on `agent/per-file-payments-26a1`, then switched off on `agent/paywall-off-cloud-setup-26a1`. **Status: implemented but disabled by default; enable with `VITE_PAYMENTS_ENABLED=true`.** With the flag off — the default for a fresh clone with no environment variables — full-length encodes and every export path are free, there is no lock UI, and no entitlement request is made. With it on, the behaviour below is exactly what runs: it is still **per file**, not a lifetime license and not a subscription.

Preview stays free and local. **Each file’s full download is a separate paid gate.** Not a global `isPremium` flag, not a lifetime license, not a subscription.

- Preview encode at 15 / 30 / 60 seconds (unpaid “Full” still writes a 30s preview).
- Entitlement identity: `SHA-256(source bytes + codec|layout|rate|preset)` plus a persisted `queue_use_id`.
- Restored queue keeps the same `queue_use_id` (paid jobs stay unlocked). Cleared then re-queued mints a new id.
- Batch of N = N line items / N entitlements. Download all and save-to-folder include paid items only.
- Locked until that file is paid: Download, Download all, history full-file download, save-to-folder, Save to My Cloud.
- Fail closed: missing identity, missing auth, offline without a signed cache, or a non-paid row keeps the control locked.
- Offline: cache a signed, expiring grant for that `queue_use_id` only; re-validate when online.
- Stripe Checkout + Supabase Auth / `entitlements` RLS / Edge Functions (`create-checkout-session`, `stripe-webhook`, `can-export`). A full live webhook is environment-dependent; the client lock/unlock path is complete. `VITE_PAYMENTS_DEV_UNLOCK` is an explicit test bypass and defaults OFF.
- Audio never goes to Stripe. No x402 agent-pay. No lifetime Studio unlock.
- The whole gate hangs off `isPaymentsEnabled()` in `src/lib/payments/config.ts`, threaded as an explicit argument through the pure gates and the hooks. Nothing was deleted: `src/lib/payments/*`, the `entitlements` migration and the three Edge Functions are intact, and the test suite covers both states.

Canonical rules and the on/off matrix: [`docs/PAYMENTS.md`](PAYMENTS.md).

---

## Slice G — Easy Supabase “My Cloud” (done)

Shipped on `agent/my-cloud-upload-26a1`, with the setup flow rebuilt on `agent/paywall-off-cloud-setup-26a1`. Users may optionally upload a render they chose to store to **their** cloud. Preview files never upload. A cloud failure does not block local download. While payments are enabled the upload is additionally gated on **that file’s** purchase (per-file entitlement in [`docs/PAYMENTS.md`](PAYMENTS.md)) and unpaid neighbours in a batch must not upload; with payments off the only gate is the user pressing the button.

### Onboarding

In-app **Connect your Supabase** wizard:

- A three-path chooser with plain-language tradeoffs: **This browser** (no setup, the default), **Bring your own Supabase**, and **Hosted** when the build has env vars.
- Project URL **or** bare project ref (`abc123` → `https://abc123.supabase.co`), whitespace and trailing slashes trimmed, with a live preview of the URL that will be used. Anon keys are shape-checked and a pasted service-role key is refused by name.
- **Test connection** reports which step failed — bad URL, bad key, Auth off, missing bucket, missing table, RLS, CORS — instead of a generic error.
- A live setup checklist: project reachable, Auth email on, `renders` bucket present, `user_library` present, can upload, can delete, each with a fix hint.
- One-click copy of the whole SQL pack with a "what this creates" summary, plus a deep link to that project's SQL editor once the ref is known. `supabase/migrations/` stays the source of truth.
- Mode and credentials are remembered locally; Disconnect or switching projects leaves the local library rows alone. Never paste the service role key.

| Mode | Who stores the audio | Notes |
| --- | --- | --- |
| **Hosted** | The app’s Supabase project | User signs in. **Per-file** paid renders can sync to their library. This **uploads audio they chose to store** — opt-in, after that file’s purchase, never for preview files. |
| **BYO Supabase** | The user’s project | Paste their credentials. App uses their project. |
| **This browser** | IndexedDB stand-in | So Save to my cloud is not a dead button when no project is configured. Clearly not hosted Storage. |

### UI

On a completed paid job the actions are **Download locally** | **Save to my cloud** | **Both**. Show sync state, quota, and delete-from-cloud.

History **metadata** sync stays separate from audio blob sync.

Deploy checklist: [`docs/MY_CLOUD.md`](MY_CLOUD.md). A live hosted upload needs a real Supabase project; unit tests use a Storage double that enforces the same `{user_id}/…` RLS shape.

---

## Slice H — Layouts, house curve, privacy (done)

Shipped on `agent/layouts-eq-privacy-26a1`. Still local-first; per-file payments unchanged.

- **4.0 and 5.0** — no LFE, no side surrounds. Codec tables, filter graphs, meters, stems, HRTF positions, and settings all carry them. Skip 5.1.2 / Atmos.
- **Parametric EQ / house curve** — 3-band low / mid / high in `src/audio/eq.ts` using FFmpeg `equalizer`. Optional REW-style text import (`firequalizer` when present, otherwise extra peaking bands). The engine probes `-filters` the same way it probes encoders; the desk disables EQ with a hint when `equalizer` is missing.
- **Privacy panel** — footer link to `#privacy`. Honest copy: what never leaves the device vs what leaves after a per-file purchase + My Cloud opt-in. No dark patterns, no required account to preview.
- **Accessibility** — DropZone names Enter / Space; Pay / Save to my cloud / lock controls are described as locked vs paid.

---

## Slice I — Payment gate off by default, easier My Cloud setup (done)

Shipped on `agent/paywall-off-cloud-setup-26a1`.

- **`VITE_PAYMENTS_ENABLED`, default false.** One switch derived in `src/lib/payments/config.ts` and threaded explicitly through the gates, `useEntitlements`, `useJobQueue`, `useCloudLibrary` and the components. Off means full-length encodes, Download, Download all, history download, save-to-folder, stems and Save to my cloud all work with no account and no env vars, no lock icons or payment copy anywhere, and no entitlement network call. Slice F's code, migrations and Edge Functions stay in the tree; the suite tests both states.
- **Stale state is ignored, not trusted** — history rows written while payments were on cannot lock a payments-off build.
- **My Cloud setup rebuilt** — see Slice G above: three-path chooser, URL-or-ref normalisation, Test connection with a live checklist, SQL pack copy and SQL-editor deep link, disconnect that keeps local rows.
- **BYO sign-in fixed** — the magic link now goes through the *active* connection's client, so a pasted project actually gets a session instead of signing into the hosted project.
- **Export bugs fixed** — folder export and stems re-encode a preview-capped paid render instead of writing preview bytes; the probed filter list reaches the encode so an EQ the core lacks can no longer be emitted; a `#privacy` hash no longer swallows a `?s=` settings token; the 4.0 mono back-centre carries the surround difference signal.

---

## Other ideas

- **Watermark-free previews** that are simply truncated (preferred) vs an audible watermark.
- Family / device license transfer.
- License file sidecar downloaded with the audio.
- Bandcamp-like name-your-price for indie musicians.
- Credits that apply to long 192 kHz 7.1 encodes (CPU time is real).
- Team workspace: shared recipes, not shared audio, unless every member is entitled.
- Preset marketplace (JSON only).
- Desktop Tauri shell later if WASM memory remains the wall.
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
| F | With `VITE_PAYMENTS_ENABLED=true`: preview is free and local; each file’s full download is locked until a server-verified **per-file** entitlement; batch = N entitlements; fail closed. Default off. See [`docs/PAYMENTS.md`](PAYMENTS.md). |
| G | A file may opt in to hosted, BYO or this-browser storage on a press; preview files never upload; local download still works when sync fails; with payments on, only after **that file’s** purchase. |
| H | 4.0 / 5.0 (no LFE, no sides) encode and meter; 3-band EQ plus optional REW import when the wasm core has `equalizer`; privacy panel from the footer; Pay / Save / lock announce paid vs locked. |
| I | A fresh clone with no env vars renders full length and exports everywhere with no payment or account; the gate returns intact under one env var; the My Cloud wizard can diagnose its own connection. |
