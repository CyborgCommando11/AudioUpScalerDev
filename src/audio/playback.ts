import { LayoutId } from '../types/audio';
import { LAYOUTS } from './codecs';

export type PreviewFold = 'auto' | 'speakers' | 'headphones';

export type ResolvedPreview = 'discrete' | 'hrtf' | 'fold' | 'passthrough';

export interface ChannelPosition {
  id: string;
  /** 0° is centre-front; negative is left. */
  azimuthDeg: number;
  elevationDeg: number;
  lfe?: boolean;
}

/**
 * Speaker angles used for the HRTF headphone fold. 5.1 matches a typical ITU
 * living-room layout; 7.1 adds sides at ±90°.
 */
export const LAYOUT_POSITIONS: Record<Exclude<LayoutId, 'stereo'>, ChannelPosition[]> = {
  '4.0': [
    { id: 'FL', azimuthDeg: -30, elevationDeg: 0 },
    { id: 'FR', azimuthDeg: 30, elevationDeg: 0 },
    { id: 'FC', azimuthDeg: 0, elevationDeg: 0 },
    { id: 'BC', azimuthDeg: 180, elevationDeg: 0 },
  ],
  '5.0': [
    { id: 'FL', azimuthDeg: -30, elevationDeg: 0 },
    { id: 'FR', azimuthDeg: 30, elevationDeg: 0 },
    { id: 'FC', azimuthDeg: 0, elevationDeg: 0 },
    { id: 'BL', azimuthDeg: -110, elevationDeg: 0 },
    { id: 'BR', azimuthDeg: 110, elevationDeg: 0 },
  ],
  '5.1': [
    { id: 'FL', azimuthDeg: -30, elevationDeg: 0 },
    { id: 'FR', azimuthDeg: 30, elevationDeg: 0 },
    { id: 'FC', azimuthDeg: 0, elevationDeg: 0 },
    { id: 'LFE', azimuthDeg: 0, elevationDeg: 0, lfe: true },
    { id: 'BL', azimuthDeg: -110, elevationDeg: 0 },
    { id: 'BR', azimuthDeg: 110, elevationDeg: 0 },
  ],
  '7.1': [
    { id: 'FL', azimuthDeg: -30, elevationDeg: 0 },
    { id: 'FR', azimuthDeg: 30, elevationDeg: 0 },
    { id: 'FC', azimuthDeg: 0, elevationDeg: 0 },
    { id: 'LFE', azimuthDeg: 0, elevationDeg: 0, lfe: true },
    { id: 'BL', azimuthDeg: -150, elevationDeg: 0 },
    { id: 'BR', azimuthDeg: 150, elevationDeg: 0 },
    { id: 'SL', azimuthDeg: -90, elevationDeg: 0 },
    { id: 'SR', azimuthDeg: 90, elevationDeg: 0 },
  ],
};

/** OpenAL / Web Audio: −Z is in front of the listener, +X is right, +Y is up. */
export function azimuthToXyz(
  azimuthDeg: number,
  elevationDeg = 0,
  distance = 1
): { x: number; y: number; z: number } {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  return {
    x: Math.sin(az) * Math.cos(el) * distance,
    y: Math.sin(el) * distance,
    z: -Math.cos(az) * Math.cos(el) * distance,
  };
}

const ITU = Math.SQRT1_2;

/**
 * Documented stereo fold used when HRTF panners are unavailable.
 * Coefficients follow ITU-R BS.775 (in-phase, no delay).
 */
export function stereoFoldGains(channel: string): { left: number; right: number } {
  switch (channel) {
    case 'FL':
      return { left: 1, right: 0 };
    case 'FR':
      return { left: 0, right: 1 };
    case 'FC':
      return { left: ITU, right: ITU };
    case 'LFE':
      return { left: 0.5, right: 0.5 };
    case 'BL':
    case 'SL':
      return { left: ITU, right: 0 };
    case 'BR':
    case 'SR':
      return { left: 0, right: ITU };
    case 'BC':
      return { left: ITU, right: ITU };
    default:
      return { left: ITU, right: ITU };
  }
}

export function canPlayDiscrete(maxChannelCount: number, layout: LayoutId): boolean {
  if (layout === 'stereo') return maxChannelCount >= 2;
  return maxChannelCount >= LAYOUTS[layout].channels;
}

export function resolvePreviewFold(
  requested: PreviewFold,
  layout: LayoutId,
  maxChannelCount: number
): ResolvedPreview {
  if (layout === 'stereo') return 'passthrough';
  if (requested === 'headphones') return 'hrtf';
  if (requested === 'speakers') return canPlayDiscrete(maxChannelCount, layout) ? 'discrete' : 'fold';
  return canPlayDiscrete(maxChannelCount, layout) ? 'discrete' : 'hrtf';
}

export function previewFoldHint(resolved: ResolvedPreview, layout: LayoutId): string {
  switch (resolved) {
    case 'discrete':
      return `Playing all ${LAYOUTS[layout].channels} channels to the OS device without a downmix.`;
    case 'hrtf':
      return 'Headphone preview: each surround channel is placed with an HRTF panner (FL −30°, FR +30°, rears behind). LFE is mixed equally into both ears.';
    case 'fold':
      return 'This output device is stereo, so the surround field is folded with ITU-R BS.775 coefficients (in-phase, no delay).';
    default:
      return 'Stereo playback.';
  }
}

export function positionsFor(layout: LayoutId): ChannelPosition[] {
  if (layout === 'stereo') {
    return [
      { id: 'FL', azimuthDeg: -30, elevationDeg: 0 },
      { id: 'FR', azimuthDeg: 30, elevationDeg: 0 },
    ];
  }
  return LAYOUT_POSITIONS[layout];
}

/**
 * Builds a Web Audio graph for a decoded surround buffer.
 * Returns the source node so the caller can start/stop it.
 */
export function connectPreviewGraph(
  ctx: AudioContext,
  source: AudioNode,
  bufferChannels: number,
  layout: LayoutId,
  resolved: ResolvedPreview
): { disconnect: () => void } {
  const nodes: AudioNode[] = [];
  const dest = ctx.destination;
  const previousCount = dest.channelCount;
  const previousMode = dest.channelCountMode;
  const previousInterp = dest.channelInterpretation;
  let changedDest = false;

  const disconnect = () => {
    try {
      source.disconnect();
    } catch {
      // Already disconnected.
    }
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    }
    if (changedDest) {
      try {
        dest.channelCountMode = previousMode;
        dest.channelInterpretation = previousInterp;
        dest.channelCount = previousCount;
      } catch {
        // Some devices reject restoring the destination.
      }
    }
  };

  if (resolved === 'passthrough' || bufferChannels <= 2) {
    source.connect(dest);
    return { disconnect };
  }

  if (resolved === 'discrete') {
    const count = Math.min(bufferChannels, dest.maxChannelCount, LAYOUTS[layout].channels);
    try {
      dest.channelCount = Math.max(2, count);
      dest.channelCountMode = 'explicit';
      dest.channelInterpretation = 'discrete';
      changedDest = true;
    } catch {
      // Some devices reject an explicit channelCount; fall through to a fold.
      return connectPreviewGraph(ctx, source, bufferChannels, layout, 'fold');
    }
    source.connect(dest);
    return { disconnect };
  }

  const positions = positionsFor(layout).slice(0, bufferChannels);
  const splitter = ctx.createChannelSplitter(bufferChannels);
  nodes.push(splitter);
  source.connect(splitter);

  if (resolved === 'fold' || typeof ctx.createPanner !== 'function') {
    const merger = ctx.createChannelMerger(2);
    nodes.push(merger);
    positions.forEach((position, index) => {
      const gains = stereoFoldGains(position.id);
      const left = ctx.createGain();
      const right = ctx.createGain();
      left.gain.value = gains.left;
      right.gain.value = gains.right;
      nodes.push(left, right);
      splitter.connect(left, index);
      splitter.connect(right, index);
      left.connect(merger, 0, 0);
      right.connect(merger, 0, 1);
    });
    merger.connect(dest);
    return { disconnect };
  }

  positions.forEach((position, index) => {
    if (position.lfe) {
      const left = ctx.createGain();
      const right = ctx.createGain();
      const merger = ctx.createChannelMerger(2);
      left.gain.value = 0.5;
      right.gain.value = 0.5;
      nodes.push(left, right, merger);
      splitter.connect(left, index);
      splitter.connect(right, index);
      left.connect(merger, 0, 0);
      right.connect(merger, 0, 1);
      merger.connect(dest);
      return;
    }

    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1;
    panner.rolloffFactor = 1;
    const { x, y, z } = azimuthToXyz(position.azimuthDeg, position.elevationDeg);
    if (panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
    } else {
      panner.setPosition(x, y, z);
    }
    nodes.push(panner);
    splitter.connect(panner, index);
    panner.connect(dest);
  });

  return { disconnect };
}
