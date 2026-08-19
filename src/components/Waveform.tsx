import { useEffect, useMemo, useRef } from 'react';
import { scalePeaks } from '../audio/analyze';

interface WaveformProps {
  peaks: number[];
  /** 0–1 playback position; a marker is drawn when greater than zero. */
  position?: number;
  height?: number;
  gradient?: [string, string];
  className?: string;
  label?: string;
  /** Scales the loudest bar to full height so quiet material stays readable. */
  normalise?: boolean;
}

export function Waveform({
  peaks,
  position = 0,
  height = 56,
  gradient = ['#22d3ee', '#a78bfa'],
  className = '',
  label,
  normalise = true,
}: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scaled = useMemo(() => scalePeaks(peaks, normalise), [peaks, normalise]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 320;

    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    if (scaled.length === 0) return;

    const fill = context.createLinearGradient(0, 0, width, 0);
    fill.addColorStop(0, gradient[0]);
    fill.addColorStop(1, gradient[1]);

    const barWidth = Math.max(1, width / scaled.length - 1);
    const middle = height / 2;

    scaled.forEach((peak, index) => {
      const x = (index / scaled.length) * width;
      const barHeight = Math.max(1.5, peak * (height - 4));
      const played = position > 0 && index / scaled.length <= position;

      context.fillStyle = fill;
      context.globalAlpha = played ? 1 : 0.55;
      context.fillRect(x, middle - barHeight / 2, barWidth, barHeight);
    });

    context.globalAlpha = 1;

    if (position > 0) {
      context.fillStyle = 'rgba(255,255,255,0.85)';
      context.fillRect(position * width, 0, 1.5, height);
    }
  }, [scaled, position, height, gradient]);

  return (
    <div className={className}>
      {label && (
        <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-500">
          {label}
        </span>
      )}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label ? `${label} waveform` : 'Audio waveform'}
        style={{ width: '100%', height }}
      />
    </div>
  );
}
