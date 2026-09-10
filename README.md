# AudioUpScaler

Upmix stereo tracks to 5.1 or 7.1 surround and re-encode them to high resolution lossless audio — entirely in the browser. FFmpeg is compiled to WebAssembly and runs in a worker, so audio files never leave the device.

## Features

- **Surround upmixing** from any stereo or mono source to 5.1 or 7.1, with engines that trade simplicity for spatial realism — Direct, Matrix, Cinematic, Dialogue / Night, Music / Concert, Decorrelated ambient, Bass-managed Direct, Downmix-safe, Passthrough remix, and Custom.
- **Spatial fine-tuning mix desk** — front width, centre extract, independent rear/side level and delay, separate surround HPF/LPF, optional front HPF, polarity invert, surround `aecho`, LFE slope, and named snapshots (Film, Music, Night, Dialogue, Club).
- **High resolution re-encoding** up to 192 kHz / 32-bit across FLAC, ALAC, WAV, AAC, Opus and MP3.
- **Batch queue** with drag and drop, per-file progress, cancellation, and a download-all action.
- **A/B preview player** that switches between the original and the render without losing the playhead, drawn over a waveform generated from the decoded audio.
- **Per-channel meter** showing the peak level of every rendered channel, which is the clearest evidence that a surround field was synthesised rather than copied — the centre sits below the fronts and the low-passed LFE sits well below both.
- **Preview renders** limited to the first 15, 30 or 60 seconds, so spatial settings can be auditioned on a long track without encoding all of it.
- **Renders kept on disk** in IndexedDB, so entries in the history panel stay downloadable after a reload, with the oldest evicted once the store passes 512 MB.
- **Runtime capability probing** — the app asks the loaded FFmpeg build which encoders it actually has and disables the rest instead of failing mid-render.
- **Crash recovery** — a WebAssembly trap discards the core and reloads it for the next render instead of poisoning the rest of the batch.
- **Format validation with one-click fixes**: incompatible combinations (ALAC at 7.1, 192 kHz AAC, surround MP3) are caught before encoding starts and can be repaired from the warning itself.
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
| FLAC | yes | 7.1 | up to 192 kHz | 16 or 24-bit, compression level 8 |
| ALAC | yes | 5.1 | up to 192 kHz | The FFmpeg ALAC encoder has no standard 7.1 layout |
| WAV (PCM) | yes | 7.1 | up to 192 kHz | 16, 24 or 32-bit |
| AAC | no | 7.1 | up to 96 kHz | 128–768 kbps |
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

Without these the app stores history in `localStorage` and shows a "This browser" badge. Apply the SQL in `supabase/migrations/` to create the `processing_history` table and its policies.

Only render metadata is ever sent to Supabase. The audio itself stays on the device, in IndexedDB, and is never uploaded.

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
    engine.ts     Core loading, capability probing, encoding, cancellation
    analyze.ts    Web Audio decoding, waveform peaks and loudness measurement
    format.ts     Human-readable byte, duration and bitrate formatting
  components/     Drop zone, settings panel, job cards, compare player, history
  hooks/
    useJobQueue.ts  Sequential batch processing and job state
  lib/
    supabase.ts    Optional client
    history.ts     Local, Supabase and fallback history stores
    renderStore.ts IndexedDB storage for rendered audio, with eviction
    settings.ts    Persisted, validated render settings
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
- Waveforms and the preview player depend on the browser being able to decode the format. Playback of 7.1 FLAC is downmixed by the browser; the downloaded file keeps all channels.
- Multichannel sources are folded to stereo before being upmixed, except when the Passthrough remix engine is selected.
