import { useState, useEffect, useRef } from 'react';
import { Sparkles, Play, Dna, Zap, RotateCw } from 'lucide-react';
import { type GameGenome, type GameType, GAME_TYPES, GAME_TYPE_LABELS, GAME_TYPE_ICONS, GENE_KEYS, GENE_LABELS } from '../ai/genome';
import { type EvolutionStats } from '../ai/genetic';
import { GameGenerator } from '../ai/generator';

interface GeneratorPageProps {
  generator: GameGenerator;
  onGameGenerated: (genome: GameGenome) => void;
  onNavigate: (path: string) => void;
}

export function GeneratorPage({ generator, onGameGenerated, onNavigate }: GeneratorPageProps) {
  const [selectedType, setSelectedType] = useState<GameType>('platformer');
  const [mode, setMode] = useState<'idle' | 'evolving' | 'done'>('idle');
  const [generationCount, setGenerationCount] = useState(0);
  const [bestGenome, setBestGenome] = useState<GameGenome | null>(null);
  const [stats, setStats] = useState<EvolutionStats[]>([]);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  function startEvolution() {
    setMode('evolving');
    setGenerationCount(0);
    setStats([]);
    setBestGenome(null);

    generator.startEvolution(selectedType, 24);

    const maxGenerations = 30;
    let gen = 0;

    intervalRef.current = window.setInterval(() => {
      const result = generator.evolveStep();
      if (result) {
        gen++;
        setGenerationCount(gen);
        setBestGenome(result.best);
        setStats(prev => [...prev, result.stats]);
      }

      if (gen >= maxGenerations) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setMode('done');
      }
    }, 120);
  }

  function quickGenerate() {
    const genome = generator.quickGenerate(selectedType);
    setBestGenome(genome);
    setMode('done');
    setGenerationCount(0);
  }

  function handlePlay() {
    if (bestGenome) {
      onGameGenerated(bestGenome);
      onNavigate('#/play/' + bestGenome.id);
    }
  }

  function handleReset() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setMode('idle');
    setBestGenome(null);
    setGenerationCount(0);
    setStats([]);
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-black mb-3">
          <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
            AI Game Generator
          </span>
        </h1>
        <p className="text-slate-400">Select a game type and let AI evolve the perfect game</p>
      </div>

      {mode === 'idle' && (
        <div className="animate-slide-up">
          <h2 className="text-lg font-bold mb-4 text-center">Choose Game Type</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            {GAME_TYPES.map(type => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`p-6 rounded-xl border text-center transition-all ${
                  selectedType === type
                    ? 'bg-purple-600/20 border-purple-500/50 text-white'
                    : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="text-4xl mb-2">{GAME_TYPE_ICONS[type]}</div>
                <div className="font-bold text-sm">{GAME_TYPE_LABELS[type]}</div>
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={startEvolution}
              className="px-8 py-4 bg-gradient-to-r from-purple-600 to-pink-600 rounded-xl text-lg font-bold hover:from-purple-500 hover:to-pink-500 transition-all shadow-lg shadow-purple-500/25 flex items-center justify-center gap-2"
            >
              <Dna className="w-5 h-5" /> Evolve with AI
            </button>
            <button
              onClick={quickGenerate}
              className="px-8 py-4 bg-slate-800 border border-slate-700 rounded-xl text-lg font-bold hover:bg-slate-700 transition-all flex items-center justify-center gap-2"
            >
              <Zap className="w-5 h-5 text-yellow-400" /> Quick Generate
            </button>
          </div>
        </div>
      )}

      {mode === 'evolving' && (
        <div className="space-y-8 animate-slide-up">
          <div className="text-center">
            <Sparkles className="w-12 h-12 text-purple-400 mx-auto mb-4 animate-pulse" />
            <h2 className="text-2xl font-bold mb-2">Evolving {GAME_TYPE_LABELS[selectedType]}...</h2>
            <p className="text-slate-400">Generation {generationCount} / 30</p>
          </div>

          <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
            <div className="flex justify-between text-sm text-slate-400 mb-2">
              <span>Evolution Progress</span>
              <span>{Math.round((generationCount / 30) * 100)}%</span>
            </div>
            <div className="h-3 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-600 to-pink-500 rounded-full transition-all duration-200"
                style={{ width: `${(generationCount / 30) * 100}%` }}
              />
            </div>
          </div>

          {stats.length > 0 && (
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
              <h3 className="font-bold mb-4 text-sm text-slate-300">Fitness Over Generations</h3>
              <div className="flex items-end gap-1 h-24">
                {stats.map((s, i) => (
                  <div
                    key={i}
                    className="flex-1 bg-gradient-to-t from-purple-600 to-pink-500 rounded-t opacity-80 hover:opacity-100 transition-opacity"
                    style={{ height: `${s.bestFitness * 100}%` }}
                    title={`Gen ${s.generation}: ${(s.bestFitness * 100).toFixed(1)}%`}
                  />
                ))}
              </div>
              <div className="flex justify-between text-xs text-slate-600 mt-2">
                <span>Gen 1</span>
                <span>Gen {stats.length}</span>
              </div>
            </div>
          )}

          {bestGenome && (
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-sm text-slate-300">Current Best</h3>
                <span className="text-purple-400 font-mono text-sm">
                  {(bestGenome.fitness * 100).toFixed(1)}% fitness
                </span>
              </div>
              <p className="text-lg font-bold">{bestGenome.name}</p>
            </div>
          )}
        </div>
      )}

      {mode === 'done' && bestGenome && (
        <div className="space-y-8 animate-slide-up">
          <div className="text-center">
            <div className="text-6xl mb-4">{GAME_TYPE_ICONS[bestGenome.type]}</div>
            <h2 className="text-3xl font-black mb-2">{bestGenome.name}</h2>
            <p className="text-slate-400">
              {GAME_TYPE_LABELS[bestGenome.type]} &middot; Generation {bestGenome.generation} &middot;{' '}
              <span className="text-purple-400">{(bestGenome.fitness * 100).toFixed(1)}% fitness</span>
            </p>
          </div>

          <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
            <h3 className="font-bold text-sm text-slate-300 mb-4">Game Genome</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {GENE_KEYS.map(key => (
                <div key={key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">{GENE_LABELS[key]}</span>
                    <span className="text-slate-400 font-mono">{(bestGenome.genes[key] * 100).toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-purple-500/70 rounded-full"
                      style={{ width: `${bestGenome.genes[key] * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={handlePlay}
              className="px-8 py-4 bg-gradient-to-r from-green-600 to-emerald-600 rounded-xl text-lg font-bold hover:from-green-500 hover:to-emerald-500 transition-all shadow-lg shadow-green-500/25 flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5" /> Play Game
            </button>
            <button
              onClick={handleReset}
              className="px-8 py-4 bg-slate-800 border border-slate-700 rounded-xl text-lg font-bold hover:bg-slate-700 transition-all flex items-center justify-center gap-2"
            >
              <RotateCw className="w-5 h-5" /> Generate Another
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
