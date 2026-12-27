#!/usr/bin/env node
/**
 * Copies the pinned ffmpeg.wasm ESM core into public/ffmpeg.
 * Build and development startup fail closed if either required asset is absent.
 */
import { copyFile, mkdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];

export async function setupFfmpegCore(root = projectRoot) {
  const source = join(root, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
  const target = join(root, 'public', 'ffmpeg');
  const staged = [];

  for (const file of files) {
    const path = join(source, file);
    let info;
    try {
      info = await stat(path);
    } catch {
      throw new Error(`Required local FFmpeg asset is missing: ${path}. Install dependencies before starting or building.`);
    }
    if (!info.isFile() || info.size === 0) {
      throw new Error(`Required local FFmpeg asset is empty or not a file: ${path}`);
    }
  }

  await mkdir(target, { recursive: true });
  try {
    for (const file of files) {
      const from = join(source, file);
      const temporary = join(target, `${file}.tmp-${process.pid}`);
      await copyFile(from, temporary);
      staged.push({ temporary, destination: join(target, file) });
    }
    for (const item of staged) await rename(item.temporary, item.destination);
  } catch (error) {
    await Promise.all(staged.map(({ temporary }) => rm(temporary, { force: true })));
    throw error;
  }
  for (const file of files) {
    const info = await stat(join(target, file));
    console.log(`[ffmpeg-core] installed ${file} (${(info.size / 1024 / 1024).toFixed(1)} MB)`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  setupFfmpegCore().catch((error) => {
    console.error(`[ffmpeg-core] setup failed: ${error.message}`);
    process.exitCode = 1;
  });
}
