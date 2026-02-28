import { Router, Request, Response } from 'express';
import { generateGameFromPrompt, GeneratedGame } from '../ai/generator.js';
import { GAME_TYPE_INFO } from '../templates/index.js';

const router = Router();

const gameStore: GeneratedGame[] = [];

router.post('/generate', (req: Request, res: Response) => {
  try {
    const { prompt } = req.body;

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length < 3) {
      res.status(400).json({ error: 'Please provide a game description (at least 3 characters).' });
      return;
    }

    const game = generateGameFromPrompt(prompt.trim());
    gameStore.unshift(game);

    if (gameStore.length > 50) {
      gameStore.length = 50;
    }

    res.json({
      id: game.id,
      prompt: game.prompt,
      gameType: game.gameType,
      gameLabel: game.gameLabel,
      gameEmoji: game.gameEmoji,
      gameDescription: game.gameDescription,
      confidence: game.classification.confidence,
      scores: game.classification.scores,
      params: game.params,
      createdAt: game.createdAt,
    });
  } catch (err) {
    console.error('Generation error:', err);
    res.status(500).json({ error: 'Failed to generate game. Please try again.' });
  }
});

router.get('/games', (_req: Request, res: Response) => {
  res.json(
    gameStore.map(g => ({
      id: g.id,
      prompt: g.prompt,
      gameType: g.gameType,
      gameLabel: g.gameLabel,
      gameEmoji: g.gameEmoji,
      gameDescription: g.gameDescription,
      confidence: g.classification.confidence,
      params: g.params,
      createdAt: g.createdAt,
    }))
  );
});

router.get('/games/:id', (req: Request, res: Response) => {
  const game = gameStore.find(g => g.id === req.params.id);
  if (!game) {
    res.status(404).json({ error: 'Game not found' });
    return;
  }
  res.json({
    id: game.id,
    prompt: game.prompt,
    gameType: game.gameType,
    gameLabel: game.gameLabel,
    gameEmoji: game.gameEmoji,
    gameDescription: game.gameDescription,
    confidence: game.classification.confidence,
    params: game.params,
    createdAt: game.createdAt,
  });
});

router.get('/games/:id/play', (req: Request, res: Response) => {
  const game = gameStore.find(g => g.id === req.params.id);
  if (!game) {
    res.status(404).send('<h1>Game not found</h1>');
    return;
  }
  res.setHeader('Content-Type', 'text/html');
  res.send(game.html);
});

router.get('/game-types', (_req: Request, res: Response) => {
  res.json(GAME_TYPE_INFO);
});

export default router;
