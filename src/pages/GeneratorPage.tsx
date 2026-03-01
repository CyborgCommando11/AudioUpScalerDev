import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  Sparkles, Play, Code2, RotateCcw, Lightbulb, Copy, Check,
  Brain, ChevronRight, Wand2, Eye,
} from 'lucide-react';
import { generateGameCode } from '../ai/game-generator';
import { buildBlueprint, PreferenceNetwork, analyzeDescription } from '../ai/ml-engine';
import type { GameBlueprint } from '../ai/ml-engine';
import GameCustomizer from '../components/GameCustomizer';

const EXAMPLE_PROMPTS = [
  'A fast neon space shooter with swarm enemies and power-ups',
  'Relaxed forest platformer with lots of coins to collect',
  'Intense fire-themed dodge game with many obstacles',
  'Retro arcade shooter with pixel style enemies',
  'Ocean survival game — dodge and collect in underwater world',
  'Dark, hard shooter with sniper enemies and shield power-ups',
  'Candy-themed platformer with collecting and jumping',
  'Ice world dodge game with slow-motion power-ups',
];

type Step = 'describe' | 'customize' | 'play';

export default function GeneratorPage() {
  const [step, setStep] = useState<Step>('describe');
  const [prompt, setPrompt] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [blueprint, setBlueprint] = useState<GameBlueprint | null>(null);
  const [generatedCode, setGeneratedCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [gameActive, setGameActive] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const prefNet = useMemo(() => new PreferenceNetwork(), []);
  const [mlSuggestions, setMlSuggestions] = useState<Partial<GameBlueprint>>({});

  // Step 1 -> Step 2: Analyze description with ML
  const handleAnalyze = useCallback(() => {
    if (!prompt.trim()) return;
    setAnalyzing(true);
    setTimeout(() => {
      const bp = buildBlueprint(prompt);
      setBlueprint(bp);
      const suggestions = prefNet.suggestAdjustments(bp);
      setMlSuggestions(suggestions);
      setAnalyzing(false);
      setStep('customize');
    }, 600 + Math.random() * 500);
  }, [prompt, prefNet]);

  // Step 2 -> Step 3: Generate and run game
  const handleGenerate = useCallback(() => {
    if (!blueprint) return;
    prefNet.recordChoice(blueprint, 4);
    const code = generateGameCode(blueprint);
    setGeneratedCode(code);
    setStep('play');
    setGameActive(true);
  }, [blueprint, prefNet]);

  // Apply ML suggestions
  const handleApplySuggestions = useCallback(() => {
    if (!blueprint) return;
    setBlueprint({ ...blueprint, ...mlSuggestions });
    setMlSuggestions({});
  }, [blueprint, mlSuggestions]);

  // Run game on canvas
  useEffect(() => {
    if (!gameActive || !generatedCode || !canvasRef.current) return;

    const canvas = canvasRef.current;
    canvas.width = 800;
    canvas.height = 500;

    if (cleanupRef.current) cleanupRef.current();

    const origRAF = window.requestAnimationFrame.bind(window);
    const origCAF = window.cancelAnimationFrame.bind(window);
    const frames: number[] = [];

    window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
      const id = origRAF(cb);
      frames.push(id);
      return id;
    };

    cleanupRef.current = () => {
      frames.forEach(f => origCAF(f));
      window.requestAnimationFrame = origRAF;
      window.cancelAnimationFrame = origCAF;
    };

    try {
      const fn = new Function('document', `
        const origGetElementById = document.getElementById.bind(document);
        document = new Proxy(document, {
          get(target, prop) {
            if (prop === 'getElementById') return (id) => id === 'gameCanvas' ? origGetElementById('generatorCanvas') : origGetElementById(id);
            const val = target[prop];
            return typeof val === 'function' ? val.bind(target) : val;
          }
        });
        ${generatedCode}
      `);
      fn(document);
    } catch (e) {
      console.error('Game execution error:', e);
    }

    return () => {
      if (cleanupRef.current) cleanupRef.current();
    };
  }, [gameActive, generatedCode]);

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRestart = () => {
    if (cleanupRef.current) cleanupRef.current();
    setGameActive(false);
    setTimeout(() => setGameActive(true), 100);
  };

  const handleBackToCustomize = () => {
    if (cleanupRef.current) cleanupRef.current();
    setGameActive(false);
    setGeneratedCode('');
    setStep('customize');
  };

  const handleStartOver = () => {
    if (cleanupRef.current) cleanupRef.current();
    setGameActive(false);
    setGeneratedCode('');
    setBlueprint(null);
    setPrompt('');
    setStep('describe');
    setShowCode(false);
  };

  const analysis = prompt.trim() ? analyzeDescription(prompt) : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="text-center mb-8 animate-slide-up">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400 text-sm font-medium mb-5">
          <Brain className="w-4 h-4" />
          ML-Powered Game Builder
        </div>
        <h1 className="text-4xl font-bold text-white mb-2">AI Game Generator</h1>
        <p className="text-gray-400 max-w-2xl mx-auto">
          Describe your game, customize every detail with ML-assisted controls, then generate
          and play your unique creation — all powered by neural networks and procedural generation.
        </p>
      </div>

      {/* Step Indicator */}
      <div className="flex items-center justify-center gap-2 mb-8">
        {[
          { id: 'describe' as Step, num: 1, label: 'Describe' },
          { id: 'customize' as Step, num: 2, label: 'Customize' },
          { id: 'play' as Step, num: 3, label: 'Play' },
        ].map((s, i) => {
          const active = s.id === step;
          const done = (step === 'customize' && i === 0) || (step === 'play' && i < 2);
          return (
            <div key={s.id} className="flex items-center gap-2">
              {i > 0 && <ChevronRight className="w-4 h-4 text-gray-600" />}
              <button
                onClick={() => {
                  if (done && s.id === 'describe') handleStartOver();
                  if (done && s.id === 'customize') handleBackToCustomize();
                }}
                disabled={!done}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                    : done
                      ? 'bg-green-500/10 text-green-400 border border-green-500/20 cursor-pointer hover:bg-green-500/15'
                      : 'bg-white/[0.02] text-gray-500 border border-white/5'
                }`}
              >
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${
                  active ? 'bg-cyan-500/30 text-cyan-300' : done ? 'bg-green-500/30 text-green-300' : 'bg-white/5 text-gray-600'
                }`}>
                  {done ? '✓' : s.num}
                </span>
                {s.label}
              </button>
            </div>
          );
        })}
      </div>

      {/* ─── Step 1: Describe ─────────────────────────────────── */}
      {step === 'describe' && (
        <div className="max-w-3xl mx-auto animate-slide-up">
          <div className="relative mb-5">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe your game... e.g., 'A fast neon space shooter with swarm enemies and power-ups'"
              className="w-full h-36 bg-gray-900/60 border border-white/10 rounded-2xl px-5 py-4 text-white placeholder-gray-500 resize-none focus:outline-none focus:border-purple-500/40 focus:ring-2 focus:ring-purple-500/10 transition-all text-lg"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAnalyze(); }
              }}
            />
            <button
              onClick={handleAnalyze}
              disabled={!prompt.trim() || analyzing}
              className="absolute bottom-4 right-4 flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-purple-500 to-pink-500 text-white font-semibold rounded-xl hover:from-purple-400 hover:to-pink-400 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-purple-500/20"
            >
              {analyzing ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  Analyze &amp; Build
                </>
              )}
            </button>
          </div>

          {/* Live Analysis Preview */}
          {analysis && prompt.trim().length > 5 && (
            <div className="mb-5 p-4 bg-gray-900/40 border border-white/5 rounded-xl">
              <p className="text-xs text-gray-500 mb-2 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" /> Live NLP Analysis
              </p>
              <div className="flex flex-wrap gap-2">
                {analysis.mechanics.map(m => (
                  <span key={m} className="px-2 py-1 text-xs bg-cyan-500/10 text-cyan-400 rounded-lg border border-cyan-500/20 capitalize">{m}</span>
                ))}
                <span className="px-2 py-1 text-xs bg-purple-500/10 text-purple-400 rounded-lg border border-purple-500/20 capitalize">{analysis.theme}</span>
                <span className="px-2 py-1 text-xs bg-yellow-500/10 text-yellow-400 rounded-lg border border-yellow-500/20">
                  Intensity: {(analysis.intensity * 100).toFixed(0)}%
                </span>
                <span className="px-2 py-1 text-xs bg-green-500/10 text-green-400 rounded-lg border border-green-500/20">
                  Complexity: {(analysis.complexity * 100).toFixed(0)}%
                </span>
              </div>
            </div>
          )}

          {/* Examples */}
          <div>
            <div className="flex items-center gap-2 text-gray-500 text-sm mb-2">
              <Lightbulb className="w-3.5 h-3.5" /> Try these:
            </div>
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex}
                  onClick={() => setPrompt(ex)}
                  className="px-3 py-1.5 text-xs bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-all"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── Step 2: Customize ────────────────────────────────── */}
      {step === 'customize' && blueprint && (
        <div className="animate-slide-up">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Customizer Panel */}
            <div className="lg:col-span-2 max-h-[70vh] overflow-y-auto pr-2 custom-scrollbar">
              <GameCustomizer
                blueprint={blueprint}
                onChange={setBlueprint}
                mlSuggestions={mlSuggestions}
                onApplySuggestions={handleApplySuggestions}
              />
            </div>

            {/* Blueprint Summary */}
            <div className="space-y-4">
              <div className="p-5 bg-gray-900/40 border border-white/5 rounded-xl sticky top-24">
                <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                  <Brain className="w-4 h-4 text-cyan-400" />
                  Blueprint Summary
                </h3>

                <div className="space-y-3 text-sm">
                  <div>
                    <span className="text-gray-500 text-xs">Mechanics</span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {blueprint.mechanics.map(m => (
                        <span key={m} className="px-2 py-0.5 text-xs bg-cyan-500/10 text-cyan-400 rounded capitalize">{m}</span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 bg-white/[0.02] rounded-lg">
                      <span className="text-gray-500">Theme</span>
                      <p className="text-white capitalize">{blueprint.theme}</p>
                    </div>
                    <div className="p-2 bg-white/[0.02] rounded-lg">
                      <span className="text-gray-500">Enemy AI</span>
                      <p className="text-white capitalize">{blueprint.enemyAI}</p>
                    </div>
                    <div className="p-2 bg-white/[0.02] rounded-lg">
                      <span className="text-gray-500">Speed</span>
                      <p className="text-white">{blueprint.playerSpeed.toFixed(1)}</p>
                    </div>
                    <div className="p-2 bg-white/[0.02] rounded-lg">
                      <span className="text-gray-500">Enemies</span>
                      <p className="text-white">{blueprint.enemyCount}</p>
                    </div>
                    <div className="p-2 bg-white/[0.02] rounded-lg">
                      <span className="text-gray-500">Lives</span>
                      <p className="text-white">{blueprint.startingLives}</p>
                    </div>
                    <div className="p-2 bg-white/[0.02] rounded-lg">
                      <span className="text-gray-500">Power-Ups</span>
                      <p className="text-white">{blueprint.hasPowerUps ? blueprint.powerUpTypes.length : 'None'}</p>
                    </div>
                  </div>

                  <div className="flex gap-1 mt-2">
                    <div className="w-6 h-6 rounded" style={{ background: blueprint.colorPrimary }} title="Primary" />
                    <div className="w-6 h-6 rounded" style={{ background: blueprint.colorSecondary }} title="Secondary" />
                    <div className="w-6 h-6 rounded" style={{ background: blueprint.colorAccent }} title="Accent" />
                    <div className="w-6 h-6 rounded" style={{ background: blueprint.colorBg }} title="Background" />
                  </div>
                </div>

                <button
                  onClick={handleGenerate}
                  className="mt-5 w-full flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-semibold rounded-xl hover:from-cyan-400 hover:to-blue-400 transition-all shadow-lg shadow-cyan-500/20 text-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  Generate &amp; Play Game
                </button>

                <button
                  onClick={handleStartOver}
                  className="mt-2 w-full text-center text-xs text-gray-500 hover:text-gray-300 transition-colors py-1"
                >
                  Start over with new description
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Step 3: Play ─────────────────────────────────────── */}
      {step === 'play' && (
        <div className="animate-slide-up">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Play className="w-5 h-5 text-green-400" />
              <span className="text-white font-semibold">Your AI-Generated Game</span>
              {blueprint && (
                <div className="flex gap-1 ml-2">
                  {blueprint.mechanics.map(m => (
                    <span key={m} className="px-2 py-0.5 text-[10px] bg-cyan-500/10 text-cyan-400 rounded capitalize">{m}</span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleBackToCustomize}
                className="flex items-center gap-2 px-3 py-2 text-sm bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-all"
              >
                <Wand2 className="w-4 h-4" />
                Edit &amp; Rebuild
              </button>
              <button
                onClick={() => setShowCode(!showCode)}
                className="flex items-center gap-2 px-3 py-2 text-sm bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-all"
              >
                <Code2 className="w-4 h-4" />
                {showCode ? 'Hide Code' : 'View Code'}
              </button>
              <button
                onClick={handleRestart}
                className="flex items-center gap-2 px-3 py-2 text-sm bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                Restart
              </button>
            </div>
          </div>

          <div className="game-canvas-wrapper mx-auto" style={{ maxWidth: 800 }}>
            <canvas
              ref={canvasRef}
              id="generatorCanvas"
              width={800}
              height={500}
              className="w-full"
              tabIndex={0}
            />
          </div>

          <p className="mt-3 text-center text-xs text-gray-500">
            Click the game area to focus, then use keyboard controls. Press P to pause.
          </p>

          {showCode && (
            <div className="mt-6 relative">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500 code-font">Generated JavaScript ({generatedCode.length.toLocaleString()} chars)</span>
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white transition-all"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <pre className="bg-gray-900/80 border border-white/5 rounded-xl p-5 overflow-auto max-h-96 text-sm text-gray-300 code-font">
                <code>{generatedCode}</code>
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
