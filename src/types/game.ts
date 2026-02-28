export interface GameConfig {
  id: string;
  name: string;
  type: GameType;
  description: string;
  thumbnail: string;
  difficulty: number;
  speed: number;
  colors: GameColors;
  canvasWidth: number;
  canvasHeight: number;
  aiEnabled: boolean;
  aiDifficulty: number;
  customParams: Record<string, number | string | boolean>;
}

export type GameType = 'snake' | 'pong' | 'space-invaders' | 'breakout';

export interface GameColors {
  background: string;
  primary: string;
  secondary: string;
  accent: string;
  text: string;
}

export interface GameState {
  score: number;
  level: number;
  lives: number;
  isRunning: boolean;
  isPaused: boolean;
  isGameOver: boolean;
  aiScore?: number;
  fps: number;
}

export interface GameEngine {
  init(canvas: HTMLCanvasElement, config: GameConfig): void;
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  destroy(): void;
  getState(): GameState;
  onStateChange(callback: (state: GameState) => void): void;
}

export interface AIModel {
  predict(input: number[]): number[];
  train(inputs: number[][], outputs: number[][]): Promise<void>;
  save(): Promise<void>;
  load(): Promise<void>;
}

export interface SavedGame {
  id: string;
  config: GameConfig;
  highScore: number;
  createdAt: string;
  lastPlayed: string;
}

export const DEFAULT_COLORS: GameColors = {
  background: '#0f0f23',
  primary: '#00ff88',
  secondary: '#ff6b6b',
  accent: '#4ecdc4',
  text: '#ffffff',
};

export const GAME_TEMPLATES: Omit<GameConfig, 'id'>[] = [
  {
    name: 'Neural Snake',
    type: 'snake',
    description: 'Classic snake game with an AI opponent that learns your patterns and competes against you.',
    thumbnail: '🐍',
    difficulty: 3,
    speed: 5,
    colors: { ...DEFAULT_COLORS, primary: '#00ff88', secondary: '#ff4444' },
    canvasWidth: 600,
    canvasHeight: 600,
    aiEnabled: true,
    aiDifficulty: 5,
    customParams: { gridSize: 20, growthRate: 1 },
  },
  {
    name: 'AI Pong',
    type: 'pong',
    description: 'Face off against a neural network opponent that adapts to your play style in real-time.',
    thumbnail: '🏓',
    difficulty: 4,
    speed: 6,
    colors: { ...DEFAULT_COLORS, primary: '#4ecdc4', secondary: '#ff6b9d' },
    canvasWidth: 800,
    canvasHeight: 500,
    aiEnabled: true,
    aiDifficulty: 5,
    customParams: { paddleSize: 80, ballSpeed: 5 },
  },
  {
    name: 'Galactic Invaders',
    type: 'space-invaders',
    description: 'Defend Earth from waves of AI-controlled invaders with emergent swarm behavior.',
    thumbnail: '👾',
    difficulty: 5,
    speed: 4,
    colors: { ...DEFAULT_COLORS, primary: '#ff6b6b', accent: '#ffd93d' },
    canvasWidth: 700,
    canvasHeight: 600,
    aiEnabled: true,
    aiDifficulty: 5,
    customParams: { rows: 5, cols: 8, bulletSpeed: 7 },
  },
  {
    name: 'Quantum Breakout',
    type: 'breakout',
    description: 'Smash bricks with AI-assisted paddle control and adaptive level generation.',
    thumbnail: '🧱',
    difficulty: 3,
    speed: 5,
    colors: { ...DEFAULT_COLORS, primary: '#a855f7', accent: '#ec4899' },
    canvasWidth: 700,
    canvasHeight: 600,
    aiEnabled: true,
    aiDifficulty: 5,
    customParams: { rows: 6, cols: 10, paddleWidth: 100 },
  },
];
