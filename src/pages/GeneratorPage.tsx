import { useState, useRef, useCallback, useEffect } from 'react';
import { Sparkles, Play, Code2, RotateCcw, Lightbulb, Copy, Check } from 'lucide-react';
import { generateGame } from '../ai/game-generator';

const examplePrompts = [
  'A space shooter with neon colors and alien enemies',
  'Classic snake game in the ocean theme',
  'A fast-paced dodge game with fire obstacles',
  'Pong but in space with glowing paddles',
  'A platformer with coins to collect in a forest',
  'Simple ball dodging survival game',
];

export default function GeneratorPage() {
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generatedCode, setGeneratedCode] = useState('');
  const [generatedType, setGeneratedType] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameActive, setGameActive] = useState(false);

  const handleGenerate = useCallback(() => {
    if (!prompt.trim()) return;
    setGenerating(true);
    setGameActive(false);
    setShowCode(false);

    setTimeout(() => {
      const result = generateGame(prompt);
      setGeneratedCode(result.code);
      setGeneratedType(result.type);
      setGenerating(false);
      setGameActive(true);
    }, 800 + Math.random() * 700);
  }, [prompt]);

  useEffect(() => {
    if (!gameActive || !generatedCode || !canvasRef.current) return;

    const canvas = canvasRef.current;
    canvas.width = 800;
    canvas.height = 500;

    let animId = 0;
    const origRAF = window.requestAnimationFrame.bind(window);
    const origCAF = window.cancelAnimationFrame.bind(window);
    const origAEL = document.addEventListener.bind(document);
    const trackedListeners: Array<[string, EventListenerOrEventListenerObject]> = [];

    window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
      const id = origRAF(cb);
      animId = id;
      return id;
    };

    document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
      trackedListeners.push([type, listener]);
      origAEL(type, listener, options);
    }) as typeof document.addEventListener;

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
      if (animId) origCAF(animId);
      trackedListeners.forEach(([type, listener]) => document.removeEventListener(type, listener));
      window.requestAnimationFrame = origRAF;
      window.cancelAnimationFrame = origCAF;
      document.addEventListener = origAEL;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [gameActive, generatedCode]);

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="text-center mb-10 animate-slide-up">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400 text-sm font-medium mb-6">
          <Sparkles className="w-4 h-4" />
          AI Game Generator
        </div>
        <h1 className="text-4xl font-bold text-white mb-3">Describe Your Game</h1>
        <p className="text-gray-400 text-lg max-w-2xl mx-auto">
          Tell the AI what kind of game you want, and it will generate a fully playable
          JavaScript canvas game using ML-powered template composition and procedural generation.
        </p>
      </div>

      {/* Input Area */}
      <div className="max-w-3xl mx-auto mb-8">
        <div className="relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe your game idea... e.g., 'A fast space shooter with neon colors and alien enemies'"
            className="w-full h-32 bg-gray-900/60 border border-white/10 rounded-2xl px-5 py-4 text-white placeholder-gray-500 resize-none focus:outline-none focus:border-cyan-500/40 focus:ring-2 focus:ring-cyan-500/10 transition-all text-lg"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleGenerate();
              }
            }}
          />
          <button
            onClick={handleGenerate}
            disabled={!prompt.trim() || generating}
            className="absolute bottom-4 right-4 flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-purple-500 to-pink-500 text-white font-semibold rounded-xl hover:from-purple-400 hover:to-pink-400 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-purple-500/20"
          >
            {generating ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate
              </>
            )}
          </button>
        </div>

        {/* Example Prompts */}
        <div className="mt-4">
          <div className="flex items-center gap-2 text-gray-500 text-sm mb-2">
            <Lightbulb className="w-3.5 h-3.5" />
            Try these examples:
          </div>
          <div className="flex flex-wrap gap-2">
            {examplePrompts.map((ex) => (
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

      {/* Game Display */}
      {gameActive && (
        <div className="animate-slide-up">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Play className="w-5 h-5 text-green-400" />
              <span className="text-white font-semibold">
                Generated: <span className="text-cyan-400 capitalize">{generatedType}</span> Game
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowCode(!showCode)}
                className="flex items-center gap-2 px-4 py-2 text-sm bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-all"
              >
                <Code2 className="w-4 h-4" />
                {showCode ? 'Hide Code' : 'View Code'}
              </button>
              <button
                onClick={() => {
                  setGameActive(false);
                  setTimeout(() => setGameActive(true), 100);
                }}
                className="flex items-center gap-2 px-4 py-2 text-sm bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-all"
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
            />
          </div>

          {showCode && (
            <div className="mt-6 relative">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500 code-font">Generated JavaScript</span>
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
