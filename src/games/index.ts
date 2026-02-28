import { GameType, GameEngine } from '../types/game';
import { SnakeGame } from './SnakeGame';
import { PongGame } from './PongGame';
import { SpaceInvadersGame } from './SpaceInvadersGame';
import { BreakoutGame } from './BreakoutGame';

export function createGame(type: GameType): GameEngine {
  switch (type) {
    case 'snake':
      return new SnakeGame();
    case 'pong':
      return new PongGame();
    case 'space-invaders':
      return new SpaceInvadersGame();
    case 'breakout':
      return new BreakoutGame();
  }
}
