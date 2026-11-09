import { describe, expect, it } from 'vitest';
import {
  canPersistRenderBytes,
  canPersistSourceBytes,
  DESKTOP_RENDER_PERSIST_BYTES,
  DESKTOP_SOURCE_PERSIST_BYTES,
  MOBILE_RENDER_PERSIST_BYTES,
  MOBILE_SOURCE_PERSIST_BYTES,
  shouldPreloadAudio,
} from './memoryPolicy';

const android = { userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile' };
const desktop = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', deviceMemory: 8 };

describe('mobile memory policy', () => {
  it('uses a conservative source persistence cap on mobile', () => {
    expect(canPersistSourceBytes(MOBILE_SOURCE_PERSIST_BYTES, android)).toBe(true);
    expect(canPersistSourceBytes(MOBILE_SOURCE_PERSIST_BYTES + 1, android)).toBe(false);
    expect(canPersistSourceBytes(DESKTOP_SOURCE_PERSIST_BYTES, desktop)).toBe(true);
  });

  it('skips large render persistence on mobile but keeps a desktop allowance', () => {
    expect(canPersistRenderBytes(MOBILE_RENDER_PERSIST_BYTES + 1, android)).toBe(false);
    expect(canPersistRenderBytes(DESKTOP_RENDER_PERSIST_BYTES, desktop)).toBe(true);
  });

  it('preloads only outputs within the safe player threshold', () => {
    expect(shouldPreloadAudio(MOBILE_RENDER_PERSIST_BYTES)).toBe(true);
    expect(shouldPreloadAudio(MOBILE_RENDER_PERSIST_BYTES + 1)).toBe(false);
  });
});
