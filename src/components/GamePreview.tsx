import { useState } from 'react';
import { ExternalLink, Maximize2, Minimize2, BarChart3, Palette, Gauge } from 'lucide-react';
import { GeneratedGameInfo } from '../types/game';

interface GamePreviewProps {
  game: GeneratedGameInfo;
  apiBase: string;
}

export function GamePreview({ game, apiBase }: GamePreviewProps) {
  const [fullscreen, setFullscreen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const gameUrl = `${apiBase}/api/games/${game.id}/play`;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-2xl">{game.gameEmoji}</span>
          <div>
            <h3 className="text-lg font-semibold text-white">{game.gameLabel}</h3>
            <p className="text-sm text-slate-400">{game.gameDescription}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-green-500/10 px-3 py-1 ring-1 ring-green-500/20">
            <BarChart3 className="h-3.5 w-3.5 text-green-400" />
            <span className="text-xs font-medium text-green-400">
              {Math.round(game.confidence * 100)}% confidence
            </span>
          </div>
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="rounded-lg bg-slate-800 p-2 text-slate-400 ring-1 ring-white/10 transition-colors hover:text-white"
          >
            <Gauge className="h-4 w-4" />
          </button>
          <button
            onClick={() => setFullscreen(!fullscreen)}
            className="rounded-lg bg-slate-800 p-2 text-slate-400 ring-1 ring-white/10 transition-colors hover:text-white"
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <a
            href={gameUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-slate-800 p-2 text-slate-400 ring-1 ring-white/10 transition-colors hover:text-white"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>

      {showDetails && (
        <div className="mb-4 grid grid-cols-2 gap-4 rounded-xl bg-slate-800/50 p-4 ring-1 ring-white/5 sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">Theme</p>
            <p className="text-sm font-medium text-white capitalize">{game.params.theme}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Difficulty</p>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                <div
                  className="h-full rounded-full bg-purple-500"
                  style={{ width: `${game.params.difficulty * 100}%` }}
                />
              </div>
              <span className="text-xs text-slate-400">{Math.round(game.params.difficulty * 100)}%</span>
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-500">Speed</p>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-1.5 flex-1 rounded-full bg-slate-700">
                <div
                  className="h-full rounded-full bg-cyan-500"
                  style={{ width: `${game.params.speed * 100}%` }}
                />
              </div>
              <span className="text-xs text-slate-400">{Math.round(game.params.speed * 100)}%</span>
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-500">Colors</p>
            <div className="mt-1 flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5 text-slate-500" />
              <div
                className="h-4 w-4 rounded-full ring-1 ring-white/20"
                style={{ backgroundColor: game.params.primaryColor }}
              />
              <div
                className="h-4 w-4 rounded-full ring-1 ring-white/20"
                style={{ backgroundColor: game.params.secondaryColor }}
              />
              <div
                className="h-4 w-4 rounded-full ring-1 ring-white/20"
                style={{ backgroundColor: game.params.backgroundColor }}
              />
            </div>
          </div>

          {game.scores && game.scores.length > 0 && (
            <div className="col-span-2 sm:col-span-4">
              <p className="mb-2 text-xs text-slate-500">ML Classification Scores</p>
              <div className="flex flex-wrap gap-2">
                {game.scores.map(s => (
                  <div
                    key={s.type}
                    className={`rounded-full px-2.5 py-0.5 text-xs ring-1 ${
                      s.type === game.gameType
                        ? 'bg-purple-500/20 text-purple-300 ring-purple-500/30'
                        : 'bg-slate-800 text-slate-400 ring-white/5'
                    }`}
                  >
                    {s.label}: {(s.score * 100).toFixed(1)}%
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div
        className={`overflow-hidden rounded-xl ring-1 ring-white/10 transition-all ${
          fullscreen ? 'fixed inset-4 z-50' : 'relative'
        }`}
      >
        {fullscreen && (
          <button
            onClick={() => setFullscreen(false)}
            className="absolute right-3 top-3 z-10 rounded-lg bg-black/80 p-2 text-white ring-1 ring-white/20 hover:bg-black"
          >
            <Minimize2 className="h-4 w-4" />
          </button>
        )}
        <iframe
          src={gameUrl}
          className="h-full w-full border-0"
          style={{ minHeight: fullscreen ? '100%' : '550px' }}
          title={game.gameLabel}
        />
      </div>
    </div>
  );
}
