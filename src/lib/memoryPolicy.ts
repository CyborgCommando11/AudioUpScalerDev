export interface DeviceProfile {
  userAgent?: string;
  deviceMemory?: number;
}

export const MOBILE_SOURCE_PERSIST_BYTES = 32 * 1024 * 1024;
export const DESKTOP_SOURCE_PERSIST_BYTES = 128 * 1024 * 1024;
export const MOBILE_RENDER_PERSIST_BYTES = 32 * 1024 * 1024;
export const DESKTOP_RENDER_PERSIST_BYTES = 256 * 1024 * 1024;
export const LARGE_PLAYER_PRELOAD_BYTES = 32 * 1024 * 1024;

function currentProfile(): DeviceProfile {
  if (typeof navigator === 'undefined') return {};
  return {
    userAgent: navigator.userAgent,
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  };
}

export function isMemoryConstrained(profile: DeviceProfile = currentProfile()): boolean {
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(profile.userAgent ?? '') ||
    (profile.deviceMemory != null && profile.deviceMemory <= 4)
  );
}

export function sourcePersistenceCap(profile?: DeviceProfile): number {
  return isMemoryConstrained(profile) ? MOBILE_SOURCE_PERSIST_BYTES : DESKTOP_SOURCE_PERSIST_BYTES;
}

export function renderPersistenceCap(profile?: DeviceProfile): number {
  return isMemoryConstrained(profile) ? MOBILE_RENDER_PERSIST_BYTES : DESKTOP_RENDER_PERSIST_BYTES;
}

export function canPersistSourceBytes(bytes: number, profile?: DeviceProfile): boolean {
  return bytes > 0 && bytes <= sourcePersistenceCap(profile);
}

export function canPersistRenderBytes(bytes: number, profile?: DeviceProfile): boolean {
  return bytes > 0 && bytes <= renderPersistenceCap(profile);
}

export function shouldPreloadAudio(bytes: number): boolean {
  return bytes <= LARGE_PLAYER_PRELOAD_BYTES;
}
