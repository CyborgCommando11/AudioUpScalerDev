import { tokenize, termFrequency, cosineSimilarity, ngrams } from './nlp.js';

export type GameType =
  | 'snake'
  | 'pong'
  | 'breakout'
  | 'platformer'
  | 'shooter'
  | 'memory'
  | 'flappy'
  | 'racing';

interface GameProfile {
  type: GameType;
  label: string;
  description: string;
  keywords: string[];
  weight: number;
}

const GAME_PROFILES: GameProfile[] = [
  {
    type: 'snake',
    label: 'Snake',
    description: 'Classic snake game where you eat food and grow longer',
    keywords: [
      'snake', 'grow', 'eat', 'food', 'tail', 'worm', 'slither',
      'collect', 'pellet', 'length', 'grid', 'classic snake',
      'nokia', 'trail', 'body', 'segments',
    ],
    weight: 1.0,
  },
  {
    type: 'pong',
    label: 'Pong',
    description: 'Table tennis paddle ball game',
    keywords: [
      'pong', 'paddle', 'ball', 'tennis', 'table tennis', 'ping pong',
      'bounce', 'volley', 'opponent', 'rally', 'bat', 'two player',
      'versus', 'score', 'net',
    ],
    weight: 1.0,
  },
  {
    type: 'breakout',
    label: 'Breakout',
    description: 'Break bricks with a bouncing ball and paddle',
    keywords: [
      'breakout', 'brick', 'bricks', 'arkanoid', 'block', 'blocks',
      'paddle', 'bounce', 'destroy', 'smash', 'break', 'wall',
      'breaker', 'ball', 'rows', 'levels', 'powerup',
    ],
    weight: 1.0,
  },
  {
    type: 'platformer',
    label: 'Platformer',
    description: 'Side-scrolling jump and run platformer game',
    keywords: [
      'platformer', 'platform', 'jump', 'run', 'side scroll', 'mario',
      'hop', 'ledge', 'coins', 'obstacles', 'character', 'hero',
      'adventure', 'levels', 'climb', 'land', 'gravity',
    ],
    weight: 1.0,
  },
  {
    type: 'shooter',
    label: 'Space Shooter',
    description: 'Top-down space shooter with enemies and bullets',
    keywords: [
      'shooter', 'shoot', 'space', 'invader', 'invaders', 'bullet',
      'laser', 'enemy', 'enemies', 'spaceship', 'alien', 'fire',
      'weapon', 'attack', 'defend', 'galaga', 'asteroids', 'blast',
      'destroy', 'wave', 'boss',
    ],
    weight: 1.0,
  },
  {
    type: 'memory',
    label: 'Memory Match',
    description: 'Card matching memory puzzle game',
    keywords: [
      'memory', 'match', 'card', 'cards', 'flip', 'pair', 'pairs',
      'puzzle', 'matching', 'remember', 'brain', 'concentration',
      'find', 'hidden', 'reveal', 'tile', 'tiles',
    ],
    weight: 1.0,
  },
  {
    type: 'flappy',
    label: 'Flappy Bird',
    description: 'Tap to fly through gaps between pipes',
    keywords: [
      'flappy', 'bird', 'fly', 'flying', 'tap', 'pipe', 'pipes',
      'wings', 'gap', 'obstacle', 'flap', 'soar', 'glide',
      'sky', 'fall', 'hover',
    ],
    weight: 1.0,
  },
  {
    type: 'racing',
    label: 'Racing',
    description: 'Top-down racing game dodging obstacles on a road',
    keywords: [
      'racing', 'race', 'car', 'drive', 'driving', 'road', 'speed',
      'fast', 'dodge', 'traffic', 'vehicle', 'track', 'lane',
      'highway', 'avoid', 'crash', 'accelerate', 'overtake',
    ],
    weight: 1.0,
  },
];

interface NeuralWeights {
  inputToHidden: number[][];
  hiddenToOutput: number[];
  hiddenBias: number[];
  outputBias: number;
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-500, Math.min(500, x))));
}

function buildFeatureVector(tokens: string[], profile: GameProfile): number[] {
  const features: number[] = [];

  let exactMatches = 0;
  for (const kw of profile.keywords) {
    if (tokens.includes(kw)) exactMatches++;
  }
  features.push(exactMatches / Math.max(profile.keywords.length, 1));

  const bigramTokens = ngrams(tokens, 2);
  let bigramMatches = 0;
  for (const kw of profile.keywords) {
    if (kw.includes(' ') && bigramTokens.includes(kw)) bigramMatches++;
  }
  features.push(bigramMatches / Math.max(profile.keywords.length, 1));

  const tokenTF = termFrequency(tokens);
  const profileTF = termFrequency(profile.keywords);
  features.push(cosineSimilarity(tokenTF, profileTF));

  let partialMatches = 0;
  for (const token of tokens) {
    for (const kw of profile.keywords) {
      if (kw.startsWith(token) || token.startsWith(kw)) {
        partialMatches++;
        break;
      }
    }
  }
  features.push(partialMatches / Math.max(tokens.length, 1));

  const descTokens = tokenize(profile.description);
  const descTF = termFrequency(descTokens);
  features.push(cosineSimilarity(tokenTF, descTF));

  return features;
}

function createNeuralWeights(): NeuralWeights {
  const hiddenSize = 4;
  const inputSize = 5;

  return {
    inputToHidden: [
      [2.5, 1.8, 3.0, 1.5, 2.0],
      [1.5, 2.2, 2.5, 1.8, 1.5],
      [2.0, 1.5, 2.8, 2.0, 2.2],
      [1.2, 1.0, 1.5, 2.5, 1.8],
    ],
    hiddenBias: [-1.0, -0.8, -0.5, -0.3],
    hiddenToOutput: [1.5, 1.2, 1.8, 1.0],
    outputBias: -2.0,
  };
}

function neuralScore(features: number[], weights: NeuralWeights): number {
  const hidden = weights.inputToHidden.map((row, i) => {
    const sum = row.reduce((acc, w, j) => acc + w * features[j], 0) + weights.hiddenBias[i];
    return sigmoid(sum);
  });

  const output = hidden.reduce((acc, h, i) => acc + h * weights.hiddenToOutput[i], 0) + weights.outputBias;
  return sigmoid(output);
}

export interface ClassificationResult {
  type: GameType;
  label: string;
  confidence: number;
  scores: { type: GameType; label: string; score: number }[];
}

export function classifyGameType(prompt: string): ClassificationResult {
  const tokens = tokenize(prompt);
  const weights = createNeuralWeights();

  const scores = GAME_PROFILES.map(profile => {
    const features = buildFeatureVector(tokens, profile);
    const nn = neuralScore(features, weights);
    const cosineScore = features[2];
    const exactScore = features[0];

    const combined = (nn * 0.4 + cosineScore * 0.35 + exactScore * 0.25) * profile.weight;

    return {
      type: profile.type,
      label: profile.label,
      score: combined,
    };
  });

  scores.sort((a, b) => b.score - a.score);

  const best = scores[0];
  const totalScore = scores.reduce((sum, s) => sum + s.score, 0);
  const confidence = totalScore > 0 ? best.score / totalScore : 1 / scores.length;

  if (best.score < 0.05) {
    const fallbackTypes: GameType[] = ['snake', 'breakout', 'platformer', 'shooter', 'pong'];
    const randomType = fallbackTypes[Math.floor(Math.random() * fallbackTypes.length)];
    const profile = GAME_PROFILES.find(p => p.type === randomType)!;
    return {
      type: randomType,
      label: profile.label,
      confidence: 0.3,
      scores,
    };
  }

  return {
    type: best.type,
    label: best.label,
    confidence: Math.min(confidence * 2, 1),
    scores,
  };
}
