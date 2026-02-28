import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { GameCard } from '../components/GameCard';
import { GAME_TEMPLATES, GameType, GameConfig } from '../types/game';
import { Wand2, Filter } from 'lucide-react';

const allGames: GameConfig[] = GAME_TEMPLATES.map((t, i) => ({ ...t, id: `template-${i}` }));

const gameTypes: { value: GameType | 'all'; label: string }[] = [
  { value: 'all', label: 'All Games' },
  { value: 'snake', label: 'Snake' },
  { value: 'pong', label: 'Pong' },
  { value: 'space-invaders', label: 'Space Invaders' },
  { value: 'breakout', label: 'Breakout' },
];

export const GalleryPage: React.FC = () => {
  const [filter, setFilter] = useState<GameType | 'all'>('all');
  const [savedGames] = useState<GameConfig[]>(() => {
    try {
      const saved = localStorage.getItem('neuralplay-games');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const allDisplayGames = useMemo(() => [...allGames, ...savedGames], [savedGames]);

  const filteredGames = useMemo(
    () => filter === 'all' ? allDisplayGames : allDisplayGames.filter((g) => g.type === filter),
    [allDisplayGames, filter]
  );

  return (
    <div className="min-h-screen pt-24 pb-16 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-white mb-1">Game Gallery</h1>
            <p className="text-gray-400">
              {filteredGames.length} games available — all featuring ML-powered AI
            </p>
          </div>
          <Link
            to="/builder"
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 text-white font-semibold text-sm hover:scale-105 transition-transform"
          >
            <Wand2 className="w-4 h-4" />
            Create New Game
          </Link>
        </div>

        <div className="flex items-center gap-2 mb-8 overflow-x-auto pb-2">
          <Filter className="w-4 h-4 text-gray-500 flex-shrink-0" />
          {gameTypes.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setFilter(value)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                filter === value
                  ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                  : 'bg-white/5 text-gray-400 border border-transparent hover:text-white hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {filteredGames.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-gray-500 text-lg mb-4">No games found for this filter.</p>
            <Link
              to="/builder"
              className="text-violet-400 hover:text-violet-300 text-sm font-medium"
            >
              Create one with the AI Builder →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredGames.map((game) => (
              <GameCard key={game.id} config={game} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
