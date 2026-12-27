# Working on AudioUpScaler

A browser-only audio upmixer: React + TypeScript + Vite, with FFmpeg compiled to WebAssembly doing the decoding and encoding in a worker. See `README.md` for what the app does and how the upmix graphs are built.

## Commands

| Command | Notes |
| --- | --- |
| `npm install` | Also copies `@ffmpeg/core` into `public/ffmpeg` via `scripts/setup-ffmpeg-core.mjs` |
| `npm run dev` | Vite dev server on port 5173 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, must be warning-free |
| `npm run test` | Vitest |
| `npm run build` | Production build |
| `npm run verify` | All four in sequence — run this before opening a PR |

## Code layout

- `src/audio/` is pure logic with no React imports: the codec/layout capability tables, filter graph and argument construction, log parsing, Web Audio analysis and formatting. Most tests live here. Prefer adding logic here over inside components.
- `src/components/` and `src/hooks/` hold the UI and the batch queue.
- `src/lib/` holds persistence: the optional Supabase client, the history stores, the IndexedDB render store and the persisted settings.

Keep Supabase optional. The app must boot and process audio with no environment variables set; history falls back to `localStorage`.

## Testing

Unit tests sit next to the code as `*.test.ts(x)` and run in jsdom. `src/test/setup.ts` shims the browser APIs jsdom lacks (canvas, object URLs, media playback).

`src/audio/command.integration.test.ts` runs the argument lists the app generates through a real `ffmpeg` binary and probes the output with `ffprobe`. It skips itself when FFmpeg is not on `PATH`; install FFmpeg locally so it runs, because it is the only thing that catches a broken filter graph without a browser.

### Verify in a real browser

Unit tests pass long before the app works. Several defects — the core failing to load, an encoder name that no FFmpeg build reports, a codec that traps inside the wasm core — were only visible in a browser. When changing anything in `src/audio/engine.ts`, the filter graphs, or the codec tables, drive the running dev server with headless Chrome (available at `/opt/google/chrome/chrome`), then pull the rendered blob back out of the page and probe it:

```js
const base64 = await page.evaluate(async () => {
  const audio = [...document.querySelectorAll('audio')].pop();
  const buffer = new Uint8Array(await (await fetch(audio.src)).arrayBuffer());
  return btoa(String.fromCharCode(...buffer));
});
```

Then assert on `ffprobe` output for codec, channel count, channel layout, sample rate and bit depth. Checking that the UI says "Complete" is not enough; check the bytes.

Watch the browser console during these runs. Engine failures are caught and shown in the UI, so a silent regression looks like a generic error message rather than a stack trace.

## Gotchas

- **Vite rewrites dynamic imports inside the ffmpeg worker.** Its dev client appends `?import` to any specifier starting with `/` or `.`, which breaks loading a core served from `public/`. The core is passed as a blob URL for this reason; do not "simplify" it back to a path.
- **A WebAssembly trap kills the core.** After one, the instance must be discarded and reloaded, which `AudioEngine` does. Exit codes are recoverable and must not trigger a reload.
- **Encoder availability is probed at runtime**, before the engine reports ready, so it cannot race a render. Codec entries in `src/audio/codecs.ts` must use the encoder name FFmpeg actually reports (`pcm_s24le`, not `pcm`).
- **Not every registered encoder works.** `libopus` is present in the wasm core but traps on every encode, so it is deliberately not offered.
- **Settings changes are emitted as patches**, never whole option objects, so two edits in the same tick cannot clobber each other.
- **Rendered audio is stored as an `ArrayBuffer`, not a `Blob`.** IndexedDB Blob support has been patchy across browsers, and `fake-indexeddb` cannot clone a Blob at all, so buffers keep both the browser and the tests honest.
- **`AudioAnalysis.sampleRate` is the decode rate, not the file's rate.** The Web Audio API resamples to the output device on decode, so the real rate comes from FFmpeg's report of the input stream. Do not display the decoded value.

## Cursor Cloud specific instructions

### Product overview
Audio Upscaler Pro — a client-side React + TypeScript + Vite SPA that converts audio to lossless 7.1 surround sound using FFmpeg compiled to WebAssembly. Processing history is persisted to Supabase (optional).

### Running the dev server
```
npm run dev
```
Vite serves on `http://localhost:5173` by default.

### Available npm scripts
| Command | Description |
|---|---|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Production build to `dist/` |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run preview` | Preview production build |

### Environment variables

Core audio processing does not require Supabase environment variables. The Supabase client is optional and is used only for optional processing-history metadata sync. Local history remains available when Supabase is not configured or reachable.

### Known caveats

- **FFmpeg core and origin policy:** this project pins @ffmpeg/core 0.12.6, the single-threaded core. It does not require SharedArrayBuffer or cross-origin isolation. COOP/COEP headers are required only if deliberately adopting @ffmpeg/core-mt.
- **FFmpeg WASM core files:** local core assets are copied from the installed npm package into public/ffmpeg during install/build. There is no runtime CDN or unpkg fallback.
- **Origin headers:** do not add COOP same-origin and COEP require-corp headers without an explicit multi-threaded-core migration and compatibility validation.
- **Offline behavior:** no service worker, web app manifest, or app-shell cache is present. Do not claim offline-reload capability.
- **Supabase history sync:** Supabase is optional and serves only processing-history metadata sync. The core audio workflow is client-side and must remain functional without Supabase configuration.
