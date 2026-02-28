import React from 'react';
import { useLocation, useParams, Link } from 'react-router-dom';
import { GameCanvas } from '../components/GameCanvas';
import { GAME_TEMPLATES, GameConfig } from '../types/game';
import { ArrowLeft, Brain } from 'lucide-react';

const templateGames: GameConfig[] = GAME_TEMPLATES.map((t, i) => ({ ...t, id: `template-${i}` }));

export const GamePlayerPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();

  const config: GameConfig | undefined =
    (location.state as { config?: GameConfig } | null)?.config ||
    templateGames.find((g) => g.id === id) ||
    (() => {
      try {
        const saved: GameConfig[] = JSON.parse(localStorage.getItem('neuralplay-games') || '[]');
        return saved.find((g) => g.id === id);
      } catch {
        return undefined;
      }
    })();

  if (!config) {
    return (
      <div className="min-h-screen pt-24 flex flex-col items-center justify-center text-center px-4">
        <h1 className="text-2xl font-bold text-white mb-4">Game Not Found</h1>
        <p className="text-gray-400 mb-6">This game doesn't exist or has been removed.</p>
        <Link
          to="/gallery"
          className="text-violet-400 hover:text-violet-300 font-medium"
        >
          ← Back to Gallery
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-24 pb-16 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Link
            to="/gallery"
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Gallery
          </Link>
          <span className="text-gray-600">/</span>
          <span className="text-white font-medium">{config.name}</span>
        </div>

        <div className="flex flex-col lg:flex-row gap-8">
          <div className="flex-1 flex flex-col items-center">
            <GameCanvas config={config} />
          </div>

          <div className="lg:w-64 space-y-4">
            <div className="bg-gray-900/50 border border-white/5 rounded-2xl p-5">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-3xl">{config.thumbnail}</span>
                <div>
                  <h2 className="text-white font-bold">{config.name}</h2>
                  <span className="text-gray-500 text-xs capitalize">{config.type}</span>
                </div>
              </div>
              <p className="text-gray-400 text-sm mb-4">{config.description}</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Difficulty</span>
                  <span className="text-white font-medium">{config.difficulty}/10</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Speed</span>
                  <span className="text-white font-medium">{config.speed}/10</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">AI Level</span>
                  <span className="text-white font-medium">{config.aiDifficulty}/10</span>
                </div>
              </div>
            </div>

            {config.aiEnabled && (
              <div className="bg-violet-500/5 border border-violet-500/10 rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Brain className="w-4 h-4 text-violet-400" />
                  <h3 className="text-violet-300 font-semibold text-sm">AI Info</h3>
                </div>
                <p className="text-gray-400 text-xs leading-relaxed">
                  This game features a TensorFlow.js neural network that learns during gameplay.
                  The AI adapts to your strategy, becoming more challenging over time.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
