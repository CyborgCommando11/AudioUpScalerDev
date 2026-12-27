# AudioUpScaler P3 — CI and runtime qualification status

Target: CyborgCommando11/AudioUpScalerDev:Dev
Validated commit: 038dd63c602cd798bce59ddc0387e686aa8f3632
Date: 2026-12-27

## CI result

GitHub Actions run 52153993740 completed successfully on the P2 commit.

- npm ci: passed; installed 419 packages and populated local FFmpeg core assets (ffmpeg-core.js and ffmpeg-core.wasm, 30.6 MB).
- TypeScript typecheck: passed.
- ESLint: passed.
- Vitest: 15 test files, 167 tests passed, including six real-FFmpeg channel-isolation tests.
- Node contract tests: 8 passed.
- Vite production build: passed; generated production bundle and worker chunk.

This qualifies the CI build/test pipeline, not real-browser playback, offline reload, mobile-device performance, or surround-speaker perception.

## Security finding requiring follow-up

npm ci reported 30 dependency vulnerabilities: 2 low, 9 moderate, 14 high, and 5 critical. Exact affected packages, dependency paths, advisories, and available non-breaking fixes have not yet been captured. Do not run npm audit fix --force blindly. Next, preserve the full npm audit --json output as a CI artifact, triage direct versus transitive dependencies, then update the lockfile in small groups with the complete CI suite rerun after each group.

## Runtime architecture corrections

- The project uses @ffmpeg/core 0.12.6, the single-threaded core. Cross-origin isolation headers are required for the multithreaded @ffmpeg/core-mt, not this single-threaded core. Do not add COOP/COEP headers merely to make this build work.
- AGENTS.md contained stale SharedArrayBuffer and unpkg runtime-fallback claims. They are corrected in this P3 patch to match P1’s same-origin, fail-closed loader.
- No service worker, web app manifest, or app-shell cache is present. Offline reload/install behavior is unqualified; do not describe the app as an offline-capable PWA.
- The production build includes a dedicated FFmpeg worker chunk. Runtime qualification must verify the worker, local core JS, and WASM load successfully from the actual deployment origin.

## Manual qualification still required

1. Desktop Chromium: initial core load, sample import, encode, channel-count probe, output download, reload, and console/network errors.
2. Desktop Firefox and Safari: core load, encode, download, cancellation, and memory behavior.
3. Android Chrome on a real device: picker, background/foreground, screen lock, memory pressure, long encode, download destination, and orientation changes.
4. Offline: after a successful first load, disconnect the network and test current-page processing; separately test reload. Reload is expected to fail until app-shell caching is intentionally implemented.
5. Deployment headers/MIME: verify .wasm is served as application/wasm, worker JS with a JavaScript MIME type, and same-origin asset paths resolve under the configured base path.
6. Audio correctness: probe actual downloaded output channel count/layout and inspect playback on capable multichannel hardware. Browser preview downmix is not proof of a true 5.1/7.1 listening experience.

## Release boundary

No runtime source changes, version bump, deployment, or release is included in this P3 documentation/qualification package. Source redistribution remains blocked until licensing for the complete project and included assets is resolved.
