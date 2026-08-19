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

### Product direction

Build Audio Upscaler Pro into a **privacy-first, production-grade audio
transformation platform**: local when a browser can complete the work safely,
cloud-assisted when a job needs more memory, acceleration, or advanced models.

The current release resamples and maps channels with FFmpeg. A higher sample
rate or lossless container does not recreate information missing from a source,
and copying stereo channels is not the same as a perceptual surround mix. The
roadmap therefore separates:

1. **Faithful conversion** — preserve the source while changing its technical
   delivery format.
2. **DSP upmixing** — derive center, ambience, surround, and LFE content using
   measurable signal-processing rules.
3. **Generative restoration** — infer missing content with optional ML models,
   clearly labeled as reconstruction rather than lossless recovery.

### Engineering principles

- **Evidence over labels:** never describe an output as “higher quality” solely
  because its bitrate, bit depth, or sample rate is larger.
- **Local-first privacy:** do not upload audio unless the user selects a cloud
  workflow and understands retention.
- **Reproducible jobs:** persist a versioned processing manifest containing
  source metadata, pipeline version, model version, FFmpeg build, arguments,
  and output checksum.
- **Capability-aware execution:** choose local WASM, WebGPU, desktop, or cloud
  workers from file size, device memory, codec support, and model requirements.
- **Non-destructive defaults:** preserve the original, preview changes, detect
  clipping, and require confirmation for irreversible operations.
- **Secure by default:** private rows, private objects, short-lived signed URLs,
  least-privilege service roles, and explicit retention controls.
- **Accessible and observable:** WCAG 2.2 AA interactions, structured errors,
  traceable jobs, and privacy-safe telemetry.

### Target architecture

```mermaid
flowchart LR
    A[Upload / cloud import] --> B[Probe + validate]
    B --> C[Versioned pipeline planner]
    C --> D{Execution policy}
    D -->|Private + supported| E[Browser worker<br/>FFmpeg WASM / WebGPU]
    D -->|Large or accelerated| F[Cloud job queue<br/>CPU / GPU workers]
    E --> G[Quality analysis]
    F --> G
    G --> H[A/B preview + export]
    C --> I[(Job manifest)]
    G --> I
    I --> J[(Private history + audit)]
```

The planner—not UI components—should own codec rules and build an immutable job
specification. Execution adapters consume that specification so local and cloud
results remain comparable.

---

### Improvements — production-grade core

#### 1. Correctness and audio pipeline

- Introduce an `AudioProbe` step using FFprobe metadata: codec, container,
  channel layout, duration, bit depth, sample rate, loudness, peak, and estimated
  decoded memory.
- Replace stringly typed options with a validated, versioned `ProcessingSpec`
  and a deterministic command builder.
- Make controls codec-aware:
  - FLAC / ALAC use compression settings, not a promised target bitrate.
  - PCM exposes bit depth and endianness.
  - Sample formats are selected only when supported by the encoder.
- Add explicit strategies: passthrough, resample, remux, stereo downmix,
  matrix upmix, 5.1, 7.1, custom routing, and channel reorder.
- Use high-quality resampling with configurable dither when reducing bit depth;
  prevent accidental double resampling.
- Validate channel maps against the probed input. Never reference nonexistent
  center or LFE channels from a stereo source without a derivation strategy.
- Preserve source metadata and cover art where the output container supports it.
- Generate collision-resistant filenames and SHA-256 output checksums.
- Guarantee temporary-file and object-URL cleanup in success, abort, and error
  paths.

#### 2. Browser execution engine

- Move FFmpeg into a dedicated Web Worker so encoding cannot block rendering.
- Add cooperative cancellation, pause/retry where supported, and timeout /
  stalled-process detection.
- Pin and self-host the FFmpeg core; add CSP-compatible loading, integrity
  verification, caching, and an explicit offline state.
- Investigate threaded WASM behind the required cross-origin isolation headers,
  with a single-thread fallback.
- Estimate memory before decoding and reject unsafe jobs with an actionable
  local, desktop, or cloud alternative.
- Persist the queue and recover interrupted jobs with IndexedDB.
- Add a device capability benchmark to choose safe concurrency and avoid
  processing several memory-heavy files at once.

#### 3. Professional workflow UX

- Implement keyboard-accessible drag-and-drop, paste, file picker, and folder /
  album batch import.
- Validate file signatures as well as MIME types; report unsupported codecs,
  encrypted media, corruption, duration limits, and projected output size.
- Add waveform and spectrogram views with synchronized original/output playback.
- Provide level-matched, latency-aligned A/B and blind ABX comparison modes.
- Visualize channel meters, peak, true peak, LUFS, phase correlation, and
  clipping before export.
- Build presets as inspectable specs, not opaque names. Show every change a
  preset will make.
- Add batch controls, per-job overrides, priority, cancel, retry, and resumable
  downloads.
- Make progress stage-aware (`loading`, `probing`, `decoding`, `processing`,
  `encoding`, `analyzing`, `uploading`) with honest ETA confidence.

#### 4. History, privacy, and data lifecycle

- Add Supabase Auth and bind every record to `auth.uid()`.
- Replace public demo RLS policies before storing real user jobs; add automated
  cross-tenant isolation tests.
- Support local-only history for anonymous/private sessions.
- Store processing specs and analysis results separately from optional media.
- Add search, filters, tags, favorites, compare, rerun, soft delete, bulk delete,
  export, and account-wide purge.
- Publish retention choices for originals, outputs, logs, and backups. Add
  scheduled hard deletion and user-visible deletion status.
- Keep sensitive filenames and media paths out of telemetry.

#### 5. Maintainability and delivery

- Split the application into domain (`probe`, `plan`, `execute`, `analyze`),
  infrastructure, and presentation layers.
- Add schema migrations with generated database types and backward-compatible
  rollout rules.
- Introduce unit tests for command planning, property tests for option
  combinations, golden audio fixtures, component tests, and browser E2E tests.
- Build a codec compatibility matrix in CI across representative browsers.
- Add preview deployments, migration checks, dependency scanning, SBOM
  generation, and signed release artifacts.
- Document architecture decisions (ADRs), threat models, processing-spec
  versions, and recovery runbooks.

---

### Integrations — connected audio platform

#### 1. Storage and content providers

- Add private Supabase Storage or S3-compatible object storage with multipart,
  resumable uploads and checksum verification.
- Use short-lived signed URLs and narrowly scoped upload tokens; never expose a
  service-role key to the browser.
- Import through OAuth from Google Drive, Dropbox, OneDrive, and S3 without
  routing provider credentials through the client.
- Export outputs back to a selected provider and preserve folder/album
  organization and metadata.

#### 2. API, SDK, and event model

- Define a versioned REST API for jobs, assets, presets, analyses, and exports;
  publish OpenAPI documentation.
- Make job submission idempotent and return immutable job IDs and processing
  manifest versions.
- Provide TypeScript and Python SDKs plus a CLI for automation and CI media
  pipelines.
- Deliver signed, replay-protected webhooks for lifecycle events with
  at-least-once delivery, retry policy, dead-letter handling, and audit logs.
- Add per-tenant quotas, rate limits, API keys with scopes, usage reporting, and
  key rotation.

#### 3. Creator and media workflows

- Round-trip metadata, cue sheets, chapters, cover art, BWF/iXML, and
  Broadcast-WAV time references where formats permit.
- Export stems and channel-labeled files for Reaper, Pro Tools, Logic, Ableton,
  Audacity, and video editors.
- Add video workflows: extract soundtrack, process selected streams, preserve
  sync, and remux without re-encoding video.
- Support watch folders in a desktop companion and declarative pipeline files
  for repeatable studio workflows.

#### 4. Operations and trust

- Add OpenTelemetry traces across job planning, object storage, queueing,
  workers, and delivery; correlate without logging media content.
- Capture structured FFmpeg diagnostics, grouped error fingerprints, worker
  saturation, retry reasons, and cost per processed minute.
- Publish a live status page and user-visible incident / degraded-mode messages.
- Add consent-aware product analytics and crash reporting with redaction.
- Prepare data-processing agreements, regional storage controls, audit exports,
  and a path toward SOC 2 controls if the hosted service grows.

---

### Advancements — research and next-generation processing

#### 1. Perceptual surround engine

- Build a transparent matrix-upmix baseline with center extraction, ambience
  recovery, phase-aware rear derivation, decorrelation, bass management, and
  configurable crossover filters.
- Detect speech, music, transients, and low-frequency content to automate
  center/LFE steering without pumping or unstable image movement.
- Protect mono compatibility and downmix behavior; detect phase cancellation
  and excessive inter-channel correlation.
- Expose expert controls while keeping safe content-aware defaults.

#### 2. Source-aware and AI-assisted processing

- Separate vocals/dialogue, music, drums, bass, effects, and ambience before
  spatial placement.
- Offer optional denoise, dereverb, de-clip, de-hum, bandwidth extension, and
  codec-artifact reduction as independent, previewable stages.
- Run compatible models locally with ONNX Runtime Web or WebGPU; route larger
  models to isolated GPU workers only with consent.
- Version model weights and include their hashes in the processing manifest.
- Provide intensity controls and confidence / provenance labels so reconstructed
  content is never confused with source-faithful conversion.
- Detect out-of-distribution inputs and fall back safely instead of applying a
  low-confidence model.

#### 3. Spatial and immersive audio

- Add binaural preview with selectable HRTFs and headphone compensation.
- Support Ambisonics encode/decode, head tracking, speaker calibration, and room
  profile correction.
- Explore object-based scene authoring and ADM/BWF interchange.
- Treat Dolby/DTS/Atmos deliverables as licensed integration work; do not imply
  codec support until certification and distribution rights are secured.

#### 4. Real-time and scalable execution

- Prototype AudioWorklet-based low-latency preview with a separate offline
  high-quality render path.
- Build a hybrid scheduler that selects WASM, native desktop, CPU cloud, or GPU
  cloud execution from capability, privacy, latency, and cost constraints.
- Package workers as sandboxed, content-addressed pipeline stages with bounded
  CPU, memory, disk, network, and runtime.
- Support chunked processing with overlap/add and continuity checks for models
  and filters that can stream safely.
- Add checkpointing, idempotent stage retries, deduplicated assets, and
  deterministic cache keys.
- Scale multi-tenant queues with fair scheduling, backpressure, regional
  affinity, dead-letter queues, and per-stage autoscaling.

#### 5. Evaluation and audio research

- Curate a legally usable reference corpus across genres, speech, sample rates,
  codecs, noise conditions, and channel layouts.
- Track objective measurements: LUFS, true peak, clipping, spectral deviation,
  phase correlation, channel leakage, SI-SDR, ViSQOL, and model runtime/memory.
- Run MUSHRA-style listening panels and level-matched ABX tests; retain
  anonymized ratings linked to exact pipeline/model versions.
- Define regression thresholds per transformation. Block releases when quality
  declines even if tests technically “pass.”
- Publish model cards and processing cards covering training provenance,
  intended use, failure modes, bias, compute requirements, and licensing.

---

### Delivery roadmap and release gates

| Stage | Outcome | Key deliverables | Exit gate |
| --- | --- | --- | --- |
| **0 — Trust baseline** | Accurate claims and safe demo behavior | Input probe, codec-aware options, validated channel maps, local-only mode, private RLS migration, command-builder tests | No cross-user history access; golden fixtures prove valid outputs; UI no longer equates resampling with recovered quality |
| **1 — Production local engine** | Reliable browser processing | Worker isolation, cancellation, memory guardrails, stage progress, queue recovery, A/B player, channel/loudness analysis | Supported fixture suite succeeds across target browsers; abort cleans resources; accessibility audit meets WCAG 2.2 AA |
| **2 — Account and storage platform** | Private, resumable projects | Auth, object storage, retention controls, project history, batch queue, signed downloads | Tenant-isolation tests pass; upload/download integrity is checksum-verified; account purge is demonstrable |
| **3 — Automation and hybrid compute** | API-driven large-job processing | Versioned API, SDK/CLI, webhooks, cloud workers, scheduler, observability | Jobs are idempotent and reproducible; retries do not duplicate outputs; SLO dashboards and cost controls are active |
| **4 — Intelligent audio** | Measurably better restoration and upmix | DSP baseline, source separation, optional ML stages, binaural/spatial preview | Quality thresholds pass on the reference corpus and listening panel; provenance is visible; safe fallback is verified |
| **5 — Studio ecosystem** | Repeatable professional workflows | DAW/video interchange, desktop watch folders, team projects, regional controls | Round-trip fixtures preserve sync/metadata; audit and licensing requirements are documented and tested |

Stages are gated by evidence, not dates. A stage can ship incrementally, but the
next stage must not hide unresolved privacy, correctness, or data-loss risks.

### Proposed quality objectives

These are release targets to baseline and refine with real measurements:

- **Correctness:** 100% of supported golden fixtures produce decodable outputs
  with the requested channel order, sample format, duration tolerance, and no
  unexpected clipping.
- **Isolation:** 100% of authorization tests deny cross-tenant row and object
  access, including guessed IDs and expired signed URLs.
- **Recovery:** retries are idempotent; cancellation and failure leave no
  untracked media; interrupted queues recover without silently restarting
  completed stages.
- **Reproducibility:** every output can be traced to an immutable spec, engine /
  model versions, source checksum, and output checksum.
- **Accessibility:** all core jobs can be created, monitored, compared, and
  downloaded by keyboard and assistive technology to WCAG 2.2 AA.
- **Performance:** establish device tiers and publish maximum safe input sizes;
  regressions in startup, memory, real-time factor, and output size fail CI
  budgets.
- **Observability:** every hosted job has a trace and structured terminal state;
  dashboards reveal success rate, queue latency, processing latency, retries,
  and cost without exposing content.

### Definition of done for every roadmap item

An item is complete only when it includes:

- written behavior and privacy/security acceptance criteria;
- tests at the lowest useful level plus a representative end-to-end path;
- failure, cancellation, retry, and cleanup behavior;
- accessibility and responsive states for user-facing work;
- telemetry and a redaction review for hosted execution;
- migration, rollback, and compatibility notes where data/specs change; and
- user documentation that states what the feature does **and does not** do.

### Immediate implementation queue

1. **Correct the trust boundary:** remove public history access or make history
   local-only until authenticated RLS is ready.
2. **Extract the processing planner:** probe input, validate a typed spec, and
   unit-test deterministic FFmpeg arguments.
3. **Fix option semantics:** codec-aware compression/bit-depth controls and
   explicit conversion vs. upmix labels.
4. **Isolate execution:** Web Worker, cancellation, cleanup guarantees, pinned
   FFmpeg assets, and memory estimation.
5. **Build quality visibility:** original/output metadata, loudness and clipping
   analysis, waveform, synchronized A/B, and downloadable job manifest.
6. **Establish the quality corpus:** golden fixtures and browser matrix before
   adding model-based enhancement.

This sequence creates a trustworthy foundation before investing in integrations,
distributed execution, or claims of intelligent audio enhancement.
