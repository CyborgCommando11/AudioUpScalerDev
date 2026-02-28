import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PORT = process.env.PORT || 3000;
const DATA_DIR = join(__dirname, 'data');

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json());

const distPath = join(__dirname, '..', 'dist');
app.use(express.static(distPath));

function loadGames() {
  const file = join(DATA_DIR, 'games.json');
  if (!existsSync(file)) return [];
  return JSON.parse(readFileSync(file, 'utf-8'));
}

function saveGames(games) {
  writeFileSync(join(DATA_DIR, 'games.json'), JSON.stringify(games, null, 2));
}

app.get('/api/games', (_req, res) => {
  res.json(loadGames());
});

app.post('/api/games', (req, res) => {
  const games = loadGames();
  const game = { ...req.body, createdAt: new Date().toISOString() };
  games.push(game);
  saveGames(games);
  res.status(201).json(game);
});

app.get('/api/games/:id', (req, res) => {
  const games = loadGames();
  const game = games.find((g) => g.id === req.params.id);
  if (!game) return res.status(404).json({ error: 'Game not found' });
  res.json(game);
});

app.delete('/api/games/:id', (req, res) => {
  let games = loadGames();
  const before = games.length;
  games = games.filter((g) => g.id !== req.params.id);
  if (games.length === before) return res.status(404).json({ error: 'Game not found' });
  saveGames(games);
  res.json({ success: true });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/{*splat}', (_req, res) => {
  const indexPath = join(distPath, 'index.html');
  if (existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).json({
      error: 'Frontend not built. Run `npm run build` first, or use `npm run dev` for development.',
    });
  }
});

app.listen(PORT, () => {
  console.log(`\n  NeuralPlay Server running at http://localhost:${PORT}`);
  console.log(`  API endpoints:`);
  console.log(`    GET    /api/health`);
  console.log(`    GET    /api/games`);
  console.log(`    POST   /api/games`);
  console.log(`    GET    /api/games/:id`);
  console.log(`    DELETE /api/games/:id\n`);
});
