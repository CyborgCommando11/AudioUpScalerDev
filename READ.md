# AudioUpScaler · review 02

## Corrections
- The setup script checks both local core files byte for byte, replaces corrupt copies and fails the build when required dependencies cannot be read.
- Remote fallback requires VITE_ALLOW_CORE_CDN=true at build time and an online browser. Default builds report missing local assets. The app does not need Supabase for this test.
- The browser reported an eight-second fixture as 0:07. A one-millisecond tolerance before flooring the displayed duration fixes this boundary. The render path is unchanged.

## Verification
The web build passed. A deliberately modified same-size WASM copy was repaired. Blocking the local WASM produced the offline recovery message without external requests. The queue now displays 0:08. Desktop and mobile browser outputs were checked with ffprobe and SHA-256.

## Next
Use isolated channel and phase fixtures to verify routing. Confirm actual playback on a physical mobile device before claiming device support. This source set covers the browser build, not the repository test suite.
