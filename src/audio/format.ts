export function formatBytes(bytes: number, fractionDigits = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** exponent;

  return `${exponent === 0 ? Math.round(value) : value.toFixed(fractionDigits)} ${units[exponent]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';

  // Correct sub-millisecond decoder drift at a whole-second boundary.
  const total = Math.floor(seconds + 0.001);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function formatBitrate(kbps: number): string {
  return kbps >= 1000 ? `${(kbps / 1000).toFixed(2)} Mbps` : `${Math.round(kbps)} kbps`;
}

export function formatElapsed(milliseconds: number): string {
  return milliseconds < 1000
    ? `${Math.round(milliseconds)} ms`
    : `${(milliseconds / 1000).toFixed(1)} s`;
}

export const METER_FLOOR_DB = -60;

/** Maps a level onto a 0–100 meter that bottoms out at {@link METER_FLOOR_DB}. */
export function dbToMeterPercent(db: number, floorDb = METER_FLOOR_DB): number {
  if (!Number.isFinite(db) || db <= floorDb) return 0;
  return Math.min(100, ((db - floorDb) / -floorDb) * 100);
}

export function formatDbfs(db: number): string {
  if (!Number.isFinite(db) || db <= -120) return '-∞ dBFS';
  return `${db.toFixed(1)} dBFS`;
}

export function formatRelativeTime(isoDate: string, now = Date.now()): string {
  const timestamp = new Date(isoDate).getTime();
  if (Number.isNaN(timestamp)) return 'unknown';

  const deltaSeconds = Math.round((now - timestamp) / 1000);
  if (deltaSeconds < 45) return 'just now';
  if (deltaSeconds < 90) return 'a minute ago';

  const minutes = Math.round(deltaSeconds / 60);
  if (minutes < 60) return `${minutes} minutes ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;

  return new Date(timestamp).toLocaleDateString();
}

