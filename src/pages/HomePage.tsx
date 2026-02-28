import React from 'react';
import { Link } from 'react-router-dom';
import { Brain, Wand2, Gamepad2, Cpu, Sparkles, ChevronRight, Zap } from 'lucide-react';
import { GameCard } from '../components/GameCard';
import { GAME_TEMPLATES } from '../types/game';

const featuredGames = GAME_TEMPLATES.map((t, i) => ({ ...t, id: `template-${i}` }));

const features = [
  {
    icon: Brain,
    title: 'Neural Network AI',
    description: 'TensorFlow.js-powered opponents that learn from your play style and adapt in real-time.',
    color: 'from-violet-500 to-purple-600',
  },
  {
    icon: Wand2,
    title: 'AI Game Builder',
    description: 'Describe what you want and our ML model generates balanced, fun game configurations instantly.',
    color: 'from-cyan-500 to-blue-600',
  },
  {
    icon: Cpu,
    title: 'Adaptive Difficulty',
    description: 'Machine learning algorithms continuously adjust challenge level to keep you in the flow state.',
    color: 'from-emerald-500 to-green-600',
  },
  {
    icon: Sparkles,
    title: 'Emergent Behavior',
    description: 'Watch AI opponents develop unique strategies and surprise you with creative plays.',
    color: 'from-orange-500 to-red-600',
  },
];

export const HomePage: React.FC = () => {
  return (
    <div className="min-h-screen">
      <section className="relative pt-32 pb-24 px-4 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-violet-950/30 via-transparent to-transparent" />
        <div className="absolute top-20 left-1/4 w-96 h-96 bg-violet-500/10 rounded-full blur-3xl" />
        <div className="absolute top-40 right-1/4 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl" />

        <div className="relative max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300 text-sm mb-8">
            <Zap className="w-4 h-4" />
            Powered by TensorFlow.js Neural Networks
          </div>
          <h1 className="text-5xl sm:text-7xl font-black text-white mb-6 tracking-tight">
            Games Built by{' '}
            <span className="bg-gradient-to-r from-violet-400 via-cyan-400 to-emerald-400 bg-clip-text text-transparent">
              Artificial Intelligence
            </span>
          </h1>
          <p className="text-xl text-gray-400 max-w-2xl mx-auto mb-10">
            Play classic arcade games enhanced with machine learning. AI opponents that learn,
            adapt, and challenge you. Build custom games with our ML-powered game generator.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/gallery"
              className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-gradient-to-r from-violet-500 to-cyan-500 text-white font-bold text-lg hover:scale-105 transition-transform shadow-2xl shadow-violet-500/25"
            >
              <Gamepad2 className="w-5 h-5" />
              Play Games
            </Link>
            <Link
              to="/builder"
              className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-white/5 border border-white/10 text-white font-bold text-lg hover:bg-white/10 transition-colors"
            >
              <Wand2 className="w-5 h-5" />
              AI Builder
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="py-20 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-4">
            Machine Learning Meets Gaming
          </h2>
          <p className="text-gray-400 text-center mb-12 max-w-xl mx-auto">
            Every game features real neural networks running in your browser via TensorFlow.js.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="p-6 rounded-2xl bg-gray-900/30 border border-white/5 hover:border-white/10 transition-all group"
              >
                <div
                  className={`w-12 h-12 rounded-xl bg-gradient-to-br ${feature.color} flex items-center justify-center mb-4 shadow-lg group-hover:scale-110 transition-transform`}
                >
                  <feature.icon className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-white font-bold mb-2">{feature.title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-3xl font-bold text-white">Featured Games</h2>
            <Link
              to="/gallery"
              className="flex items-center gap-1 text-violet-400 hover:text-violet-300 text-sm font-medium transition-colors"
            >
              View All <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featuredGames.map((game) => (
              <GameCard key={game.id} config={game} />
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-white mb-4">How It Works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-12">
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/20 to-violet-500/5 border border-violet-500/20 flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-violet-400">1</span>
              </div>
              <h3 className="text-white font-bold mb-2">Choose or Build</h3>
              <p className="text-gray-400 text-sm">Pick a game from the gallery or use the AI builder to generate a custom game.</p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-cyan-500/5 border border-cyan-500/20 flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-cyan-400">2</span>
              </div>
              <h3 className="text-white font-bold mb-2">AI Learns You</h3>
              <p className="text-gray-400 text-sm">Neural networks analyze your play style and adapt strategies in real-time.</p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-emerald-500/5 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-emerald-400">3</span>
              </div>
              <h3 className="text-white font-bold mb-2">Compete & Improve</h3>
              <p className="text-gray-400 text-sm">Challenge increasingly intelligent AI opponents and watch them evolve.</p>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/5 py-8 px-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between text-gray-500 text-sm">
          <span>NeuralPlay - AI-Powered Gaming Platform</span>
          <span>Built with React, TensorFlow.js &amp; Canvas</span>
        </div>
      </footer>
    </div>
  );
};
