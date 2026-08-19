#!/usr/bin/env node
/**
 * Copies the ffmpeg.wasm ESM core out of node_modules and into `public/ffmpeg`
 * so the app can serve it from its own origin instead of a CDN.
 *
 * The app still falls back to unpkg at runtime, so a missing core here only
 * means the first load needs the network.
 */
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = join(projectRoot, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
const targetDir = join(projectRoot, 'public', 'ffmpeg');
const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  if (!(await exists(sourceDir))) {
    console.warn('[ffmpeg-core] @ffmpeg/core is not installed; the app will load the core from unpkg.');
    return;
  }

  await mkdir(targetDir, { recursive: true });

  for (const file of files) {
    const source = join(sourceDir, file);
    const target = join(targetDir, file);

    const [sourceStat, targetStat] = await Promise.all([
      stat(source),
      exists(target).then((found) => (found ? stat(target) : null)),
    ]);

    if (targetStat && targetStat.size === sourceStat.size) continue;

    await copyFile(source, target);
    console.log(`[ffmpeg-core] copied ${file} (${(sourceStat.size / 1024 / 1024).toFixed(1)} MB)`);
  }
}

main().catch((error) => {
  console.warn(`[ffmpeg-core] setup skipped: ${error.message}`);
});
