import { Sparkles } from 'lucide-react';
import { type GameGenome } from '../ai/genome';
import { GameCard } from '../components/GameCard';

interface GalleryPageProps {
  games: GameGenome[];
  onPlay: (genome: GameGenome) => void;
  onNavigate: (path: string) => void;
}

export function GalleryPage({ games, onPlay, onNavigate }: GalleryPageProps) {
  if (games.length === 0) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-20 text-center">
        <div className="text-6xl mb-6">🎨</div>
        <h2 className="text-2xl font-bold mb-4">No Games Yet</h2>
        <p className="text-slate-400 mb-8">Generate your first AI game to see it here</p>
        <button
          onClick={() => onNavigate('#/generate')}
          className="px-6 py-3 bg-purple-600 rounded-xl font-bold hover:bg-purple-500 transition-colors inline-flex items-center gap-2"
        >
          <Sparkles className="w-5 h-5" /> Generate a Game
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-black mb-3">
          <span className="bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent">
            Game Gallery
          </span>
        </h1>
        <p className="text-slate-400">{games.length} AI-generated games</p>
      </div>

      <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {games.map(game => (
          <GameCard key={game.id} genome={game} onPlay={onPlay} />
        ))}
      </div>

      <div className="text-center mt-12">
        <button
          onClick={() => onNavigate('#/generate')}
          className="px-6 py-3 bg-purple-600/20 border border-purple-500/30 rounded-xl font-bold text-purple-300 hover:bg-purple-600/30 transition-colors inline-flex items-center gap-2"
        >
          <Sparkles className="w-5 h-5" /> Generate More
        </button>
      </div>
    </div>
  );
}
