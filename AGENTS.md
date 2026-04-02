# AGENTS.md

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
The app requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in a `.env` file (gitignored). Without them the Supabase client import throws at startup. For local dev without a real Supabase project, set placeholder values so the app loads — core audio processing is client-side and works without Supabase.

### Known caveats
- **FFmpeg WASM processing** requires `SharedArrayBuffer`, which needs cross-origin isolation headers (`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`). The Vite dev server does not set these by default, so in-browser audio processing may hang silently. For full FFmpeg testing, add the COOP/COEP headers to `vite.config.ts` or use a browser with `SharedArrayBuffer` enabled without isolation.
- **FFmpeg WASM core files** are fetched at runtime from `unpkg.com`. Internet access is required for audio processing.
- **Supabase** is only used for the processing history feature. The app's UI and file upload work fine with placeholder credentials; only history read/write calls will fail.
