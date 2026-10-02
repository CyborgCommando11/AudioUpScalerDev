import { Cpu, Loader2, ServerCrash, Wifi, WifiOff } from 'lucide-react';
import { EngineInfo } from '../audio/engine';

interface EngineBadgeProps {
  info: EngineInfo;
}

export function EngineBadge({ info }: EngineBadgeProps) {
  if (info.state === 'loading') {
    return (
      <span className="chip border-sky-400/30 bg-sky-400/10 text-sky-200">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading FFmpeg core
      </span>
    );
  }

  if (info.state === 'error') {
    return (
      <span
        className="chip border-rose-400/30 bg-rose-400/10 text-rose-200"
        title={info.error ?? 'Engine failed to load'}
      >
        <ServerCrash className="h-3.5 w-3.5" />
        Engine unavailable
      </span>
    );
  }

  if (info.state === 'ready') {
    return (
      <span
        className="chip border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
        title={
          info.encoders
            ? `${info.encoders.length} encoders detected in this build`
            : 'Encoder capabilities are still being probed'
        }
      >
        {info.source === 'local' ? (
          <WifiOff className="h-3.5 w-3.5" />
        ) : (
          <Wifi className="h-3.5 w-3.5" />
        )}
        FFmpeg ready · {info.source === 'local' ? 'self-hosted core' : 'CDN core'}
      </span>
    );
  }

  return (
    <span className="chip border-white/15 bg-white/5 text-slate-300">
      <Cpu className="h-3.5 w-3.5" />
      Engine idle
    </span>
  );
}
