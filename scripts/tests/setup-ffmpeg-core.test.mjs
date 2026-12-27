import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setupFfmpegCore } from '../setup-ffmpeg-core.mjs';

const names = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'audio-upscaler-core-'));
  const source = join(root, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
  await mkdir(source, { recursive: true });
  for (const name of names) await writeFile(join(source, name), `fixture:${name}`);
  return { root, source, target: join(root, 'public', 'ffmpeg') };
}

test('copies both required FFmpeg core assets to public/ffmpeg', async () => {
  const f = await fixture();
  try {
    await setupFfmpegCore(f.root);
    for (const name of names) assert.equal(await readFile(join(f.target, name), 'utf8'), `fixture:${name}`);
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test('fails closed when a required core asset is missing', async () => {
  const f = await fixture();
  try {
    await rm(join(f.source, 'ffmpeg-core.wasm'));
    await assert.rejects(setupFfmpegCore(f.root), /Required local FFmpeg asset is missing/);
    await assert.rejects(stat(f.target), { code: 'ENOENT' });
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test('rejects an empty core asset', async () => {
  const f = await fixture();
  try {
    await writeFile(join(f.source, 'ffmpeg-core.wasm'), '');
    await assert.rejects(setupFfmpegCore(f.root), /empty or not a file/);
  } finally { await rm(f.root, { recursive: true, force: true }); }
});

test('replaces stale public assets with the installed package assets', async () => {
  const f = await fixture();
  try {
    await mkdir(f.target, { recursive: true });
    await writeFile(join(f.target, 'ffmpeg-core.js'), 'stale');
    await setupFfmpegCore(f.root);
    assert.equal(await readFile(join(f.target, 'ffmpeg-core.js'), 'utf8'), 'fixture:ffmpeg-core.js');
  } finally { await rm(f.root, { recursive: true, force: true }); }
});
