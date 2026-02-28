import { type GameGenome } from '../ai/genome';
import { type GameInstance } from './types';
import { createPlatformer } from './platformer';
import { createShooter } from './shooter';
import { createSnake } from './snake';
import { createBreakout } from './breakout';

export function createGame(canvas: HTMLCanvasElement, genome: GameGenome): GameInstance {
  switch (genome.type) {
    case 'platformer': return createPlatformer(canvas, genome);
    case 'shooter': return createShooter(canvas, genome);
    case 'snake': return createSnake(canvas, genome);
    case 'breakout': return createBreakout(canvas, genome);
    default: return createPlatformer(canvas, genome);
  }
}
