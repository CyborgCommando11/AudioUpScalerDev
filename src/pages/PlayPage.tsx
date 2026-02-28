import { useState } from 'react';
import { Shuffle, ArrowLeft, RotateCw, Dna } from 'lucide-react';
import { type GameGenome, GAME_TYPE_LABELS, GAME_TYPE_ICONS, GENE_KEYS, GENE_LABELS } from '../ai/genome';
import { GameCanvas } from '../components/GameCanvas';
import { GameGenerator } from '../ai/generator';

interface PlayPageProps {
  game: GameGenome | null;
  generator: GameGenerator;
  onMutate: (genome: GameGenome) => void;
  onNavigate: (path: string) => void;
}

export function PlayPage({ game, generator, onMutate, onNavigate }: PlayPageProps) {
  const [score, setScore] = useState(0);
  const [showGenome, setShowGenome] = useState(false);
  const [currentGame, setCurrentGame] = useState(game);

  if (!currentGame) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-20 text-center">
        <div className="text-6xl mb-6">🎮</div>
        <h2 className="text-2xl font-bold mb-4">No Game Selected</h2>
        <p className="text-slate-400 mb-8">Generate a game first to start playing</p>
        <button
          onClick={() => onNavigate('#/generate')}
          className="px-6 py-3 bg-purple-600 rounded-xl font-bold hover:bg-purple-500 transition-colors"
        >
          Generate a Game
        </button>
      </div>
    );
  }

  function handleMutate() {
    if (!currentGame) return;
    const mutated = generator.mutateGame(currentGame);
    setCurrentGame(mutated);
    onMutate(mutated);
    setScore(0);
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={() => onNavigate('#/gallery')}
          className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Gallery
        </button>

        <div className="flex items-center gap-3">
          <span className="text-2xl">{GAME_TYPE_ICONS[currentGame.type]}</span>
          <div>
            <h1 className="font-bold">{currentGame.name}</h1>
            <p className="text-xs text-slate-500">
              {GAME_TYPE_LABELS[currentGame.type]} &middot; Gen {currentGame.generation} &middot;{' '}
              {(currentGame.fitness * 100).toFixed(1)}% fit
            </p>
          </div>
        </div>

        <div className="text-right">
          <div className="text-sm text-slate-400">Score</div>
          <div className="text-2xl font-bold font-mono text-purple-400">{score}</div>
        </div>
      </div>

      <div className="flex justify-center mb-6">
        <GameCanvas
          genome={currentGame}
          width={800}
          height={500}
          onScoreChange={setScore}
        />
      </div>

      <div className="flex flex-wrap gap-3 justify-center mb-8">
        <button
          onClick={handleMutate}
          className="px-5 py-2.5 bg-purple-600/20 border border-purple-500/30 rounded-lg font-medium text-sm text-purple-300 hover:bg-purple-600/30 transition-colors flex items-center gap-2"
        >
          <Shuffle className="w-4 h-4" /> Mutate
        </button>
        <button
          onClick={() => setCurrentGame({ ...currentGame, id: currentGame.id + '_r' })}
          className="px-5 py-2.5 bg-slate-800 border border-slate-700 rounded-lg font-medium text-sm hover:bg-slate-700 transition-colors flex items-center gap-2"
        >
          <RotateCw className="w-4 h-4" /> Restart
        </button>
        <button
          onClick={() => setShowGenome(!showGenome)}
          className="px-5 py-2.5 bg-slate-800 border border-slate-700 rounded-lg font-medium text-sm hover:bg-slate-700 transition-colors flex items-center gap-2"
        >
          <Dna className="w-4 h-4" /> {showGenome ? 'Hide' : 'Show'} DNA
        </button>
        <button
          onClick={() => onNavigate('#/generate')}
          className="px-5 py-2.5 bg-slate-800 border border-slate-700 rounded-lg font-medium text-sm hover:bg-slate-700 transition-colors"
        >
          New Game
        </button>
      </div>

      {showGenome && (
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6 animate-slide-up max-w-2xl mx-auto">
          <h3 className="font-bold text-sm text-slate-300 mb-4 flex items-center gap-2">
            <Dna className="w-4 h-4 text-purple-400" /> Game Genome
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {GENE_KEYS.map(key => (
              <div key={key} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">{GENE_LABELS[key]}</span>
                  <span className="text-slate-400 font-mono">{(currentGame.genes[key] * 100).toFixed(0)}%</span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-purple-500/70 rounded-full"
                    style={{ width: `${currentGame.genes[key] * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
