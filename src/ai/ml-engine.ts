/**
 * ML Engine — orchestrates neural networks for game customization.
 *
 * PreferenceNetwork: learns user preferences to recommend game parameters.
 * DifficultyBalancer: adjusts difficulty curve based on predicted skill.
 * MechanicsRecommender: suggests mechanic combinations from description embeddings.
 */

import { NeuralNetwork } from './neural-network';

// ─── Feature Encoding ────────────────────────────────────────────────

const MECHANIC_KEYS = [
  'shooting', 'collecting', 'dodging', 'platforming', 'chasing',
  'building', 'racing', 'puzzle', 'survival', 'tower-defense',
] as const;

export type Mechanic = typeof MECHANIC_KEYS[number];

const THEME_KEYS = [
  'space', 'ocean', 'forest', 'fire', 'neon', 'retro', 'candy', 'dark', 'ice', 'desert',
] as const;

export type Theme = typeof THEME_KEYS[number];

export interface GameBlueprint {
  mechanics: Mechanic[];
  theme: Theme;
  playerSpeed: number;
  playerSize: number;
  enemyCount: number;
  enemySpeed: number;
  enemyAI: 'random' | 'chase' | 'patrol' | 'swarm' | 'sniper';
  gravity: number;
  friction: number;
  hasPowerUps: boolean;
  powerUpTypes: string[];
  hasParticles: boolean;
  particleDensity: number;
  colorPrimary: string;
  colorSecondary: string;
  colorAccent: string;
  colorBg: string;
  difficultyRamp: number;
  startingLives: number;
  scoreMultiplier: number;
}

// ─── Keyword-to-Mechanic Mapping ─────────────────────────────────────

const KEYWORD_MECHANIC_MAP: Record<string, Mechanic[]> = {
  shoot: ['shooting'], gun: ['shooting'], bullet: ['shooting'], laser: ['shooting'],
  fire: ['shooting'], blast: ['shooting'], attack: ['shooting'], weapon: ['shooting'],
  collect: ['collecting'], coin: ['collecting'], gem: ['collecting'], pickup: ['collecting'],
  gather: ['collecting'], treasure: ['collecting'], loot: ['collecting'],
  dodge: ['dodging'], avoid: ['dodging'], evade: ['dodging'], escape: ['dodging'],
  obstacle: ['dodging'], survive: ['survival', 'dodging'],
  jump: ['platforming'], platform: ['platforming'], climb: ['platforming'],
  run: ['platforming'], wall: ['platforming'], side: ['platforming'],
  chase: ['chasing'], follow: ['chasing'], pursue: ['chasing'], hunt: ['chasing'],
  race: ['racing'], speed: ['racing'], fast: ['racing'],
  puzzle: ['puzzle'], match: ['puzzle'], solve: ['puzzle'],
  build: ['building'], place: ['building'], tower: ['tower-defense'],
  defend: ['tower-defense'], wave: ['tower-defense', 'survival'],
  endure: ['survival'], endless: ['survival'], last: ['survival'],
  space: ['shooting'], invader: ['shooting'], alien: ['shooting'],
  snake: ['collecting'], worm: ['collecting'], grow: ['collecting'],
  pong: ['dodging'], paddle: ['dodging'], bounce: ['dodging'],
  mario: ['platforming', 'collecting'],
};

const KEYWORD_THEME_MAP: Record<string, Theme> = {
  space: 'space', galaxy: 'space', star: 'space', cosmic: 'space', alien: 'space',
  ocean: 'ocean', sea: 'ocean', water: 'ocean', underwater: 'ocean', fish: 'ocean',
  forest: 'forest', tree: 'forest', nature: 'forest', jungle: 'forest', green: 'forest',
  fire: 'fire', lava: 'fire', flame: 'fire', inferno: 'fire', hell: 'fire',
  neon: 'neon', glow: 'neon', cyber: 'neon', tron: 'neon', synth: 'neon',
  retro: 'retro', pixel: 'retro', arcade: 'retro', classic: 'retro', '8bit': 'retro',
  candy: 'candy', sweet: 'candy', color: 'candy', rainbow: 'candy', bright: 'candy',
  dark: 'dark', shadow: 'dark', night: 'dark', noir: 'dark', horror: 'dark',
  ice: 'ice', snow: 'ice', winter: 'ice', frozen: 'ice', cold: 'ice',
  desert: 'desert', sand: 'desert', dry: 'desert', western: 'desert', dune: 'desert',
};

const THEME_COLORS: Record<Theme, { primary: string; secondary: string; accent: string; bg: string }> = {
  space:  { primary: '#00eeff', secondary: '#ff00ff', accent: '#ffff00', bg: '#0a0a2e' },
  ocean:  { primary: '#00bfff', secondary: '#00ff88', accent: '#ffffff', bg: '#001830' },
  forest: { primary: '#22cc44', secondary: '#88ff44', accent: '#ffdd00', bg: '#0a1a00' },
  fire:   { primary: '#ff4400', secondary: '#ffaa00', accent: '#ffffff', bg: '#1a0500' },
  neon:   { primary: '#ff00ff', secondary: '#00ffff', accent: '#ffff00', bg: '#0a0020' },
  retro:  { primary: '#ff5555', secondary: '#55ff55', accent: '#5555ff', bg: '#111111' },
  candy:  { primary: '#ff69b4', secondary: '#87ceeb', accent: '#ffd700', bg: '#1a0020' },
  dark:   { primary: '#888888', secondary: '#cc0000', accent: '#ffffff', bg: '#050505' },
  ice:    { primary: '#aaddff', secondary: '#ffffff', accent: '#88ccff', bg: '#0a1020' },
  desert: { primary: '#dda844', secondary: '#ff6600', accent: '#fff8cc', bg: '#1a1000' },
};

// ─── ML: Preference Network ─────────────────────────────────────────

const BLUEPRINT_FEATURES = 16;
const PREFERENCE_OUTPUTS = 10;

function blueprintToVector(bp: GameBlueprint): number[] {
  return [
    bp.mechanics.includes('shooting') ? 1 : 0,
    bp.mechanics.includes('collecting') ? 1 : 0,
    bp.mechanics.includes('dodging') ? 1 : 0,
    bp.mechanics.includes('platforming') ? 1 : 0,
    bp.mechanics.includes('survival') ? 1 : 0,
    bp.playerSpeed / 10,
    bp.playerSize / 50,
    bp.enemyCount / 20,
    bp.enemySpeed / 10,
    bp.gravity / 2,
    bp.friction,
    bp.hasPowerUps ? 1 : 0,
    bp.particleDensity,
    bp.difficultyRamp / 3,
    bp.startingLives / 5,
    bp.scoreMultiplier / 5,
  ];
}

export class PreferenceNetwork {
  private nn: NeuralNetwork;
  private history: { input: number[]; rating: number }[] = [];

  constructor() {
    this.nn = new NeuralNetwork([BLUEPRINT_FEATURES, 24, 16, PREFERENCE_OUTPUTS], 0.05);
    this.warmUp();
  }

  private warmUp() {
    for (let i = 0; i < 200; i++) {
      const input = Array.from({ length: BLUEPRINT_FEATURES }, () => Math.random());
      const target = Array.from({ length: PREFERENCE_OUTPUTS }, () => Math.random());
      this.nn.train(input, target);
    }
  }

  predict(blueprint: GameBlueprint): number[] {
    return this.nn.predict(blueprintToVector(blueprint));
  }

  recordChoice(blueprint: GameBlueprint, rating: number) {
    const input = blueprintToVector(blueprint);
    this.history.push({ input, rating });

    const target = Array.from({ length: PREFERENCE_OUTPUTS }, () =>
      Math.min(1, Math.max(0, rating / 5))
    );

    for (let i = 0; i < 10; i++) {
      this.nn.train(input, target);
    }
  }

  suggestAdjustments(blueprint: GameBlueprint): Partial<GameBlueprint> {
    const scores = this.predict(blueprint);
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;

    const suggestions: Partial<GameBlueprint> = {};
    if (scores[0] > 0.7 && !blueprint.mechanics.includes('shooting')) {
      suggestions.mechanics = [...blueprint.mechanics, 'shooting'];
    }
    if (scores[5] > avg * 1.2) {
      suggestions.playerSpeed = Math.min(10, blueprint.playerSpeed * 1.15);
    }
    if (scores[7] > avg * 1.1) {
      suggestions.enemyCount = Math.min(20, blueprint.enemyCount + 2);
    }
    if (scores[3] > 0.6) {
      suggestions.hasPowerUps = true;
    }
    if (scores[8] > 0.65) {
      suggestions.hasParticles = true;
      suggestions.particleDensity = Math.min(1, blueprint.particleDensity + 0.2);
    }
    return suggestions;
  }
}

// ─── ML: Difficulty Balancer ─────────────────────────────────────────

export class DifficultyBalancer {
  private nn: NeuralNetwork;

  constructor() {
    this.nn = new NeuralNetwork([4, 12, 8, 3], 0.08);
    this.train();
  }

  private train() {
    const data = [
      { input: [0.1, 0.2, 0.1, 0.3], target: [0.3, 0.2, 0.5] },
      { input: [0.5, 0.5, 0.5, 0.5], target: [0.5, 0.5, 0.5] },
      { input: [0.9, 0.8, 0.9, 0.7], target: [0.8, 0.7, 0.3] },
      { input: [0.3, 0.7, 0.2, 0.8], target: [0.4, 0.6, 0.4] },
      { input: [0.7, 0.3, 0.8, 0.4], target: [0.6, 0.4, 0.5] },
    ];
    for (let epoch = 0; epoch < 500; epoch++) {
      for (const { input, target } of data) {
        this.nn.train(input, target);
      }
    }
  }

  balance(
    currentDifficulty: number,
    playerSkill: number,
    survivalTime: number,
    scoreRate: number
  ): { enemySpeed: number; spawnRate: number; powerUpChance: number } {
    const output = this.nn.predict([currentDifficulty, playerSkill, survivalTime, scoreRate]);
    return {
      enemySpeed: output[0] * 8 + 1,
      spawnRate: output[1] * 2 + 0.3,
      powerUpChance: output[2],
    };
  }
}

// ─── NLP: Description Analysis ───────────────────────────────────────

export function analyzeDescription(text: string): {
  mechanics: Mechanic[];
  theme: Theme;
  intensity: number;
  complexity: number;
} {
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/);

  const mechanicScores = new Map<Mechanic, number>();
  for (const word of words) {
    for (const [keyword, mechanics] of Object.entries(KEYWORD_MECHANIC_MAP)) {
      if (word.includes(keyword) || keyword.includes(word)) {
        for (const m of mechanics) {
          mechanicScores.set(m, (mechanicScores.get(m) || 0) + 1);
        }
      }
    }
  }

  const mechanics = [...mechanicScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([m]) => m);

  if (mechanics.length === 0) {
    mechanics.push('shooting', 'dodging');
  }

  let theme: Theme = 'neon';
  for (const word of words) {
    if (KEYWORD_THEME_MAP[word]) {
      theme = KEYWORD_THEME_MAP[word];
      break;
    }
  }

  const intensityWords = ['fast', 'intense', 'extreme', 'rapid', 'crazy', 'insane', 'hard', 'brutal'];
  const calmWords = ['slow', 'calm', 'easy', 'simple', 'relaxed', 'chill', 'gentle'];
  let intensity = 0.5;
  for (const w of words) {
    if (intensityWords.includes(w)) intensity = Math.min(1, intensity + 0.15);
    if (calmWords.includes(w)) intensity = Math.max(0, intensity - 0.15);
  }

  const complexWords = ['complex', 'advanced', 'multi', 'combo', 'variety', 'many', 'lots', 'everything'];
  const simpleWords = ['simple', 'basic', 'minimal', 'clean', 'pure'];
  let complexity = 0.5;
  for (const w of words) {
    if (complexWords.includes(w)) complexity = Math.min(1, complexity + 0.15);
    if (simpleWords.includes(w)) complexity = Math.max(0, complexity - 0.15);
  }

  return { mechanics, theme, intensity, complexity };
}

// ─── Blueprint Builder ───────────────────────────────────────────────

export function buildBlueprint(
  description: string,
  overrides?: Partial<GameBlueprint>
): GameBlueprint {
  const analysis = analyzeDescription(description);
  const colors = THEME_COLORS[analysis.theme];

  const base: GameBlueprint = {
    mechanics: analysis.mechanics,
    theme: analysis.theme,
    playerSpeed: 3 + analysis.intensity * 4,
    playerSize: 20 + (1 - analysis.intensity) * 15,
    enemyCount: Math.round(3 + analysis.complexity * 10),
    enemySpeed: 1.5 + analysis.intensity * 4,
    enemyAI: analysis.intensity > 0.7 ? 'swarm' : analysis.intensity > 0.4 ? 'chase' : 'patrol',
    gravity: analysis.mechanics.includes('platforming') ? 0.6 : 0,
    friction: 0.98,
    hasPowerUps: analysis.complexity > 0.4,
    powerUpTypes: analysis.complexity > 0.6
      ? ['shield', 'speed', 'multishot', 'magnet', 'slowmo']
      : analysis.complexity > 0.3
        ? ['shield', 'speed', 'multishot']
        : ['shield'],
    hasParticles: true,
    particleDensity: 0.3 + analysis.intensity * 0.5,
    colorPrimary: colors.primary,
    colorSecondary: colors.secondary,
    colorAccent: colors.accent,
    colorBg: colors.bg,
    difficultyRamp: 0.5 + analysis.intensity,
    startingLives: analysis.intensity > 0.7 ? 1 : 3,
    scoreMultiplier: 1,
  };

  if (overrides) {
    return { ...base, ...overrides };
  }
  return base;
}

export function getThemeColors(theme: Theme) {
  return THEME_COLORS[theme];
}

export { MECHANIC_KEYS, THEME_KEYS, THEME_COLORS };
