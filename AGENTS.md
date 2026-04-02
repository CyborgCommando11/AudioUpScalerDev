# AGENTS.md

## Cursor Cloud specific instructions

### Project overview
AudioUpScaler (Audio Upscaler Pro) — a client-side React SPA that upscales/upmixes audio files to lossless 7.1 surround sound using FFmpeg compiled to WebAssembly. Processing history is stored in Supabase. There is no custom backend server.

### Dependencies & package manager
- Uses **npm** with `package-lock.json`. Run `npm install` from the workspace root.
- Node.js v22+ is available via nvm.

### Environment variables
The app requires a `.env` file in the project root with:
```
VITE_SUPABASE_URL=<supabase-project-url>
VITE_SUPABASE_ANON_KEY=<supabase-anon-key>
```
The Supabase client (`src/lib/supabase.ts`) throws at import time if these are missing. For local dev without a real Supabase instance, placeholder values will allow `npm run dev` to start but Supabase calls will fail at runtime.

### Key commands
| Task | Command |
|------|---------|
| Dev server | `npm run dev` |
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` |
| Build | `npm run build` |
| Preview | `npm run preview` |

### Gotchas
- FFmpeg WASM core files are fetched from `https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/` at runtime in the browser. Egress access to `unpkg.com` is needed for audio processing to work.
- The Supabase migration at `supabase/migrations/20251026074234_create_processing_history_table.sql` must be applied to the target Supabase project for the processing history feature to work.
- There are no automated tests in the repository; validation is done via lint, typecheck, and manual testing.
