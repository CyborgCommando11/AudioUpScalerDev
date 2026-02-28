export type GameType = 'platformer' | 'shooter' | 'snake' | 'breakout';

export const GAME_TYPES: GameType[] = ['platformer', 'shooter', 'snake', 'breakout'];

export const GAME_TYPE_LABELS: Record<GameType, string> = {
  platformer: 'Platformer',
  shooter: 'Space Shooter',
  snake: 'Snake',
  breakout: 'Breakout',
};

export const GAME_TYPE_DESCRIPTIONS: Record<GameType, string> = {
  platformer: 'Jump between platforms, collect coins, avoid enemies',
  shooter: 'Blast through waves of enemies in deep space',
  snake: 'Eat, grow, and survive in a grid world',
  breakout: 'Smash bricks with a bouncing ball',
};

export const GAME_TYPE_ICONS: Record<GameType, string> = {
  platformer: '\u{1F3C3}',
  shooter: '\u{1F680}',
  snake: '\u{1F40D}',
  breakout: '\u{1F9F1}',
};

export interface GeneSet {
  speed: number;
  gravity: number;
  difficulty: number;
  enemyCount: number;
  enemySpeed: number;
  powerUpFreq: number;
  colorHue: number;
  colorSaturation: number;
  mapSize: number;
  playerSize: number;
  projectileSpeed: number;
  obstacleFreq: number;
  rewardValue: number;
  particleIntensity: number;
}

export interface GameGenome {
  id: string;
  type: GameType;
  generation: number;
  fitness: number;
  genes: GeneSet;
  name: string;
  createdAt: number;
}

export const GENE_KEYS: (keyof GeneSet)[] = [
  'speed', 'gravity', 'difficulty', 'enemyCount', 'enemySpeed',
  'powerUpFreq', 'colorHue', 'colorSaturation', 'mapSize', 'playerSize',
  'projectileSpeed', 'obstacleFreq', 'rewardValue', 'particleIntensity',
];

export const GENE_LABELS: Record<keyof GeneSet, string> = {
  speed: 'Speed',
  gravity: 'Gravity',
  difficulty: 'Difficulty',
  enemyCount: 'Enemy Count',
  enemySpeed: 'Enemy Speed',
  powerUpFreq: 'Power-Ups',
  colorHue: 'Color Hue',
  colorSaturation: 'Saturation',
  mapSize: 'Map Size',
  playerSize: 'Player Size',
  projectileSpeed: 'Projectile Speed',
  obstacleFreq: 'Obstacles',
  rewardValue: 'Reward Value',
  particleIntensity: 'Particle FX',
};

const ADJECTIVES = [
  'Cosmic', 'Neon', 'Quantum', 'Cyber', 'Ultra', 'Hyper', 'Mega',
  'Turbo', 'Pixel', 'Retro', 'Stellar', 'Phantom', 'Shadow', 'Crystal',
  'Thunder', 'Plasma', 'Nova', 'Vortex', 'Blaze', 'Frost',
];

const NOUNS = [
  'Runner', 'Blaster', 'Quest', 'Strike', 'Arena', 'Rush', 'Wave',
  'Storm', 'Dash', 'Force', 'Realm', 'Zone', 'Core', 'Pulse',
  'Surge', 'Fury', 'Drift', 'Edge', 'Flow', 'Grid',
];

function generateId(): string {
  return Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
}

function generateName(genes: GeneSet): string {
  const adjIdx = Math.floor(genes.colorHue * ADJECTIVES.length) % ADJECTIVES.length;
  const nounIdx = Math.floor(genes.speed * NOUNS.length) % NOUNS.length;
  return `${ADJECTIVES[adjIdx]} ${NOUNS[nounIdx]}`;
}

export function createRandomGenome(type?: GameType): GameGenome {
  const selectedType = type || GAME_TYPES[Math.floor(Math.random() * GAME_TYPES.length)];

  const genes = {} as GeneSet;
  for (const key of GENE_KEYS) {
    genes[key] = Math.random();
  }

  return {
    id: generateId(),
    type: selectedType,
    generation: 0,
    fitness: 0,
    genes,
    name: generateName(genes),
    createdAt: Date.now(),
  };
}

export function cloneGenome(genome: GameGenome): GameGenome {
  return {
    ...genome,
    id: generateId(),
    genes: { ...genome.genes },
    createdAt: Date.now(),
  };
}

export function genomeToVector(genome: GameGenome): number[] {
  return GENE_KEYS.map(key => genome.genes[key]);
}
