import { useState, useRef, useEffect } from 'react';
import { Send, Wand2, Loader2 } from 'lucide-react';

interface GamePromptProps {
  onGenerate: (prompt: string) => void;
  isLoading: boolean;
}

const SUGGESTIONS = [
  'A neon space shooter with fast enemies',
  'Classic snake game in a dark forest theme',
  'Challenging brick breaker with retro colors',
  'Easy flappy bird in a candy world',
  'Medieval platformer with dragons',
  'Ocean-themed memory card game',
  'Fast racing game on a highway',
  'Intense ping pong with neon glow',
];

export function GamePrompt({ onGenerate, isLoading }: GamePromptProps) {
  const [prompt, setPrompt] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [suggestion, setSuggestion] = useState('');

  useEffect(() => {
    setSuggestion(SUGGESTIONS[Math.floor(Math.random() * SUGGESTIONS.length)]);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length >= 3 && !isLoading) {
      onGenerate(prompt.trim());
    }
  };

  const applySuggestion = (text: string) => {
    setPrompt(text);
    inputRef.current?.focus();
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 text-center">
        <h2 className="mb-2 text-3xl font-bold text-white">
          What game do you want to play?
        </h2>
        <p className="text-slate-400">
          Describe your dream game and our ML engine will analyze your description,
          classify the game type, extract parameters, and generate a playable game instantly.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="relative">
        <div className="group rounded-2xl bg-slate-800/50 ring-1 ring-white/10 transition-all focus-within:ring-2 focus-within:ring-purple-500/50">
          <textarea
            ref={inputRef}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder={suggestion}
            rows={3}
            className="w-full resize-none bg-transparent px-5 pt-4 pb-14 text-white placeholder-slate-500 outline-none"
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
          />
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              {prompt.length > 0 ? `${prompt.length} characters` : 'Press Enter to generate'}
            </span>
            <button
              type="submit"
              disabled={prompt.trim().length < 3 || isLoading}
              className="flex items-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-purple-500 disabled:opacity-40 disabled:hover:bg-purple-600"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Generate Game
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Wand2 className="h-3.5 w-3.5 text-slate-500" />
        <span className="text-xs text-slate-500">Try:</span>
        {SUGGESTIONS.slice(0, 4).map(s => (
          <button
            key={s}
            onClick={() => applySuggestion(s)}
            className="rounded-full bg-slate-800/50 px-3 py-1 text-xs text-slate-400 ring-1 ring-white/5 transition-colors hover:bg-slate-700/50 hover:text-white"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
