import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

test('runtime FFmpeg loader has no CDN fallback', async () => {
  const source = await read('src/audio/engine.ts');
  assert.doesNotMatch(source, /unpkg\.com|CDN_BASE|source\s*=\s*['"]cdn['"]/i);
  assert.match(source, /createInstance\(localCoreBase\(\)\)/);
});

test('engine status only reports the local core source', async () => {
  const source = await read('src/audio/engine.ts');
  assert.match(source, /source:\s*'local'\s*\|\s*null/);
  assert.match(source, /source:\s*'local'/);
});

test('setup script fails with a nonzero process status on missing assets', async () => {
  const source = await read('scripts/setup-ffmpeg-core.mjs');
  assert.match(source, /process\.exitCode\s*=\s*1/);
  assert.match(source, /Required local FFmpeg asset is missing/);
});

test('README does not claim Opus output or CDN fallback', async () => {
  const source = await read('README.md');
  assert.doesNotMatch(source, /FLAC, ALAC, WAV, AAC, Opus and MP3/i);
  assert.doesNotMatch(source, /unpkg as a fallback|falls back to unpkg/i);
  assert.match(source, /no CDN fallback is used/i);
});
