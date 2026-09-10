import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS } from './codecs';
import {
  exportSpatialJson,
  matchingSnapshotId,
  parseSpatialJson,
  pickSpatial,
  snapshotPatch,
  SPATIAL_JSON_KIND,
  SPATIAL_SNAPSHOTS,
} from './spatial';

describe('spatial snapshots', () => {
  it('matches the default options to Film', () => {
    expect(matchingSnapshotId(DEFAULT_OPTIONS)).toBe('film');
  });

  it('applies a snapshot as a patch without touching the codec', () => {
    const patch = snapshotPatch('dialogue');

    expect(patch.codec).toBeUndefined();
    expect(patch.spatialSnapshotId).toBe('dialogue');
    expect(patch.centerLevel).toBe(1);
    expect(patch.centerExtract).toBe(0.4);
    expect(matchingSnapshotId({ ...DEFAULT_OPTIONS, ...patch })).toBe('dialogue');
  });

  it('round-trips spatial JSON without codec or layout', () => {
    const json = exportSpatialJson({ ...DEFAULT_OPTIONS, ...snapshotPatch('night') }, 'Night');
    expect(json).toContain(SPATIAL_JSON_KIND);

    const parsed = parseSpatialJson(json);
    expect(parsed.codec).toBeUndefined();
    expect(parsed.surroundEchoMs).toBe(40);
    expect(pickSpatial({ ...DEFAULT_OPTIONS, ...parsed }).surroundEchoMs).toBe(40);
  });

  it('rejects unrelated JSON', () => {
    expect(() => parseSpatialJson('{"foo":1}')).toThrow(/spatial snapshot/);
  });

  it('lists every named desk', () => {
    expect(Object.keys(SPATIAL_SNAPSHOTS)).toEqual(['film', 'music', 'night', 'dialogue', 'club']);
  });
});
