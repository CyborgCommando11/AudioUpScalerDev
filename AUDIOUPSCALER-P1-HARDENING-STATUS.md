# AudioUpScaler P1 hardening — review status

Base: `CyborgCommando11/AudioUpScalerDev:Dev` at `70069e93debb34a368758519b9b5ca0341b99df8`.

## Changes
- FFmpeg setup requires both `ffmpeg-core.js` and `ffmpeg-core.wasm`; missing, empty, or invalid assets fail the setup with a nonzero exit.
- Runtime FFmpeg loading uses only the same-origin local core. CDN fallback has been removed.
- Added eight Node tests for local asset setup, fail-closed behavior, stale asset replacement, runtime fallback removal, and documentation claims.
- Corrected README output-codec claims: Opus is not offered as an output codec.
- Clarified that audio processing remains in-browser and Supabase is optional metadata-history synchronization.

## Verification
- Patch application and syntax check passed locally.
- Node contract suite: 8 passed, 0 failed.
- Full dependency-backed Vitest, TypeScript, ESLint, and Vite build remain pending because npm dependency installation timed out in the current environment.
- Browser/offline, COOP/COEP, and mobile qualification remain pending.

## Distribution boundary
- No source redistribution or portfolio download is authorized by this maintenance change. The repository currently has no LICENSE file; resolve licensing before offering source downloads or describing the project as open source.
- `AudioUpScalerDev` is public, so every branch is public. This change is limited to the approved `Dev` branch.
- App version remains `0.1.0`; this is a maintenance patch, not a release.
