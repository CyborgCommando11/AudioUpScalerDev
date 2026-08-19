import { describe, expect, it } from 'vitest';
import { isAudioFile } from './files';

describe('isAudioFile', () => {
  it('accepts anything the browser labels as audio', () => {
    expect(isAudioFile({ name: 'weird-name', type: 'audio/mpeg' })).toBe(true);
  });

  it('accepts known containers even without a MIME type', () => {
    for (const name of ['song.flac', 'song.M4A', 'song.opus', 'song.aiff', 'song.mka']) {
      expect(isAudioFile({ name, type: '' })).toBe(true);
    }
  });

  it('rejects everything else', () => {
    expect(isAudioFile({ name: 'notes.txt', type: 'text/plain' })).toBe(false);
    expect(isAudioFile({ name: 'clip.mov', type: 'video/quicktime' })).toBe(false);
  });
});
