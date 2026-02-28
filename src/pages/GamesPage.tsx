import { Link } from 'react-router-dom';
import { ArrowRight, Brain, Cpu, Layers, Zap } from 'lucide-react';

const games = [
  {
    id: 'snake',
    title: 'Snake AI',
    description: 'The classic snake game enhanced with a neural network AI that learns optimal pathfinding. Toggle AI mode to watch the neural network play, or compete against it yourself.',
    aiFeatures: ['Neural Network Pathfinding', 'Toggle AI/Human Mode', 'Adaptive Speed'],
    gradient: 'from-cyan-500 to-blue-600',
    icon: Brain,
    difficulty: 'Medium',
  },
  {
    id: 'pong',
    title: 'Pong AI',
    description: 'A modern take on Pong with a predictive AI opponent that calculates ball trajectories and anticipates your moves. The AI adapts its difficulty based on rally length.',
    aiFeatures: ['Predictive Ball Tracking', 'Adaptive Difficulty', 'Trajectory Calculation'],
    gradient: 'from-purple-500 to-pink-600',
    icon: Cpu,
    difficulty: 'Easy',
  },
  {
    id: 'space-invaders',
    title: 'Space Blaster',
    description: 'Defend against waves of alien invaders with procedurally generated attack patterns. Enemy formations become smarter and more complex as you progress through levels.',
    aiFeatures: ['Procedural Wave Generation', 'Multi-Type Enemies', 'Progressive Difficulty'],
    gradient: 'from-red-500 to-orange-600',
    icon: Zap,
    difficulty: 'Hard',
  },
  {
    id: 'platformer',
    title: 'AI Platformer',
    description: 'Run and jump through procedurally generated levels with dynamic platform placement. Each playthrough creates a unique world with algorithmically placed collectibles.',
    aiFeatures: ['Procedural Level Generation', 'Dynamic Difficulty', 'Infinite Worlds'],
    gradient: 'from-green-500 to-emerald-600',
    icon: Layers,
    difficulty: 'Medium',
  },
];

const difficultyColor: Record<string, string> = {
  Easy: 'text-green-400 bg-green-500/10',
  Medium: 'text-yellow-400 bg-yellow-500/10',
  Hard: 'text-red-400 bg-red-500/10',
};

export default function GamesPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="text-center mb-12 animate-slide-up">
        <h1 className="text-4xl font-bold text-white mb-3">AI-Powered Games</h1>
        <p className="text-gray-400 text-lg max-w-2xl mx-auto">
          Each game features genuine machine learning — neural networks, procedural generation,
          and adaptive AI opponents.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {games.map((game) => (
          <div
            key={game.id}
            className="group bg-gray-900/40 border border-white/5 rounded-2xl overflow-hidden hover:border-white/10 transition-all card-glow-hover"
          >
            <div className={`h-3 bg-gradient-to-r ${game.gradient}`} />
            <div className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl bg-gradient-to-br ${game.gradient} bg-opacity-20`}>
                    <game.icon className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-white group-hover:text-cyan-400 transition-colors">
                      {game.title}
                    </h2>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${difficultyColor[game.difficulty]}`}>
                      {game.difficulty}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-gray-400 text-sm leading-relaxed mb-4">{game.description}</p>

              <div className="mb-5">
                <p className="text-xs text-gray-500 uppercase tracking-wider mb-2 font-medium">AI Features</p>
                <div className="flex flex-wrap gap-2">
                  {game.aiFeatures.map((f) => (
                    <span
                      key={f}
                      className="px-2.5 py-1 text-xs font-medium bg-white/5 border border-white/10 rounded-lg text-gray-300"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>

              <Link
                to={`/play/${game.id}`}
                className={`inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r ${game.gradient} text-white text-sm font-semibold rounded-xl hover:opacity-90 transition-all shadow-lg`}
              >
                Play Now
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
