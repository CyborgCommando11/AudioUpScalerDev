import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom implements neither canvas, object URLs nor media playback, all of
// which the waveform, preview player and job cards rely on. Returning a null
// 2D context exercises the same guard the browser takes when it is missing.
window.HTMLCanvasElement.prototype.getContext = () => null;

if (typeof URL.createObjectURL !== 'function') {
  URL.createObjectURL = () => `blob:test/${Math.random().toString(36).slice(2)}`;
  URL.revokeObjectURL = () => undefined;
}

if (typeof window.HTMLMediaElement.prototype.play !== 'function') {
  window.HTMLMediaElement.prototype.play = () => Promise.resolve();
  window.HTMLMediaElement.prototype.pause = () => undefined;
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
