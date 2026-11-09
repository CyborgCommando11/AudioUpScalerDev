import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS } from './codecs';
import {
  allSpatialResetPatch,
  clampSpatialPatch,
  engineHint,
  engineSpatialKeys,
  engineSpatialResetPatch,
  exportSpatialJson,
  formatSum,
  frontGains,
  matchingSnapshotId,
  parseSpatialJson,
  pickSpatial,
  snapshotPatch,
  spatialControlEnabled,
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
    expect(patch.surroundLevel).toBe(0.21);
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

  it('rejects empty or array spatial payloads', () => {
    expect(() =>
      parseSpatialJson(JSON.stringify({ kind: SPATIAL_JSON_KIND, spatial: {} }))
    ).toThrow(/spatial snapshot/);
    expect(() =>
      parseSpatialJson(JSON.stringify({ kind: SPATIAL_JSON_KIND, spatial: [] }))
    ).toThrow(/spatial snapshot/);
  });

  it('mirrors legacy surround level and delay onto rear and side knobs', () => {
    const parsed = parseSpatialJson(
      JSON.stringify({
        kind: SPATIAL_JSON_KIND,
        spatial: { surroundLevel: 0.4, surroundDelayMs: 20, centerLevel: 0.7 },
      })
    );
    expect(parsed.rearLevel).toBe(0.4);
    expect(parsed.sideLevel).toBe(0.4);
    expect(parsed.rearDelayMs).toBe(20);
    expect(parsed.sideDelayMs).toBe(10);
  });

  it('lists every named desk', () => {
    expect(Object.keys(SPATIAL_SNAPSHOTS)).toEqual(['film', 'music', 'night', 'dialogue', 'club']);
  });

  it('clamps imported spatial values', () => {
    expect(clampSpatialPatch({ rearLevel: 9, surroundEchoMix: -1 }).rearLevel).toBe(1.5);
    expect(clampSpatialPatch({ surroundEchoMix: -1 }).surroundEchoMix).toBe(0);
  });

  it('resets only the knobs an engine actually reads', () => {
    const matrix = engineSpatialResetPatch('matrix');
    expect(matrix.centerLevel).toBe(0.7);
    expect(matrix.rearDelayMs).toBeUndefined();
    expect(allSpatialResetPatch().rearDelayMs).toBe(18);
    expect(allSpatialResetPatch().spatialSnapshotId).toBe('film');
    expect(engineSpatialResetPatch('passthrough').rearDelayMs).toBeUndefined();
    expect(engineSpatialResetPatch('bassDirect').lfeCrossoverHz).toBe(110);
    expect(engineSpatialResetPatch('bassDirect').rearDelayMs).toBeUndefined();
  });

  it('enables mix-desk knobs per engine graph', () => {
    expect(engineSpatialKeys('passthrough')).toEqual([]);
    expect(spatialControlEnabled('rearDelayMs', 'matrix', '7.1')).toBe(false);
    expect(spatialControlEnabled('rearDelayMs', 'custom', '7.1')).toBe(true);
    expect(spatialControlEnabled('lfeCrossoverHz', 'bassDirect', '5.1')).toBe(true);
    expect(spatialControlEnabled('lfeCrossoverHz', 'cinematic', '4.0')).toBe(false);
    expect(spatialControlEnabled('lfeLevel', 'cinematic', '5.0')).toBe(false);
    expect(spatialControlEnabled('lfeLevel', 'direct', '7.1')).toBe(false);
    expect(spatialControlEnabled('centerLevel', 'direct', '7.1')).toBe(true);
    expect(engineHint('direct')).toMatch(/Bass-managed Direct/i);
    expect(spatialControlEnabled('surroundPhaseInvert', 'itu', '7.1')).toBe(false);
    expect(engineHint('dialogue')).toMatch(/compresses FC/i);
    expect(engineHint('itu')).toMatch(/does not comb/i);
  });
});

describe('shared pan coefficients', () => {
  it('leaves the fronts untouched at the default width and extract', () => {
    expect(frontGains({ frontWidth: 1, centerExtract: 0 })).toEqual({
      fl: { c0: 1, c1: 0 },
      fr: { c0: 0, c1: 1 },
    });
  });

  it('formats inverted gains without a double minus', () => {
    expect(
      formatSum([
        [-0.6, 'c0'],
        [0.6, 'c1'],
      ])
    ).toBe('0.6*c1-0.6*c0');
  });
});
