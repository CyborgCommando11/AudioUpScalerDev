# Audio Upscaler Pro

Browser-based audio upscaling that converts stereo (or other) audio into lossless 7.1 surround sound with high sample rates and bitrates. Processing runs entirely in the browser via FFmpeg WebAssembly; job metadata is stored in Supabase.

## Current Features

- Drag-and-drop / click-to-upload for common audio formats (MP3, WAV, FLAC, M4A, OGG, and more)
- Lossless output codecs: FLAC, ALAC, WAV (PCM)
- Sample rate upscaling up to 192 kHz
- Fixed 7.1 channel mapping (FL, FR, FC, LFE, BL, BR, SL, SR)
- In-browser FFmpeg processing with progress feedback
- Processing history persisted via Supabase

## Getting Started

```bash
npm install
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your environment before running.

---

## Development Plan — Next Steps

Roadmap of **Improvements**, **Integrations**, and **Advancements** for Audio Upscaler Pro.

### Improvements

Polish and deepen what already works in the app.

- **Upload UX**
  - Real drag-and-drop (not only click-to-browse)
  - File validation (type, size limits) with clear error messages
  - Multi-file queue with batch processing
  - Optional waveform / spectrogram preview before and after processing
- **Processing controls**
  - Additional channel layouts (stereo, 5.1, custom pan maps)
  - Bit-depth selection for WAV/FLAC (16 / 24 / 32-bit)
  - Presets (Podcast, Music Master, Cinema) that set codec, rate, and channels together
  - Cancel / abort in-progress jobs
- **Output & feedback**
  - In-app A/B playback of original vs. upscaled audio
  - Before/after metadata comparison (channels, sample rate, duration, size)
  - More accurate progress and ETA during long encodes
  - Better error recovery when FFmpeg fails to load or run
- **History & storage**
  - Filter, search, and delete history entries
  - Optional download of past outputs from storage (not metadata-only)
  - Clear history / retention settings
- **Reliability & quality**
  - Unit and integration tests for FFmpeg argument building and UI flows
  - Graceful offline / missing-Supabase mode (local-only history)
  - Accessibility pass (keyboard, screen readers, contrast)
  - Mobile layout and large-file performance tuning

### Integrations

Connect the app to services and ecosystems users already use.

- **Auth & accounts (Supabase Auth)**
  - Sign-in so history and files are private per user
  - Tighten RLS on `processing_history` (replace public demo policies)
- **Cloud storage**
  - Store original and output files in Supabase Storage (or S3-compatible buckets)
  - Shareable download links with expiry
- **Import / export**
  - Import from URL, Google Drive, Dropbox, or OneDrive
  - Export / sync to cloud music libraries
- **DAW & creator tools**
  - Export stems or session-friendly layouts for common DAWs
  - Optional plugins or companion scripts for Audacity, Reaper, etc.
- **Notifications & automation**
  - Email or webhook when a batch job finishes
  - Simple API / webhook for external pipelines to submit jobs
- **Analytics & ops**
  - Privacy-friendly usage metrics (formats used, failure rates)
  - Error reporting (e.g. Sentry) for client-side FFmpeg failures

### Advancements

Bigger product leaps beyond “re-encode and upmix.”

- **Smarter upmixing**
  - ML / DSP-based stereo→surround upmix (beyond simple channel duplication)
  - Source separation (vocals, drums, bass, other) then spatial placement
  - Adaptive LFE and center-channel extraction
- **Audio enhancement**
  - Noise reduction, de-clipping, and dynamic range control
  - AI-assisted restoration for low-bitrate or damaged sources
  - Loudness normalization (EBU R128 / LUFS targets)
- **Real-time & streaming**
  - Live preview of channel mapping while adjusting pan rules
  - Stream processing for long files without loading everything into memory
- **Server-side / hybrid processing**
  - Optional cloud workers for very large files or GPU-accelerated models
  - Job queue with status polling when client WASM is insufficient
- **Formats & delivery**
  - Immersive formats (Dolby Atmos / Ambisonics where licensing allows)
  - Video soundtrack extract → upscale → remux workflows
  - Playlist / album batch upscale with consistent settings
- **Product surface**
  - User workspaces, teams, and shared project libraries
  - Desktop / PWA install with local FFmpeg for offline use
  - Public gallery of before/after demos and preset packs

---

## Suggested Priority Order

1. Upload validation, real drag-and-drop, and cancelable processing
2. User auth + private history (RLS) and optional file storage
3. Channel layouts / presets and A/B playback
4. Batch queue and cloud import/export
5. Smarter upmix / enhancement models and optional cloud workers

This order favors UX and trust (correctness, privacy) before heavier DSP and platform work.
