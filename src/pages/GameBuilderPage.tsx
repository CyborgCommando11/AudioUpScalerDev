import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { GameType, GameConfig } from '../types/game';
import { GameGenerator } from '../ai/GameGenerator';
import {
  Wand2, Play, Save, Brain, Zap, Gauge, Sparkles,
  RotateCcw, Loader2,
} from 'lucide-react';

const gameTypeOptions: { value: GameType; label: string; emoji: string; desc: string }[] = [
  { value: 'snake', label: 'Snake', emoji: '🐍', desc: 'Navigate and grow while competing with AI' },
  { value: 'pong', label: 'Pong', emoji: '🏓', desc: 'Rally against a neural network opponent' },
  { value: 'space-invaders', label: 'Space Invaders', emoji: '👾', desc: 'Defend against AI-controlled swarms' },
  { value: 'breakout', label: 'Breakout', emoji: '🧱', desc: 'Smash bricks with AI-assisted paddle' },
];

export const GameBuilderPage: React.FC = () => {
  const navigate = useNavigate();
  const generatorRef = useRef<GameGenerator | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedConfig, setGeneratedConfig] = useState<GameConfig | null>(null);

  const [gameType, setGameType] = useState<GameType>('snake');
  const [difficulty, setDifficulty] = useState(5);
  const [speed, setSpeed] = useState(5);
  const [aiLevel, setAiLevel] = useState(5);
  const [complexity, setComplexity] = useState(5);
  const [chaos, setChaos] = useState(3);

  useEffect(() => {
    generatorRef.current = new GameGenerator();
    return () => generatorRef.current?.dispose();
  }, []);

  const handleGenerate = useCallback(async () => {
    if (!generatorRef.current) return;
    setIsGenerating(true);

    await new Promise((r) => setTimeout(r, 600));

    const config = generatorRef.current.generateConfig({
      type: gameType,
      difficulty, speed, aiLevel, complexity, chaos,
      playerSkill: 5,
      funFactor: 8,
    });
    setGeneratedConfig(config);
    setIsGenerating(false);
  }, [gameType, difficulty, speed, aiLevel, complexity, chaos]);

  const handlePlay = useCallback(() => {
    if (!generatedConfig) return;
    navigate(`/play/${generatedConfig.id}`, { state: { config: generatedConfig } });
  }, [generatedConfig, navigate]);

  const handleSave = useCallback(() => {
    if (!generatedConfig) return;
    try {
      const existing = JSON.parse(localStorage.getItem('neuralplay-games') || '[]');
      existing.push(generatedConfig);
      localStorage.setItem('neuralplay-games', JSON.stringify(existing));
    } catch { /* ignore storage errors */ }
  }, [generatedConfig]);

  const Slider: React.FC<{
    label: string;
    value: number;
    onChange: (v: number) => void;
    icon: React.ReactNode;
    color: string;
    max?: number;
  }> = ({ label, value, onChange, icon, color, max = 10 }) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm font-medium text-gray-300">
          {icon}
          {label}
        </label>
        <span className="text-sm font-bold tabular-nums" style={{ color }}>{value}</span>
      </div>
      <input
        type="range"
        min={1}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 rounded-full appearance-none cursor-pointer"
        style={{
          background: `linear-gradient(to right, ${color} ${(value / max) * 100}%, rgba(255,255,255,0.1) ${(value / max) * 100}%)`,
        }}
      />
    </div>
  );

  return (
    <div className="min-h-screen pt-24 pb-16 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300 text-sm mb-4">
            <Brain className="w-4 h-4" />
            ML-Powered Generation
          </div>
          <h1 className="text-4xl font-bold text-white mb-3">AI Game Builder</h1>
          <p className="text-gray-400 max-w-lg mx-auto">
            Configure your preferences and let our neural network generate a perfectly balanced,
            fun game for you.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-6">
            <div className="bg-gray-900/50 border border-white/5 rounded-2xl p-6">
              <h2 className="text-lg font-bold text-white mb-4">Game Type</h2>
              <div className="grid grid-cols-2 gap-3">
                {gameTypeOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setGameType(opt.value)}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      gameType === opt.value
                        ? 'border-violet-500/50 bg-violet-500/10'
                        : 'border-white/5 bg-white/2 hover:border-white/10'
                    }`}
                  >
                    <span className="text-2xl mb-2 block">{opt.emoji}</span>
                    <span className="text-white font-semibold text-sm block">{opt.label}</span>
                    <span className="text-gray-500 text-xs block mt-1">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-gray-900/50 border border-white/5 rounded-2xl p-6 space-y-5">
              <h2 className="text-lg font-bold text-white mb-2">Parameters</h2>
              <Slider
                label="Difficulty"
                value={difficulty}
                onChange={setDifficulty}
                icon={<Gauge className="w-4 h-4" />}
                color="#a78bfa"
              />
              <Slider
                label="Game Speed"
                value={speed}
                onChange={setSpeed}
                icon={<Zap className="w-4 h-4" />}
                color="#22d3ee"
              />
              <Slider
                label="AI Intelligence"
                value={aiLevel}
                onChange={setAiLevel}
                icon={<Brain className="w-4 h-4" />}
                color="#f472b6"
              />
              <Slider
                label="Complexity"
                value={complexity}
                onChange={setComplexity}
                icon={<Sparkles className="w-4 h-4" />}
                color="#fb923c"
              />
              <Slider
                label="Chaos Factor"
                value={chaos}
                onChange={setChaos}
                icon={<RotateCcw className="w-4 h-4" />}
                color="#f87171"
              />
            </div>

            <button
              onClick={handleGenerate}
              disabled={isGenerating}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-gradient-to-r from-violet-500 to-cyan-500 text-white font-bold text-lg hover:scale-[1.02] active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed shadow-2xl shadow-violet-500/20"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Generating with ML...
                </>
              ) : (
                <>
                  <Wand2 className="w-5 h-5" />
                  Generate Game
                </>
              )}
            </button>
          </div>

          <div>
            {generatedConfig ? (
              <div className="bg-gray-900/50 border border-white/5 rounded-2xl overflow-hidden sticky top-24">
                <div
                  className="h-40 flex items-center justify-center text-6xl relative"
                  style={{
                    background: `linear-gradient(135deg, ${generatedConfig.colors.background}, ${generatedConfig.colors.primary}33)`,
                  }}
                >
                  <div className="absolute inset-0 bg-gradient-to-b from-transparent to-gray-900/50" />
                  <span className="relative z-10">{generatedConfig.thumbnail}</span>
                </div>
                <div className="p-6 space-y-4">
                  <h3 className="text-2xl font-bold text-white">{generatedConfig.name}</h3>
                  <p className="text-gray-400 text-sm">{generatedConfig.description}</p>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="bg-white/5 rounded-xl p-3">
                      <span className="text-gray-500 block text-xs">Difficulty</span>
                      <span className="text-white font-bold">{generatedConfig.difficulty}/10</span>
                    </div>
                    <div className="bg-white/5 rounded-xl p-3">
                      <span className="text-gray-500 block text-xs">Speed</span>
                      <span className="text-white font-bold">{generatedConfig.speed}/10</span>
                    </div>
                    <div className="bg-white/5 rounded-xl p-3">
                      <span className="text-gray-500 block text-xs">AI Level</span>
                      <span className="text-white font-bold">{generatedConfig.aiDifficulty}/10</span>
                    </div>
                    <div className="bg-white/5 rounded-xl p-3">
                      <span className="text-gray-500 block text-xs">Canvas</span>
                      <span className="text-white font-bold text-xs">
                        {generatedConfig.canvasWidth}x{generatedConfig.canvasHeight}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-gray-300">Colors</h4>
                    <div className="flex gap-2">
                      {[
                        generatedConfig.colors.primary,
                        generatedConfig.colors.secondary,
                        generatedConfig.colors.accent,
                      ].map((c, i) => (
                        <div
                          key={i}
                          className="w-10 h-10 rounded-lg shadow-inner"
                          style={{ backgroundColor: c }}
                          title={c}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-gray-300">Game Parameters</h4>
                    <div className="text-xs text-gray-500 space-y-1">
                      {Object.entries(generatedConfig.customParams).map(([k, v]) => (
                        <div key={k} className="flex justify-between">
                          <span className="capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                          <span className="text-gray-300">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={handlePlay}
                      className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold hover:scale-105 transition-transform"
                    >
                      <Play className="w-4 h-4" />
                      Play
                    </button>
                    <button
                      onClick={handleSave}
                      className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/5 border border-white/10 text-gray-300 font-semibold hover:bg-white/10 transition-colors"
                    >
                      <Save className="w-4 h-4" />
                      Save
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-gray-900/30 border border-dashed border-white/10 rounded-2xl h-full min-h-[400px] flex flex-col items-center justify-center text-gray-500 p-8">
                <Wand2 className="w-12 h-12 mb-4 opacity-30" />
                <p className="text-center text-lg font-medium mb-2">
                  Configure and Generate
                </p>
                <p className="text-center text-sm">
                  Set your parameters on the left and click Generate to have our ML model create a unique game configuration.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
