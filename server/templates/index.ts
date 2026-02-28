import { GameType } from '../ai/classifier.js';
import { ExtractedParams } from '../ai/nlp.js';
import { generateSnakeGame } from './snake.js';
import { generatePongGame } from './pong.js';
import { generateBreakoutGame } from './breakout.js';
import { generatePlatformerGame } from './platformer.js';
import { generateShooterGame } from './shooter.js';
import { generateMemoryGame } from './memory.js';
import { generateFlappyGame } from './flappy.js';
import { generateRacingGame } from './racing.js';

const generators: Record<GameType, (params: ExtractedParams) => string> = {
  snake: generateSnakeGame,
  pong: generatePongGame,
  breakout: generateBreakoutGame,
  platformer: generatePlatformerGame,
  shooter: generateShooterGame,
  memory: generateMemoryGame,
  flappy: generateFlappyGame,
  racing: generateRacingGame,
};

export function generateGame(type: GameType, params: ExtractedParams): string {
  const generator = generators[type];
  if (!generator) {
    throw new Error(`Unknown game type: ${type}`);
  }
  return generator(params);
}

export const GAME_TYPE_INFO: Record<GameType, { label: string; description: string; emoji: string }> = {
  snake: { label: 'Snake', description: 'Eat food and grow longer without hitting yourself', emoji: '🐍' },
  pong: { label: 'Pong', description: 'Classic paddle ball game against AI opponent', emoji: '🏓' },
  breakout: { label: 'Breakout', description: 'Destroy bricks with a bouncing ball', emoji: '🧱' },
  platformer: { label: 'Platformer', description: 'Jump and run through obstacle courses', emoji: '🏃' },
  shooter: { label: 'Space Shooter', description: 'Defend against waves of enemies', emoji: '🚀' },
  memory: { label: 'Memory Match', description: 'Find matching pairs of cards', emoji: '🧠' },
  flappy: { label: 'Flappy Bird', description: 'Tap to fly through gaps', emoji: '🐦' },
  racing: { label: 'Racing', description: 'Dodge traffic on an endless road', emoji: '🏎️' },
};
