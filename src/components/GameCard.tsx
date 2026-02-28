import React from 'react';
import { Link } from 'react-router-dom';
import { Play, Brain, Zap } from 'lucide-react';
import { GameConfig } from '../types/game';

interface GameCardProps {
  config: GameConfig;
}

export const GameCard: React.FC<GameCardProps> = ({ config }) => {
  return (
    <div className="group relative bg-gray-900/50 backdrop-blur border border-white/5 rounded-2xl overflow-hidden hover:border-white/10 transition-all duration-300 hover:shadow-2xl hover:shadow-violet-500/5 hover:-translate-y-1">
      <div
        className="h-48 flex items-center justify-center text-7xl relative overflow-hidden"
        style={{
          background: `linear-gradient(135deg, ${config.colors.background}, ${config.colors.primary}22)`,
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-gray-900/80" />
        <span className="relative z-10 group-hover:scale-110 transition-transform duration-300 drop-shadow-2xl">
          {config.thumbnail}
        </span>
        <div
          className="absolute top-3 right-3 w-2 h-2 rounded-full animate-pulse"
          style={{ backgroundColor: config.colors.primary }}
        />
      </div>
      <div className="p-5">
        <h3 className="text-lg font-bold text-white mb-1">{config.name}</h3>
        <p className="text-gray-400 text-sm mb-4 line-clamp-2">{config.description}</p>
        <div className="flex items-center gap-3 mb-4 text-xs">
          <span className="flex items-center gap-1 text-violet-400">
            <Brain className="w-3.5 h-3.5" />
            AI Lv.{config.aiDifficulty}
          </span>
          <span className="flex items-center gap-1 text-cyan-400">
            <Zap className="w-3.5 h-3.5" />
            Speed {config.speed}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/5 text-gray-300 capitalize">
            {config.type}
          </span>
        </div>
        <Link
          to={`/play/${config.id}`}
          state={{ config }}
          className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all duration-200"
          style={{
            background: `linear-gradient(135deg, ${config.colors.primary}, ${config.colors.accent})`,
          }}
        >
          <Play className="w-4 h-4" />
          Play Now
        </Link>
      </div>
    </div>
  );
};
