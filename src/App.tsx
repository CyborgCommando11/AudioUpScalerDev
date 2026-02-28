import { useState, useEffect, useCallback } from 'react';
import { Header } from './components/Header';
import { GamePrompt } from './components/GamePrompt';
import { GamePreview } from './components/GamePreview';
import { GameGallery } from './components/GameGallery';
import { LoadingAnimation } from './components/LoadingAnimation';
import { GeneratedGameInfo } from './types/game';

const API_BASE = import.meta.env.DEV ? 'http://localhost:3001' : '';

function App() {
  const [currentGame, setCurrentGame] = useState<GeneratedGameInfo | null>(null);
  const [games, setGames] = useState<GeneratedGameInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchGames = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/games`);
      if (res.ok) {
        const data = await res.json();
        setGames(data);
      }
    } catch {
      // Server might not be ready yet
    }
  }, []);

  useEffect(() => {
    fetchGames();
  }, [fetchGames]);

  const handleGenerate = async (prompt: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Generation failed');
      }

      const game: GeneratedGameInfo = await res.json();
      setCurrentGame(game);
      setGames(prev => [game, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectGame = (game: GeneratedGameInfo) => {
    setCurrentGame(game);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-950">
      <Header />

      <main className="space-y-10 px-4 py-10 sm:px-6">
        <GamePrompt onGenerate={handleGenerate} isLoading={isLoading} />

        {error && (
          <div className="mx-auto max-w-3xl rounded-xl bg-red-500/10 p-4 text-center text-sm text-red-400 ring-1 ring-red-500/20">
            {error}
          </div>
        )}

        {isLoading && <LoadingAnimation />}

        {!isLoading && currentGame && (
          <GamePreview game={currentGame} apiBase={API_BASE} />
        )}

        {!isLoading && <GameGallery games={games} onSelect={handleSelectGame} currentGameId={currentGame?.id} />}
      </main>

      <footer className="border-t border-white/5 py-6 text-center text-xs text-slate-600">
        AI Game Generator &mdash; ML-powered game creation from natural language
      </footer>
    </div>
  );
}

export default App;
