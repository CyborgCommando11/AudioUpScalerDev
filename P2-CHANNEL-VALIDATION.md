# AudioUpScaler P2 — channel-isolation validation

Target: `CyborgCommando11/AudioUpScalerDev:Dev`
Expected base: `dd21347ff795c2afd98033bdece027579ddd179c`

## Added automated coverage

`src/audio/command.channel-isolation.integration.test.ts` uses the production `buildFFmpegArgs` function and a real FFmpeg/FFprobe binary. It generates controlled one-second stereo fixtures and measures decoded float samples by named output channel.

Six checks cover:

1. Left-only input: front-left remains active, front-right remains silent, centre is derived, and left/right difference-surround channels have opposite polarity.
2. Right-only input: front-right remains active and front-left remains silent.
3. In-phase mono: centre is active while all four matrix difference-surround channels remain silent.
4. Polarity-inverted stereo: centre and sum-derived LFE cancel while the difference surrounds remain active.
5. Cinematic crossover: low-frequency energy is directed toward LFE and high-frequency energy toward surrounds.
6. Cinematic delay: rear pair begins 9 ms after the side pair when the configured rear delay is 18 ms.

## CI adjustment

The existing CI workflow already installs FFmpeg and runs dependency installation, TypeScript, ESLint, Vitest, and the production build. Its push trigger previously covered only `main`; this patch adds `Dev` so the maintenance branch receives the same full CI qualification without opening or merging a pull request.

## Local verification performed

- TypeScript test-file transpilation: passed.
- Production command-builder modules compiled with TypeScript: passed.
- Independent harness invoking the compiled production command builder with FFmpeg 7.1.5: 6 checks passed, 0 failed.
- Measured LFE RMS: 0.27096 at 60 Hz vs 0.00354 at 1 kHz.
- Measured surround RMS: 0.11984 at 60 Hz vs 0.42037 at 1 kHz.
- Measured rear/side onset delta: 432 samples at 48 kHz = 9 ms.
- Existing P1 Node contract suite: 8 passed, 0 failed.
- Full Vitest, project typecheck, ESLint, and Vite build remain pending until GitHub Actions runs. Local npm installation was blocked by an offline cache miss (`yocto-queue@0.1.0`) and an online install timeout.

These tests verify routing and filter behavior, not subjective surround quality, real speaker playback, browser compatibility, or mobile qualification.

## Safety and release boundary

This is a test/CI maintenance patch. It does not change runtime behavior, codecs, application version, or release status. No deployment is included. The repository currently has no LICENSE file; source redistribution remains blocked until licensing is resolved.
