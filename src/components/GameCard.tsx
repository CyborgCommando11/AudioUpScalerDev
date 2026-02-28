import { type GameGenome, GAME_TYPE_LABELS, GAME_TYPE_ICONS } from '../ai/genome';
import { Play, Dna } from 'lucide-react';

interface GameCardProps {
  genome: GameGenome;
  onPlay: (genome: GameGenome) => void;
  compact?: boolean;
}

export function GameCard({ genome, onPlay, compact }: GameCardProps) {
  const hue = Math.floor(genome.genes.colorHue * 360);
  const fitness = Math.round(genome.fitness * 100);

  if (compact) {
    return (
      <button
        onClick={() => onPlay(genome)}
        className="flex items-center gap-3 w-full p-3 bg-slate-900/50 border border-slate-800 rounded-lg hover:border-purple-500/40 transition-all text-left group"
      >
        <span className="text-2xl">{GAME_TYPE_ICONS[genome.type]}</span>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm truncate">{genome.name}</div>
          <div className="text-xs text-slate-500">{GAME_TYPE_LABELS[genome.type]}</div>
        </div>
        <div className="text-xs font-mono text-purple-400">{fitness}%</div>
        <Play className="w-4 h-4 text-slate-500 group-hover:text-purple-400 transition-colors" />
      </button>
    );
  }

  return (
    <div
      className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden hover:border-purple-500/40 transition-all group cursor-pointer"
      onClick={() => onPlay(genome)}
    >
      <div
        className="h-32 flex items-center justify-center relative overflow-hidden"
        style={{ background: `linear-gradient(135deg, hsl(${hue}, 40%, 15%), hsl(${(hue + 60) % 360}, 40%, 10%))` }}
      >
        <span className="text-5xl group-hover:scale-110 transition-transform">
          {GAME_TYPE_ICONS[genome.type]}
        </span>
        <div className="absolute top-2 right-2 bg-black/40 backdrop-blur-sm rounded-full px-2 py-0.5 text-xs font-mono">
          Gen {genome.generation}
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-sm">{genome.name}</h3>
          <span className="text-xs text-slate-500">{GAME_TYPE_LABELS[genome.type]}</span>
        </div>

        <div className="flex items-center gap-2 mb-3">
          <Dna className="w-3 h-3 text-purple-400" />
          <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${fitness}%`,
                background: `linear-gradient(90deg, hsl(${hue}, 60%, 50%), hsl(${(hue + 40) % 360}, 60%, 50%))`,
              }}
            />
          </div>
          <span className="text-xs font-mono text-purple-400">{fitness}%</span>
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); onPlay(genome); }}
          className="w-full flex items-center justify-center gap-2 py-2 bg-purple-600/20 border border-purple-500/30 rounded-lg text-purple-300 text-sm font-medium hover:bg-purple-600/30 transition-colors"
        >
          <Play className="w-4 h-4" /> Play
        </button>
      </div>
    </div>
  );
}
