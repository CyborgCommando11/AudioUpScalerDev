import { Cpu, Dna, Zap, Gamepad2, Play, ChevronRight } from 'lucide-react';
import { GAME_TYPES, GAME_TYPE_LABELS, GAME_TYPE_DESCRIPTIONS, GAME_TYPE_ICONS } from '../ai/genome';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

const FEATURES = [
  {
    icon: Dna,
    title: 'Game DNA',
    desc: 'Each game has a unique genome with 14 genes controlling every aspect from speed to visual style',
  },
  {
    icon: Cpu,
    title: 'Neural Scoring',
    desc: 'A neural network evaluates game quality based on balance, fun factor, and visual appeal',
  },
  {
    icon: Zap,
    title: 'Evolution',
    desc: 'Genetic algorithms evolve populations of games, selecting and breeding the fittest ones',
  },
  {
    icon: Gamepad2,
    title: 'Instant Play',
    desc: 'Generated games are instantly playable in your browser on HTML5 Canvas',
  },
];

export function HomePage({ onNavigate }: HomePageProps) {
  return (
    <div className="min-h-screen">
      <section className="relative overflow-hidden py-24 px-4">
        <div className="absolute inset-0 bg-gradient-to-br from-purple-900/30 via-slate-950 to-cyan-900/20" />

        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {Array.from({ length: 20 }).map((_, i) => (
            <div
              key={i}
              className="absolute w-1 h-1 bg-purple-400/20 rounded-full"
              style={{
                left: `${(i * 37) % 100}%`,
                top: `${(i * 53) % 100}%`,
                animation: `float ${3 + (i % 3)}s ease-in-out infinite`,
                animationDelay: `${i * 0.2}s`,
              }}
            />
          ))}
        </div>

        <div className="relative max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-purple-500/10 border border-purple-500/20 rounded-full text-purple-300 text-sm mb-8">
            <Dna className="w-4 h-4" />
            Powered by Genetic Algorithms & Neural Networks
          </div>

          <h1 className="text-6xl md:text-8xl font-black mb-6 leading-tight">
            <span className="bg-gradient-to-r from-purple-400 via-pink-400 to-cyan-400 bg-clip-text text-transparent">
              GameForge
            </span>
            <br />
            <span className="text-white/90">AI</span>
          </h1>

          <p className="text-xl md:text-2xl text-slate-400 mb-10 max-w-2xl mx-auto leading-relaxed">
            Watch artificial intelligence evolve unique, playable JavaScript games
            in real-time using machine learning techniques.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={() => onNavigate('#/generate')}
              className="px-8 py-4 bg-gradient-to-r from-purple-600 to-pink-600 rounded-xl text-lg font-bold hover:from-purple-500 hover:to-pink-500 transition-all shadow-lg shadow-purple-500/25 flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5" /> Generate a Game
            </button>
            <button
              onClick={() => onNavigate('#/lab')}
              className="px-8 py-4 bg-slate-800/80 border border-slate-700 rounded-xl text-lg font-bold hover:bg-slate-700/80 transition-all flex items-center justify-center gap-2"
            >
              <Dna className="w-5 h-5 text-purple-400" /> AI Evolution Lab
            </button>
          </div>
        </div>
      </section>

      <section className="py-20 px-4 max-w-6xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-4">How It Works</h2>
        <p className="text-slate-400 text-center mb-12 max-w-lg mx-auto">
          Machine learning algorithms generate, evaluate, and evolve game configurations
        </p>
        <div className="grid md:grid-cols-4 gap-6">
          {FEATURES.map((feat, i) => {
            const Icon = feat.icon;
            return (
              <div
                key={i}
                className="bg-slate-900/50 border border-slate-800 rounded-xl p-6 hover:border-purple-500/40 transition-all animate-slide-up"
                style={{ animationDelay: `${i * 100}ms` }}
              >
                <Icon className="w-10 h-10 text-purple-400 mb-4" />
                <h3 className="text-lg font-bold mb-2">{feat.title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="py-20 px-4 max-w-6xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-4">4 Game Types</h2>
        <p className="text-slate-400 text-center mb-12">
          Each type produces infinitely unique variations through AI evolution
        </p>
        <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-6">
          {GAME_TYPES.map(type => (
            <button
              key={type}
              onClick={() => onNavigate('#/generate')}
              className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center hover:border-purple-500/40 hover:bg-slate-900/80 transition-all group"
            >
              <div className="text-5xl mb-4 group-hover:scale-110 transition-transform inline-block">
                {GAME_TYPE_ICONS[type]}
              </div>
              <h3 className="text-xl font-bold mb-1">{GAME_TYPE_LABELS[type]}</h3>
              <p className="text-slate-500 text-xs mb-3">{GAME_TYPE_DESCRIPTIONS[type]}</p>
              <span className="text-purple-400 text-sm flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                Generate <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-800/50 py-8 px-4 text-center text-sm text-slate-600">
        GameForge AI &middot; Genetic Algorithms &middot; Neural Networks &middot; HTML5 Canvas
      </footer>
    </div>
  );
}
