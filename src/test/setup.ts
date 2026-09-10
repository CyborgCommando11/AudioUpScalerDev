import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { resetCloudConnectionForTests } from '../lib/cloud/connection';

// jsdom implements neither canvas, object URLs nor media playback, all of
// which the waveform, preview player and job cards rely on. Returning a null
// 2D context exercises the same guard the browser takes when it is missing.
window.HTMLCanvasElement.prototype.getContext = () => null;

if (typeof URL.createObjectURL !== 'function') {
  URL.createObjectURL = () => `blob:test/${Math.random().toString(36).slice(2)}`;
  URL.revokeObjectURL = () => undefined;
}

// jsdom's Blob predates the promise-based readers every current browser has.
if (typeof Blob.prototype.arrayBuffer !== 'function') {
  Blob.prototype.arrayBuffer = function arrayBuffer(this: Blob) {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(this);
    });
  };
}

if (typeof Blob.prototype.text !== 'function') {
  Blob.prototype.text = function text(this: Blob) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(this);
    });
  };
}

if (typeof window.HTMLMediaElement.prototype.play !== 'function') {
  window.HTMLMediaElement.prototype.play = () => Promise.resolve();
}
window.HTMLMediaElement.prototype.pause = () => undefined;

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  resetCloudConnectionForTests();
});
