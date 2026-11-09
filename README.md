# AudioUpScaler

Upmix stereo tracks to 4.0, 5.0, 5.1 or 7.1 surround and re-encode them to high resolution lossless audio — entirely in the browser. FFmpeg is compiled to WebAssembly and runs in a worker, so audio files never leave the device.

## Features

- **Surround upmixing** from any stereo or mono source to 4.0, 5.0, 5.1 or 7.1, with engines that trade simplicity for spatial realism — Direct, Matrix, Cinematic, Dialogue / Night, Music / Concert, Decorrelated ambient, Bass-managed Direct, Downmix-safe, Passthrough remix, and Custom.
- **House curve** — optional 3-band parametric EQ (and a simple REW-style import) applied before the upmix when the wasm core has `equalizer`.
- **Privacy** — an in-app panel that states what never leaves the device versus what leaves on an opt-in My Cloud save.
- **Spatial fine-tuning mix desk** — front width, centre extract, independent rear/side level and delay, separate surround HPF/LPF, optional front HPF, polarity invert, surround `aecho`, LFE slope, and named snapshots (Film, Music, Night, Dialogue, Club).
- **High resolution re-encoding** up to 192 kHz / 32-bit across FLAC, ALAC, WAV, AAC, Opus and MP3.
- **Batch queue** with drag and drop, per-file progress, cancellation, and a download-all action.
- **A/B preview player** that switches between the original and the render without losing the playhead, drawn over a waveform generated from the decoded audio.
- **Per-channel meter** showing the peak level of every rendered channel, which is the clearest evidence that a surround field was synthesised rather than copied — the centre sits below the fronts and the low-passed LFE sits well below both.
- **No payment gate by default** — Full-length renders, Download, Download all, history downloads, save-to-folder, stems and Save to my cloud all work in a fresh clone with no environment variables and no account. The per-file Stripe gate is implemented but switched off; `VITE_PAYMENTS_ENABLED=true` turns it back on (free 15 / 30 / 60 second previews, each track's full download its own entitlement, never a lifetime license). See [`docs/PAYMENTS.md`](docs/PAYMENTS.md).
- **My Cloud (optional)** — Upload a render you chose to store to the app's Supabase project, a project you paste in the Connect wizard (URL or bare project ref, no rebuild), or the "This browser" IndexedDB stand-in. The wizard copies its SQL pack in one click, deep-links your project's SQL editor, and has a **Test connection** button that reports exactly which of auth, bucket, table, upload and delete failed. See [`docs/MY_CLOUD.md`](docs/MY_CLOUD.md).
- **Renders kept on disk** in IndexedDB, so entries in the history panel stay downloadable after a reload, with the oldest evicted once the store passes 512 MB.
- **Runtime capability probing** — the app asks the loaded FFmpeg build which encoders it actually has and disables the rest instead of failing mid-render.
- **Crash recovery** — a WebAssembly trap discards the core and reloads it for the next render instead of poisoning the rest of the batch.
- **Named recipes** — save engine + spatial desk + codec in this browser and apply them as a single patch. Copy a share URL that holds settings only, never audio.
- **Save to folder** for album batches (`showDirectoryPicker`), with a download fallback when the picker is missing.
- **Remembered music folder** — pick a library directory; this browser stores the handle and can re-open it later with `queryPermission` / `requestPermission` instead of the full picker. Browse and filter audio (including one album subfolder) into the queue. The file input stays as the fallback when File System Access is missing.
- **Channel stems** — export mono WAVs from a completed 4.0 / 5.0 / 5.1 / 7.1 render for a DAW.
- **Metadata copy** — title, album and (when present) cover art are mapped into FLAC / ALAC / M4A.
- **Headphone and speaker preview** — HRTF fold for headphones, or discrete 5.1 / 7.1 when the OS device reports enough channels.
- **Per-track overrides** — one file in a batch can use a different engine or recipe than the desk.
- **Loudness normalisation** to an EBU R128 target between -24 and -8 LUFS.
- **Render history** in Supabase when it is configured, in `localStorage` when it is not, with an automatic fallback if the cloud call fails.
- **Offline-capable core**: the 32 MB ffmpeg.wasm core is served from the app's own origin, with unpkg as a fallback.

## How the upmix works

Every render except **Passthrough remix** starts by folding the source to stereo (`aformat=channel_layouts=stereo`), so mono and multichannel inputs both have a predictable starting point. From there the selected engine builds the surround field.

| Preset | Signal flow | Best for |
| --- | --- | --- |
| **Direct copy** | Front pair is duplicated into every surround channel; centre carries the mid signal; LFE stays silent. | Maximum level and width, at the cost of fully correlated channels. |
| **Matrix decode** | A single `pan` matrix using the shared mix desk: centre from mid, surrounds from the `L−R` difference, with width, extract, independent rear/side levels and polarity. | A fast, single-pass upmix that already separates ambience from the front image. |
| **Cinematic** | The same mix desk split into branches: independent LFE low-pass (with slope) and surround high-pass, optional surround low-pass / front high-pass / `aecho`, then independent rear and side delays. | The most convincing general result — decorrelated rears with a real bass management split. |
| **Dialogue / Night** | Cinematic graph with a hotter centre, ducked surrounds, a stronger LFE low-pass (capped at 80 Hz, 24 dB/oct) and light `acompressor` on FC. | Speech, late listening, centre-forward mixes. |
| **Music / Concert** | Cinematic graph with a weaker centre, wider fronts, hall `aecho` on the surrounds and a quiet LFE. | Music that should stay wide rather than anchored to the centre speaker. |
| **Decorrelated ambient** | Cinematic graph plus a 10 ms Haas delay on FR and mild `aphaser` / `aecho` on the surrounds. | Rooms where correlated surrounds collapse to mono. |
| **Bass-managed Direct** | Direct-style front-pair copies into the surrounds, but LFE is the mid signal through the crossover instead of silence. | Loud, wide copy with a real sub channel. |
| **Downmix-safe** | In-phase pan coefficients (no delay, no polarity invert) that fold back to stereo without combing. | Mixes that may later be listened to in stereo. |
| **Passthrough remix** | Skips the stereo fold and remaps the source layout to the target with `aformat=channel_layouts=…`. | Sources that are already 5.1 or 7.1. |
| **Custom** | The cinematic graph with every spatial control unlocked. | A user-owned mix on the full desk. |

The cinematic, Dialogue / Night, Music / Concert, Decorrelated ambient, Bass-managed Direct and Custom engines build a `filter_complex` graph that ends in a `join` filter (cinematic 7.1 defaults shown):

```
[0:a]aformat=channel_layouts=stereo[src];
[src]asplit=4[fr][ce][lf][su];
[fr]pan=stereo|c0=c0|c1=c1[front];
[ce]pan=mono|c0=0.35*c0+0.35*c1[center];
[lf]pan=mono|c0=0.4*c0+0.4*c1,lowpass=f=110:poles=2[lfe];
[su]pan=stereo|c0=c0-c1|c1=c1-c0,highpass=f=110[surround];
[surround]asplit=2[surb][surs];
[surb]volume=0.6,adelay=18|18:all=1[back];
[surs]volume=0.6,adelay=9|9:all=1[side];
[front][center][lfe][back][side]join=inputs=5:channel_layout=7.1:
  map=0.0-FL|0.1-FR|1.0-FC|2.0-LFE|3.0-BL|3.1-BR|4.0-SL|4.1-SR[aout]
```

**Spatial fine-tuning** is a shared mix desk: front width, centre extract, independent rear vs side level and delay (7.1 defaults 18 ms / 9 ms), surround HPF separate from LFE LPF, surround LPF, optional front HPF, polarity invert, surround `aecho` (mix / delay / decay), and LFE slope. Named snapshots (Film, Music, Night, Dialogue, Club) apply as patches. Each engine enables only the knobs its graph actually reads — matrix honours width, extract, levels and polarity; delay, crossovers and echo need a branched engine; Passthrough remix ignores the desk. If a build of FFmpeg lacks the `asplit`/`join` filters, the engine automatically retries the render with the single-pass matrix graph.

## Format support

| Codec | Lossless | Widest layout | Sample rates | Notes |
| --- | --- | --- | --- | --- |
| FLAC | yes | 7.1 | up to 192 kHz | 16 or 24-bit, compression level 8; 4.0 and 5.0 (no LFE) |
| ALAC | yes | 5.1 | up to 192 kHz | Also 4.0 / 5.0. The FFmpeg ALAC encoder has no standard 7.1 layout |
| WAV (PCM) | yes | 7.1 | up to 192 kHz | 16, 24 or 32-bit; 4.0 and 5.0 |
| AAC | no | 7.1 | up to 96 kHz | 128–768 kbps; 4.0 and 5.0 |
| MP3 | no | stereo | up to 48 kHz | 128–320 kbps |

Opus is deliberately absent: `libopus` is registered in the ffmpeg.wasm 0.12.6 core but traps with `memory access out of bounds` on any encode, including plain stereo, so offering it would only ever produce a failed render.

Unsupported combinations are surfaced in the settings panel before the render starts, each with a button that applies the fix.

## Quick start

```bash
npm install     # also copies the ffmpeg.wasm core into public/ffmpeg
npm run dev     # http://localhost:5173
```

`npm install` runs `scripts/setup-ffmpeg-core.mjs`, which copies `@ffmpeg/core` out of `node_modules` and into `public/ffmpeg/` so the core is served from the same origin. The directory is gitignored; if it is missing the app falls back to unpkg at runtime.

## Configuration

Supabase is optional. Copy `.env.example` to `.env` and fill it in to sync render history across browsers:

```bash
cp .env.example .env
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | no | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | no | Supabase anon key |
| `VITE_PAYMENTS_ENABLED` | no | Master switch for the per-file payment gate. **Defaults off**: every export is free. |
| `VITE_STRIPE_PRICE_ID` | no | Stripe Price id for one file download. Only read when payments are enabled. |
| `VITE_STRIPE_PUBLISHABLE_KEY` | no | Stripe publishable key (receipts / future Elements) |
| `VITE_PAYMENTS_DEV_UNLOCK` | no | Test-only per-file unlock UI. Defaults off, and unnecessary while payments are off. |

Without Supabase the app stores history in `localStorage` and shows a "This browser" badge. Users can also paste their own project URL + anon key at runtime (BYO) without rebuilding. Apply the SQL in `supabase/migrations/` to create `processing_history`, per-file `entitlements`, `user_library`, and the private `renders` Storage bucket (RLS: a user only reads/writes their own objects). See [`docs/MY_CLOUD.md`](docs/MY_CLOUD.md).

With `VITE_PAYMENTS_ENABLED` unset or false — the default — nothing in the app is gated: full-length encodes and every export path are free, no entitlement request is made, and no Stripe code is reached. With it true and Stripe unset, preview still works and full downloads stay locked. That is not a back door. Audio is never uploaded to Stripe.

Edge Functions live in `supabase/functions/`: `create-checkout-session`, `stripe-webhook`, and `can-export`. See [`docs/PAYMENTS.md`](docs/PAYMENTS.md).

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run test` | Vitest suite |
| `npm run test:coverage` | Vitest with V8 coverage |
| `npm run verify` | typecheck, lint, test and build in sequence |
| `npm run setup:ffmpeg` | Re-copy the ffmpeg.wasm core into `public/` |

## Project structure

```
src/
  audio/
    codecs.ts     Codec, layout and preset tables plus option validation
    command.ts    Filter graph and FFmpeg argument construction, log parsing
    engine.ts     Core loading, capability probing, encoding, stem export, cancellation
    analyze.ts    Web Audio decoding, waveform peaks and loudness measurement
    format.ts     Human-readable byte, duration and bitrate formatting
    playback.ts   HRTF / discrete / ITU-fold preview graph
    stems.ts      Channel-split argument lists for DAW stems
  components/     Drop zone, settings panel, job cards, compare player, history
  hooks/
    useJobQueue.ts  Sequential batch processing, job state, per-job overrides
  lib/
    supabase.ts    Optional client (hosted env or runtime BYO)
    cloud/         My Cloud credentials, RLS paths, upload gates, Storage backends
    history.ts     Local, Supabase and fallback history stores
    renderStore.ts IndexedDB storage for rendered audio, with eviction
    settings.ts    Persisted, validated render settings (patch helpers)
    presets.ts     Named user recipes in localStorage
    shareUrl.ts    Settings-only hash / query recipes
    folderSave.ts  showDirectoryPicker album export + download fallback
    payments/      Per-file identity, Checkout line items, fail-closed entitlements
```

`src/audio` holds pure logic with no React dependency, which is what the majority of the test suite exercises.

## Testing

```bash
npm run test
```

The suite covers option validation, filter graph construction, log parsing, waveform maths, the history stores and the settings panel. `src/audio/command.integration.test.ts` goes one step further: when an `ffmpeg` binary is on `PATH` it renders a generated sine sweep through the exact argument lists the app builds and probes the results, so a broken filter graph fails the suite without needing a browser. Those tests skip themselves when FFmpeg is unavailable.

## Browser support and limitations

- Requires a browser with WebAssembly and Web Audio — current Chrome, Edge, Firefox and Safari all qualify.
- The core is single-threaded, so encoding is roughly real-time on a laptop; a five minute track takes a few minutes to render.
- The whole file is held in memory, so very large files are limited by the tab's memory budget.
- Waveforms and the preview player depend on the browser being able to decode the format. Surround preview uses Web Audio: Auto plays discrete channels when the OS device reports 5.1/7.1, otherwise an HRTF headphone fold. The downloaded file always keeps every channel.
- Multichannel sources are folded to stereo before being upmixed, except when the Passthrough remix engine is selected.
