import { Clock, ChevronRight } from 'lucide-react';
import { GeneratedGameInfo } from '../types/game';

interface GameGalleryProps {
  games: GeneratedGameInfo[];
  onSelect: (game: GeneratedGameInfo) => void;
  currentGameId?: string;
}

export function GameGallery({ games, onSelect, currentGameId }: GameGalleryProps) {
  if (games.length === 0) return null;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center gap-2">
        <Clock className="h-4 w-4 text-slate-500" />
        <h3 className="text-sm font-medium text-slate-400">Recently Generated</h3>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {games.map(game => (
          <button
            key={game.id}
            onClick={() => onSelect(game)}
            className={`group flex items-start gap-3 rounded-xl p-4 text-left transition-all ring-1 ${
              game.id === currentGameId
                ? 'bg-purple-500/10 ring-purple-500/30'
                : 'bg-slate-800/30 ring-white/5 hover:bg-slate-800/50 hover:ring-white/10'
            }`}
          >
            <span className="mt-0.5 text-xl">{game.gameEmoji}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-white">{game.gameLabel}</span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-500 transition-transform group-hover:translate-x-0.5" />
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500">{game.prompt}</p>
              <div className="mt-2 flex items-center gap-2">
                <div
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-white/10"
                  style={{ backgroundColor: game.params.primaryColor }}
                />
                <span className="text-xs text-slate-500 capitalize">{game.params.theme}</span>
                <span className="text-xs text-slate-600">|</span>
                <span className="text-xs text-slate-500">
                  {Math.round(game.confidence * 100)}% match
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
