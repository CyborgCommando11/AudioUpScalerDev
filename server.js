import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.use(express.static(join(__dirname, 'dist')));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    platform: 'GameForge AI',
    version: '1.0.0',
    features: [
      'Neural Network AI opponents',
      'AI Game Generator (text-to-game)',
      'Procedural content generation',
      'Genetic algorithm evolution',
      '4 pre-built AI games',
    ],
  });
});

app.get('/{*splat}', (_req, res) => {
  res.sendFile(join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  GameForge AI Platform`);
  console.log(`  =====================`);
  console.log(`  Server running at http://localhost:${PORT}`);
  console.log(`  `);
  console.log(`  Pages:`);
  console.log(`    Home:       http://localhost:${PORT}/`);
  console.log(`    AI Games:   http://localhost:${PORT}/games`);
  console.log(`    Generator:  http://localhost:${PORT}/generator`);
  console.log(`    Snake AI:   http://localhost:${PORT}/play/snake`);
  console.log(`    Pong AI:    http://localhost:${PORT}/play/pong`);
  console.log(`    Shooter:    http://localhost:${PORT}/play/space-invaders`);
  console.log(`    Platformer: http://localhost:${PORT}/play/platformer`);
  console.log();
});
