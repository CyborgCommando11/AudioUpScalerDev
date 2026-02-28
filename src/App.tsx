import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import GamesPage from './pages/GamesPage';
import GeneratorPage from './pages/GeneratorPage';
import PlayPage from './pages/PlayPage';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/games" element={<GamesPage />} />
        <Route path="/generator" element={<GeneratorPage />} />
        <Route path="/play/:gameId" element={<PlayPage />} />
      </Routes>
    </Layout>
  );
}
