import { describe, expect, it } from 'vitest';
import {
  dbToMeterPercent,
  formatBitrate,
  formatBytes,
  formatDbfs,
  formatDuration,
  formatElapsed,
  formatRelativeTime,
} from './format';

describe('formatBytes', () => {
  it('scales through the unit table', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3.0 GB');
  });

  it('handles zero and invalid input', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(Number.NaN)).toBe('0 B');
  });
});

describe('formatDuration', () => {
  it('formats minutes and seconds', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65)).toBe('1:05');
  });

  it('adds an hours field only when needed', () => {
    expect(formatDuration(3661)).toBe('1:01:01');
  });

  it('guards against invalid values', () => {
    expect(formatDuration(-5)).toBe('0:00');
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('0:00');
  });
});

describe('formatBitrate', () => {
  it('switches to Mbps above 1000 kbps', () => {
    expect(formatBitrate(320)).toBe('320 kbps');
    expect(formatBitrate(18432)).toBe('18.43 Mbps');
  });
});

describe('formatElapsed', () => {
  it('uses milliseconds below one second', () => {
    expect(formatElapsed(450)).toBe('450 ms');
    expect(formatElapsed(2500)).toBe('2.5 s');
  });
});

describe('dbToMeterPercent', () => {
  it('puts full scale at the top of the meter', () => {
    expect(dbToMeterPercent(0)).toBe(100);
  });

  it('puts the halfway point at the middle', () => {
    expect(dbToMeterPercent(-30)).toBeCloseTo(50, 5);
  });

  it('bottoms out at the floor and for silence', () => {
    expect(dbToMeterPercent(-60)).toBe(0);
    expect(dbToMeterPercent(-120)).toBe(0);
    expect(dbToMeterPercent(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it('never exceeds the meter when a level is over full scale', () => {
    expect(dbToMeterPercent(6)).toBe(100);
  });
});

describe('formatDbfs', () => {
  it('shows one decimal and a silence symbol', () => {
    expect(formatDbfs(-6.02)).toBe('-6.0 dBFS');
    expect(formatDbfs(-120)).toBe('-∞ dBFS');
  });
});

describe('formatRelativeTime', () => {
  const now = Date.parse('2024-05-01T12:00:00.000Z');

  it('describes recent timestamps', () => {
    expect(formatRelativeTime('2024-05-01T11:59:50.000Z', now)).toBe('just now');
    expect(formatRelativeTime('2024-05-01T11:50:00.000Z', now)).toBe('10 minutes ago');
    expect(formatRelativeTime('2024-05-01T09:00:00.000Z', now)).toBe('3 hours ago');
    expect(formatRelativeTime('2024-04-29T12:00:00.000Z', now)).toBe('2 days ago');
  });

  it('falls back to a date for older entries and rejects bad input', () => {
    expect(formatRelativeTime('2023-01-01T00:00:00.000Z', now)).toMatch(/\d/);
    expect(formatRelativeTime('not a date', now)).toBe('unknown');
  });
});
