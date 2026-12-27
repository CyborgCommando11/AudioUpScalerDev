# AudioUpScaler · correction plan

Reviewed 14 December 2026 · main source 539f54164a2abe94e797547d32f0f1a019a71728

## Verified
The browser build processed an eight-second synthetic stereo WAV with local FFmpeg WebAssembly. Desktop and mobile Chromium viewports produced byte-identical FLAC files. ffprobe reported eight channels, 7.1 layout, 96 kHz, 24 bits and 8.000 seconds. This verifies the format, not perceived quality or spatial accuracy.

## P1 · Detect missing offline assets
Source review found that scripts/setup-ffmpeg-core.mjs previously warned when setup failed and src/audio/engine.ts could fall back to a CDN. The P1 hardening changes setup to fail closed, removes runtime CDN fallback, and corrects README claims about output codecs and metadata sync. A full dependency-backed build remains required.

- Require both core files in the production artifact and validate their version or checksums.
- In offline mode, report missing files directly. Preserve explicit online fallback as a separate choice.
- Test a normal build with external requests blocked, then remove the local WASM from a disposable copy and verify an actionable error.

## P2 · Channel validation
Add left-only, right-only, center and low-frequency fixtures. Measure per-channel peaks and timing against documented matrix expectations for each engine. Test an actual mobile browser before claiming device validation.
