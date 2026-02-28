import { Play, Trash2, Calendar, Tag } from "lucide-react";
import type { Game } from "../types/game";

interface Props {
  games: Game[];
  onPlay: (game: Game) => void;
  onDelete: (id: string) => void;
}

export function GameGallery({ games, onPlay, onDelete }: Props) {
  if (games.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="w-16 h-16 rounded-2xl bg-slate-800/50 border border-slate-700/30 flex items-center justify-center mx-auto mb-4">
          <Play className="w-8 h-8 text-slate-600" />
        </div>
        <h3 className="text-lg font-semibold text-slate-400 mb-1">
          No games yet
        </h3>
        <p className="text-sm text-slate-600">
          Generate your first game to see it here!
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-white">Game Gallery</h2>
        <span className="text-sm text-slate-500">
          {games.length} game{games.length !== 1 ? "s" : ""} created
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {games.map((game) => (
          <div
            key={game.id}
            className="group bg-slate-900/60 border border-slate-800/60 rounded-xl overflow-hidden hover:border-slate-700/60 transition-all hover:shadow-xl hover:shadow-black/20"
          >
            {/* Preview Thumbnail */}
            <div
              className="relative h-40 bg-gradient-to-br from-slate-800 to-slate-900 flex items-center justify-center cursor-pointer"
              onClick={() => onPlay(game)}
            >
              <div className="absolute inset-0 bg-gradient-to-br from-blue-600/5 to-violet-600/5" />
              <div className="text-center z-10">
                <div className="w-14 h-14 rounded-2xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
                  <Play className="w-7 h-7 text-blue-400 ml-0.5" />
                </div>
                <span className="text-xs text-slate-500 group-hover:text-slate-400 transition-colors">
                  Click to play
                </span>
              </div>
            </div>

            {/* Info */}
            <div className="p-4">
              <h3 className="font-semibold text-white text-base mb-1 truncate">
                {game.title}
              </h3>
              <p className="text-xs text-slate-500 mb-3 line-clamp-2 leading-relaxed">
                {game.description}
              </p>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-xs text-slate-600">
                  <span className="flex items-center gap-1">
                    <Tag className="w-3 h-3" />
                    {game.style}
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {new Date(game.createdAt).toLocaleDateString()}
                  </span>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(game.id);
                  }}
                  className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 transition-all"
                  title="Delete game"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
