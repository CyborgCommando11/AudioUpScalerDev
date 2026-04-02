# AGENTS.md

## Cursor Cloud specific instructions

### Overview

AudioUpScaler Pro is a React SPA (Vite + TypeScript + Tailwind CSS) that converts audio files to 7.1 surround sound using FFmpeg compiled to WebAssembly. Processing history is persisted to Supabase. There is no backend service — everything runs in the browser.

### Services

| Service | Command | Notes |
|---|---|---|
| Vite Dev Server | `npm run dev` | Serves the React SPA at `localhost:5173` |

### Key Commands

See `package.json` `scripts` section:
- **Lint**: `npm run lint`
- **Typecheck**: `npm run typecheck`
- **Build**: `npm run build`
- **Dev server**: `npm run dev`

### Environment Variables

The app requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in a `.env` file at the project root. Without these, the Supabase client in `src/lib/supabase.ts` throws on import. Placeholder values (e.g. `https://placeholder.supabase.co`) allow the dev server to start and the UI to render; Supabase API calls will silently fail at runtime.

### Caveats

- FFmpeg WASM binaries are fetched at runtime from `unpkg.com`. If the network blocks CDN access, audio processing will fail with a loading error — this is expected in restricted environments and does not indicate a code bug.
- There are no automated tests in this repo. Validation relies on lint, typecheck, and build.
- The `.env` file is gitignored; it must be created locally for each environment.
