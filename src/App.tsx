import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { GalleryPage } from './pages/GalleryPage';
import { GameBuilderPage } from './pages/GameBuilderPage';
import { GamePlayerPage } from './pages/GamePlayerPage';

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-950 text-white">
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/builder" element={<GameBuilderPage />} />
          <Route path="/play/:id" element={<GamePlayerPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
