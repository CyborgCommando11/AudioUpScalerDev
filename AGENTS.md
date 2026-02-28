# AGENTS.md

## Cursor Cloud specific instructions

### Overview

Audio Upscaler Pro — a React + TypeScript SPA (Vite) that uses FFmpeg WebAssembly to upscale/upmix audio files to 7.1 surround sound in the browser. Processing history is persisted to Supabase.

### Development commands

See `package.json` scripts:
- `npm run dev` — Vite dev server (default port 5173)
- `npm run build` — production build
- `npm run lint` — ESLint
- `npm run typecheck` — TypeScript type checking (`tsc --noEmit`)
- `npm run preview` — preview production build

### Environment variables

A `.env` file is required with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Without these, the Supabase client in `src/lib/supabase.ts` will throw at module load time. For local dev without a real Supabase project, placeholder values work (the app loads; Supabase API calls will silently fail in try/catch).

### Non-obvious caveats

- FFmpeg WASM core is fetched at runtime from `https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/` — internet access is needed for audio processing to actually work.
- The app has no automated test suite (no test runner configured).
- There are no backend services to start — all audio processing runs client-side via WebAssembly.
- The `.env` file is gitignored; create it manually if missing.
