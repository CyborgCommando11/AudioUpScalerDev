import { Link } from 'react-router-dom';
import { Sparkles, Gamepad2, Brain, Zap, Code2, Cpu, ArrowRight } from 'lucide-react';

const features = [
  {
    icon: Brain,
    title: 'Neural Network AI',
    description: 'Games powered by real neural networks with backpropagation training and genetic evolution.',
    color: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
  },
  {
    icon: Sparkles,
    title: 'AI Game Generator',
    description: 'Describe any game idea in plain text and watch AI generate a playable JavaScript game instantly.',
    color: 'text-purple-400',
    bg: 'bg-purple-500/10',
  },
  {
    icon: Zap,
    title: 'Procedural Generation',
    description: 'Levels, enemies, and content generated algorithmically for infinite replayability.',
    color: 'text-yellow-400',
    bg: 'bg-yellow-500/10',
  },
  {
    icon: Code2,
    title: 'Real-Time Code',
    description: 'See the generated game code, modify it, and watch changes live in the browser.',
    color: 'text-green-400',
    bg: 'bg-green-500/10',
  },
  {
    icon: Cpu,
    title: 'Smart Opponents',
    description: 'AI opponents that learn and adapt using minimax algorithms and trained neural networks.',
    color: 'text-red-400',
    bg: 'bg-red-500/10',
  },
  {
    icon: Gamepad2,
    title: 'Instant Play',
    description: 'No downloads, no installs. All games run directly in your browser with HTML5 Canvas.',
    color: 'text-orange-400',
    bg: 'bg-orange-500/10',
  },
];

const showcaseGames = [
  { id: 'snake', title: 'Snake AI', desc: 'Classic snake with a neural network that learns to play', tag: 'Neural Network', color: 'from-cyan-500 to-blue-500' },
  { id: 'pong', title: 'Pong AI', desc: 'Face a predictive AI opponent in this arcade classic', tag: 'Predictive AI', color: 'from-purple-500 to-pink-500' },
  { id: 'space-invaders', title: 'Space Blaster', desc: 'Shoot waves of procedurally generated alien formations', tag: 'Procedural Gen', color: 'from-red-500 to-orange-500' },
  { id: 'platformer', title: 'AI Platformer', desc: 'Run & jump through procedurally generated worlds', tag: 'Proc. Levels', color: 'from-green-500 to-emerald-500' },
];

export default function HomePage() {
  return (
    <div className="hero-bg">
      {/* Hero Section */}
      <section className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-24">
        <div className="text-center max-w-4xl mx-auto animate-slide-up">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-sm font-medium mb-8">
            <Brain className="w-4 h-4" />
            ML-Powered Game Platform
          </div>

          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-black tracking-tight mb-6">
            <span className="text-white">Build Games with</span>
            <br />
            <span className="bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent text-glow">
              Artificial Intelligence
            </span>
          </h1>

          <p className="text-lg sm:text-xl text-gray-400 max-w-2xl mx-auto mb-10 leading-relaxed">
            Describe any game in plain text and watch AI generate it instantly.
            Play pre-built games with neural network opponents, or create your own
            AI-powered experiences.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/generator"
              className="group flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-semibold rounded-xl hover:from-cyan-400 hover:to-blue-400 transition-all shadow-lg shadow-cyan-500/25 hover:shadow-cyan-400/40 text-lg"
            >
              <Sparkles className="w-5 h-5" />
              Generate a Game
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link
              to="/games"
              className="flex items-center gap-2 px-8 py-4 bg-white/5 border border-white/10 text-white font-semibold rounded-xl hover:bg-white/10 transition-all text-lg"
            >
              <Gamepad2 className="w-5 h-5" />
              Play AI Games
            </Link>
          </div>
        </div>

        {/* Floating decorative elements */}
        <div className="absolute top-20 left-10 w-32 h-32 bg-cyan-500/5 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-20 right-10 w-40 h-40 bg-purple-500/5 rounded-full blur-3xl animate-float" style={{ animationDelay: '1s' }} />
      </section>

      {/* Game Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-white mb-3">AI-Powered Games</h2>
          <p className="text-gray-400">Play these pre-built games featuring real machine learning</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {showcaseGames.map((game) => (
            <Link
              key={game.id}
              to={`/play/${game.id}`}
              className="group relative bg-gray-900/50 border border-white/5 rounded-2xl overflow-hidden hover:border-white/10 transition-all card-glow-hover"
            >
              <div className={`h-36 bg-gradient-to-br ${game.color} opacity-20 group-hover:opacity-30 transition-opacity`} />
              <div className="absolute top-4 right-4">
                <span className="px-2 py-1 rounded-md bg-black/40 text-xs font-medium text-gray-300 backdrop-blur">
                  {game.tag}
                </span>
              </div>
              <div className="p-5 -mt-8 relative">
                <h3 className="text-lg font-bold text-white mb-1 group-hover:text-cyan-400 transition-colors">
                  {game.title}
                </h3>
                <p className="text-sm text-gray-400 leading-relaxed">{game.desc}</p>
                <div className="mt-4 flex items-center gap-1 text-cyan-400 text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                  Play now <ArrowRight className="w-4 h-4" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Features Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-white mb-3">Powered by Real ML</h2>
          <p className="text-gray-400">Not just buzzwords — genuine machine learning under the hood</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f) => (
            <div
              key={f.title}
              className="p-6 bg-gray-900/30 border border-white/5 rounded-2xl hover:border-white/10 transition-all card-glow-hover group"
            >
              <div className={`inline-flex p-3 rounded-xl ${f.bg} mb-4`}>
                <f.icon className={`w-6 h-6 ${f.color}`} />
              </div>
              <h3 className="text-lg font-bold text-white mb-2 group-hover:text-cyan-400 transition-colors">
                {f.title}
              </h3>
              <p className="text-sm text-gray-400 leading-relaxed">{f.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pb-24 text-center">
        <div className="p-10 bg-gradient-to-br from-gray-900/80 to-gray-800/40 border border-white/5 rounded-3xl card-glow">
          <Sparkles className="w-10 h-10 text-cyan-400 mx-auto mb-4" />
          <h2 className="text-3xl font-bold text-white mb-3">Ready to Create?</h2>
          <p className="text-gray-400 mb-8 max-w-lg mx-auto">
            Type a description like "a space shooter with neon colors" and watch the AI generate a fully playable game in seconds.
          </p>
          <Link
            to="/generator"
            className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-semibold rounded-xl hover:from-cyan-400 hover:to-blue-400 transition-all shadow-lg shadow-cyan-500/25 text-lg"
          >
            <Sparkles className="w-5 h-5" />
            Open AI Generator
          </Link>
        </div>
      </section>
    </div>
  );
}
