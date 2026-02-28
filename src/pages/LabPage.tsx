import { useState, useEffect, useRef } from 'react';
import { Play, Pause, SkipForward, RotateCw, Dna, FlaskConical } from 'lucide-react';
import { type GameGenome, type GameType, GAME_TYPES, GAME_TYPE_LABELS, GAME_TYPE_ICONS, GENE_KEYS, GENE_LABELS } from '../ai/genome';
import { GeneticAlgorithm, type EvolutionStats } from '../ai/genetic';

interface LabPageProps {
  onPlay: (genome: GameGenome) => void;
  onNavigate: (path: string) => void;
}

export function LabPage({ onPlay, onNavigate }: LabPageProps) {
  const [gameType, setGameType] = useState<GameType>('platformer');
  const [ga, setGa] = useState<GeneticAlgorithm | null>(null);
  const [population, setPopulation] = useState<GameGenome[]>([]);
  const [stats, setStats] = useState<EvolutionStats[]>([]);
  const [running, setRunning] = useState(false);
  const [selectedGenome, setSelectedGenome] = useState<GameGenome | null>(null);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, []);

  function initGA() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setRunning(false);
    const newGA = new GeneticAlgorithm(30, gameType);
    setGa(newGA);
    setPopulation([...newGA.population]);
    setStats([]);
    setSelectedGenome(newGA.getBest());
  }

  function step() {
    if (!ga) return;
    ga.evolve();
    setPopulation([...ga.population]);
    setStats([...ga.history]);
    setSelectedGenome(ga.getBest());
  }

  function toggleRun() {
    if (running) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      setRunning(false);
    } else {
      if (!ga) initGA();
      setRunning(true);
      intervalRef.current = window.setInterval(() => {
        if (!ga) return;
        ga.evolve();
        setPopulation([...ga.population]);
        setStats([...ga.history]);
        setSelectedGenome(ga.getBest());
      }, 200);
    }
  }

  function playBest() {
    if (selectedGenome) {
      onPlay(selectedGenome);
      onNavigate('#/play/' + selectedGenome.id);
    }
  }

  const lastStats = stats.length > 0 ? stats[stats.length - 1] : null;

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <div className="text-center mb-10">
        <h1 className="text-4xl font-black mb-3">
          <span className="bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
            AI Evolution Lab
          </span>
        </h1>
        <p className="text-slate-400">Watch genetic algorithms evolve game populations in real-time</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-sm text-slate-300 flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-cyan-400" /> Controls
              </h2>
              <div className="flex gap-2">
                {GAME_TYPES.map(type => (
                  <button
                    key={type}
                    onClick={() => { setGameType(type); }}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                      gameType === type
                        ? 'bg-purple-600/30 text-purple-300 border border-purple-500/30'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {GAME_TYPE_ICONS[type]} {GAME_TYPE_LABELS[type]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={initGA} className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm font-medium hover:bg-slate-700 transition-colors flex items-center gap-2">
                <RotateCw className="w-4 h-4" /> Init
              </button>
              <button onClick={step} disabled={!ga} className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm font-medium hover:bg-slate-700 transition-colors disabled:opacity-40 flex items-center gap-2">
                <SkipForward className="w-4 h-4" /> Step
              </button>
              <button onClick={toggleRun} className="px-4 py-2 bg-purple-600/20 border border-purple-500/30 rounded-lg text-sm font-medium text-purple-300 hover:bg-purple-600/30 transition-colors flex items-center gap-2">
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {running ? 'Pause' : 'Run'}
              </button>
              {selectedGenome && (
                <button onClick={playBest} className="px-4 py-2 bg-green-600/20 border border-green-500/30 rounded-lg text-sm font-medium text-green-300 hover:bg-green-600/30 transition-colors flex items-center gap-2 ml-auto">
                  <Play className="w-4 h-4" /> Play Best
                </button>
              )}
            </div>
          </div>

          {population.length > 0 && (
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-5">
              <h2 className="font-bold text-sm text-slate-300 mb-3">
                Population ({population.length}) &middot; Generation {ga?.generationNum ?? 0}
              </h2>
              <div className="grid grid-cols-6 sm:grid-cols-10 gap-2">
                {population.map((genome, i) => {
                  const h = Math.floor(genome.genes.colorHue * 360);
                  const brightness = 30 + genome.fitness * 50;
                  return (
                    <button
                      key={genome.id + i}
                      onClick={() => setSelectedGenome(genome)}
                      className={`aspect-square rounded-lg border transition-all ${
                        selectedGenome?.id === genome.id
                          ? 'border-white ring-2 ring-purple-400 scale-110'
                          : 'border-slate-700/50 hover:border-slate-600'
                      }`}
                      style={{ backgroundColor: `hsl(${h}, 50%, ${brightness}%)` }}
                      title={`${genome.name} - ${(genome.fitness * 100).toFixed(1)}%`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {stats.length > 0 && (
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-5">
              <h2 className="font-bold text-sm text-slate-300 mb-3">Fitness History</h2>
              <div className="flex items-end gap-0.5 h-28">
                {stats.slice(-60).map((s, i) => (
                  <div key={i} className="flex-1 flex flex-col-reverse gap-0.5">
                    <div
                      className="bg-purple-500/50 rounded-sm"
                      style={{ height: `${s.avgFitness * 100}%` }}
                    />
                    <div
                      className="bg-purple-400 rounded-sm"
                      style={{ height: `${(s.bestFitness - s.avgFitness) * 100}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-xs text-slate-600 mt-2">
                <span>Gen {stats.length > 60 ? stats.length - 60 : 1}</span>
                <span className="text-purple-400">Best</span>
                <span className="text-purple-400/50">Average</span>
                <span>Gen {stats.length}</span>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {lastStats && (
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-5">
              <h2 className="font-bold text-sm text-slate-300 mb-3">Statistics</h2>
              <div className="space-y-3">
                {[
                  { label: 'Generation', value: lastStats.generation.toString() },
                  { label: 'Best Fitness', value: (lastStats.bestFitness * 100).toFixed(1) + '%' },
                  { label: 'Avg Fitness', value: (lastStats.avgFitness * 100).toFixed(1) + '%' },
                  { label: 'Worst Fitness', value: (lastStats.worstFitness * 100).toFixed(1) + '%' },
                  { label: 'Diversity', value: lastStats.diversity.toFixed(3) },
                ].map(item => (
                  <div key={item.label} className="flex justify-between text-sm">
                    <span className="text-slate-500">{item.label}</span>
                    <span className="font-mono text-slate-300">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedGenome && (
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-5">
              <h2 className="font-bold text-sm text-slate-300 mb-3 flex items-center gap-2">
                <Dna className="w-4 h-4 text-purple-400" /> Selected Genome
              </h2>
              <div className="mb-3">
                <div className="text-lg font-bold">{selectedGenome.name}</div>
                <div className="text-xs text-slate-500">
                  {GAME_TYPE_LABELS[selectedGenome.type]} &middot; Gen {selectedGenome.generation}
                </div>
                <div className="text-sm text-purple-400 font-mono mt-1">
                  {(selectedGenome.fitness * 100).toFixed(1)}% fitness
                </div>
              </div>
              <div className="space-y-2">
                {GENE_KEYS.map(key => (
                  <div key={key} className="space-y-0.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-600">{GENE_LABELS[key]}</span>
                      <span className="text-slate-500 font-mono">{(selectedGenome.genes[key] * 100).toFixed(0)}</span>
                    </div>
                    <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-purple-500/60 rounded-full" style={{ width: `${selectedGenome.genes[key] * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <button
                onClick={playBest}
                className="w-full mt-4 py-2 bg-green-600/20 border border-green-500/30 rounded-lg text-sm font-medium text-green-300 hover:bg-green-600/30 transition-colors flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4" /> Play This Game
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
