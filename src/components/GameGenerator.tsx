import { useState } from "react";
import {
  Sparkles,
  Wand2,
  Loader2,
  Zap,
  Target,
  Puzzle,
  Joystick,
  Gamepad,
  Brain,
} from "lucide-react";
import { api } from "../hooks/useApi";
import type { Game, GameStyle } from "../types/game";

const STYLES: { value: GameStyle; label: string; icon: React.ReactNode }[] = [
  { value: "arcade", label: "Arcade", icon: <Joystick className="w-4 h-4" /> },
  { value: "action", label: "Action", icon: <Zap className="w-4 h-4" /> },
  { value: "puzzle", label: "Puzzle", icon: <Puzzle className="w-4 h-4" /> },
  { value: "casual", label: "Casual", icon: <Gamepad className="w-4 h-4" /> },
  { value: "retro", label: "Retro", icon: <Target className="w-4 h-4" /> },
  { value: "strategy", label: "Strategy", icon: <Brain className="w-4 h-4" /> },
];

const SUGGESTIONS = [
  "A snake game where you collect glowing orbs in a neon world",
  "Space shooter with alien waves and power-ups",
  "Flappy bird clone in a candy-themed world",
  "Brick breaker with rainbow bricks and combo multipliers",
  "Classic Pong with AI opponent and particle effects",
  "Platformer where you jump across clouds collecting stars",
];

interface Props {
  onGameCreated: (game: Game) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}

export function GameGenerator({ onGameCreated, loading, setLoading }: Props) {
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<GameStyle>("arcade");
  const [error, setError] = useState("");

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError("");
    try {
      const game = await api.generate({ prompt: prompt.trim(), style });
      onGameCreated(game);
      setPrompt("");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Generation failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      {/* Hero */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium mb-6">
          <Sparkles className="w-3.5 h-3.5" />
          Powered by AI / Machine Learning
        </div>
        <h2 className="text-4xl sm:text-5xl font-bold mb-4 bg-gradient-to-b from-white to-slate-400 bg-clip-text text-transparent leading-tight">
          Describe Your Dream Game
        </h2>
        <p className="text-slate-400 text-lg max-w-xl mx-auto">
          Tell us what game you want to play, and our AI will build it for you
          in seconds — complete with graphics, controls, and scoring.
        </p>
      </div>

      {/* Input Area */}
      <div className="bg-slate-900/60 border border-slate-800/60 rounded-2xl p-6 shadow-2xl shadow-black/20 backdrop-blur-sm">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe the game you want to create..."
          className="w-full bg-slate-800/50 border border-slate-700/50 rounded-xl px-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 resize-none h-28 text-base transition-all"
          disabled={loading}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleGenerate();
          }}
        />

        {/* Style Selector */}
        <div className="mt-4 mb-5">
          <label className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2 block">
            Game Style
          </label>
          <div className="flex flex-wrap gap-2">
            {STYLES.map((s) => (
              <button
                key={s.value}
                onClick={() => setStyle(s.value)}
                disabled={loading}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  style === s.value
                    ? "bg-blue-600/20 text-blue-400 border border-blue-500/30"
                    : "bg-slate-800/50 text-slate-400 border border-slate-700/30 hover:text-slate-200 hover:border-slate-600/40"
                }`}
              >
                {s.icon}
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Generate Button */}
        <button
          onClick={handleGenerate}
          disabled={loading || !prompt.trim()}
          className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-base transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white shadow-lg shadow-blue-600/20 hover:shadow-blue-500/30"
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              AI is building your game...
            </>
          ) : (
            <>
              <Wand2 className="w-5 h-5" />
              Generate Game
            </>
          )}
        </button>

        {error && (
          <div className="mt-3 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-2.5">
            {error}
          </div>
        )}

        <p className="mt-3 text-xs text-slate-600 text-center">
          Press Ctrl+Enter to generate &middot; Games are built with HTML5 Canvas
        </p>
      </div>

      {/* Suggestions */}
      <div className="mt-8">
        <h3 className="text-sm font-medium text-slate-500 mb-3 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5" />
          Try one of these ideas
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SUGGESTIONS.map((s, i) => (
            <button
              key={i}
              onClick={() => setPrompt(s)}
              disabled={loading}
              className="text-left px-4 py-3 rounded-xl bg-slate-900/40 border border-slate-800/40 text-sm text-slate-400 hover:text-slate-200 hover:border-slate-700/60 hover:bg-slate-800/40 transition-all disabled:opacity-40"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
