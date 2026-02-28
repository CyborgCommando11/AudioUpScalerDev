import { useState, useEffect, useCallback } from "react";
import { Gamepad2, Sparkles, History } from "lucide-react";
import { GameGenerator } from "./components/GameGenerator";
import { GamePlayer } from "./components/GamePlayer";
import { GameGallery } from "./components/GameGallery";
import { api } from "./hooks/useApi";
import type { Game } from "./types/game";

type View = "generate" | "play" | "gallery";

export default function App() {
  const [view, setView] = useState<View>("generate");
  const [games, setGames] = useState<Game[]>([]);
  const [activeGame, setActiveGame] = useState<Game | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshGames = useCallback(async () => {
    try {
      const list = await api.listGames();
      setGames(list);
    } catch {
      // server may not be up yet
    }
  }, []);

  useEffect(() => {
    refreshGames();
  }, [refreshGames]);

  const handleGameCreated = (game: Game) => {
    setGames((prev) => [game, ...prev]);
    setActiveGame(game);
    setView("play");
  };

  const handlePlay = (game: Game) => {
    setActiveGame(game);
    setView("play");
  };

  const handleDelete = async (id: string) => {
    await api.deleteGame(id);
    setGames((prev) => prev.filter((g) => g.id !== id));
    if (activeGame?.id === id) {
      setActiveGame(null);
      setView("generate");
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800/60 bg-slate-950/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <button
              onClick={() => setView("generate")}
              className="flex items-center gap-3 hover:opacity-80 transition-opacity"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
                <Gamepad2 className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">
                  AI Game Factory
                </h1>
                <p className="text-[10px] text-slate-500 -mt-0.5 tracking-wider uppercase">
                  ML-Powered Game Generation
                </p>
              </div>
            </button>

            <nav className="flex items-center gap-1">
              <NavButton
                active={view === "generate"}
                onClick={() => setView("generate")}
                icon={<Sparkles className="w-4 h-4" />}
                label="Create"
              />
              <NavButton
                active={view === "gallery"}
                onClick={() => setView("gallery")}
                icon={<History className="w-4 h-4" />}
                label={`Gallery${games.length > 0 ? ` (${games.length})` : ""}`}
              />
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {view === "generate" && (
          <GameGenerator
            onGameCreated={handleGameCreated}
            loading={loading}
            setLoading={setLoading}
          />
        )}

        {view === "play" && activeGame && (
          <GamePlayer
            game={activeGame}
            onBack={() => setView("generate")}
          />
        )}

        {view === "gallery" && (
          <GameGallery
            games={games}
            onPlay={handlePlay}
            onDelete={handleDelete}
          />
        )}
      </main>
    </div>
  );
}

function NavButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
        active
          ? "bg-slate-800 text-white shadow-inner"
          : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
