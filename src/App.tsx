import { useState, useCallback, useEffect } from 'react';
import { type GameGenome } from './ai/genome';
import { GameGenerator } from './ai/generator';
import { useRouter } from './hooks/useRouter';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { GeneratorPage } from './pages/GeneratorPage';
import { PlayPage } from './pages/PlayPage';
import { GalleryPage } from './pages/GalleryPage';
import { LabPage } from './pages/LabPage';

function App() {
  const [route, navigate] = useRouter();
  const [games, setGames] = useState<GameGenome[]>([]);
  const [activeGame, setActiveGame] = useState<GameGenome | null>(null);
  const [generator] = useState(() => new GameGenerator());

  useEffect(() => {
    const initial: GameGenome[] = [];
    const types = ['platformer', 'shooter', 'snake', 'breakout'] as const;
    for (const type of types) {
      initial.push(generator.quickGenerate(type));
    }
    setGames(initial);
  }, [generator]);

  const handleGameGenerated = useCallback((genome: GameGenome) => {
    setGames(prev => [genome, ...prev]);
    setActiveGame(genome);
  }, []);

  const handlePlay = useCallback((genome: GameGenome) => {
    setActiveGame(genome);
    navigate('#/play/' + genome.id);
  }, [navigate]);

  const handleMutate = useCallback((genome: GameGenome) => {
    setGames(prev => [genome, ...prev]);
    setActiveGame(genome);
  }, []);

  const renderPage = () => {
    switch (route.page) {
      case 'home':
        return <HomePage onNavigate={navigate} />;
      case 'generate':
        return (
          <GeneratorPage
            generator={generator}
            onGameGenerated={handleGameGenerated}
            onNavigate={navigate}
          />
        );
      case 'play':
        return (
          <PlayPage
            game={activeGame}
            generator={generator}
            onMutate={handleMutate}
            onNavigate={navigate}
          />
        );
      case 'gallery':
        return (
          <GalleryPage
            games={games}
            onPlay={handlePlay}
            onNavigate={navigate}
          />
        );
      case 'lab':
        return (
          <LabPage
            onPlay={handlePlay}
            onNavigate={navigate}
          />
        );
      default:
        return <HomePage onNavigate={navigate} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar currentPage={route.page} onNavigate={navigate} />
      {renderPage()}
    </div>
  );
}

export default App;
