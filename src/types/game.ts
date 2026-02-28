export interface GameConfig {
  id: string;
  title: string;
  description: string;
  type: GameType;
  difficulty: 'easy' | 'medium' | 'hard';
  aiFeatures: string[];
  thumbnail?: string;
}

export type GameType =
  | 'snake'
  | 'pong'
  | 'space-invaders'
  | 'platformer'
  | 'custom';

export interface GeneratedGame {
  id: string;
  title: string;
  description: string;
  code: string;
  timestamp: number;
}

export interface NeuralNetworkConfig {
  inputSize: number;
  hiddenLayers: number[];
  outputSize: number;
  learningRate: number;
}

export interface GameState {
  score: number;
  level: number;
  isRunning: boolean;
  isPaused: boolean;
  gameOver: boolean;
}

export interface Vector2D {
  x: number;
  y: number;
}

export interface Particle {
  position: Vector2D;
  velocity: Vector2D;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}
