import * as tf from '@tensorflow/tfjs';
import { GameConfig, GameType, DEFAULT_COLORS } from '../types/game';

/**
 * ML-powered game configuration generator.
 * Uses a neural network to produce balanced, fun game parameters
 * from high-level user preferences.
 */
export class GameGenerator {
  private model: tf.Sequential | null = null;
  private ready = false;

  constructor() {
    this.buildModel();
  }

  private buildModel() {
    this.model = tf.sequential();

    this.model.add(
      tf.layers.dense({
        inputShape: [8],
        units: 32,
        activation: 'relu',
        kernelInitializer: 'glorotUniform',
      })
    );

    this.model.add(
      tf.layers.dense({ units: 24, activation: 'relu' })
    );

    this.model.add(
      tf.layers.dense({ units: 16, activation: 'relu' })
    );

    this.model.add(
      tf.layers.dense({ units: 10, activation: 'sigmoid' })
    );

    this.model.compile({
      optimizer: tf.train.adam(0.01),
      loss: 'meanSquaredError',
    });

    this.trainOnDesignKnowledge();
  }

  private async trainOnDesignKnowledge() {
    const inputs: number[][] = [];
    const outputs: number[][] = [];

    const designRules: [number[], number[]][] = [
      // [gameType(0-3), difficulty(0-1), speed(0-1), aiLevel(0-1), complexity(0-1), chaos(0-1), playerSkill(0-1), funFactor(0-1)]
      // -> [adjustedDiff, adjustedSpeed, canvasScale, entityCount, aiReaction, powerUpFreq, colorVibrancy, particleDensity, scoreMultiplier, levelProgression]

      // Easy snake for beginners
      [[0, 0.2, 0.3, 0.3, 0.2, 0.1, 0.2, 0.8], [0.2, 0.3, 0.8, 0.3, 0.3, 0.7, 0.6, 0.4, 0.3, 0.2]],
      // Hard snake for experts
      [[0, 0.9, 0.8, 0.9, 0.8, 0.5, 0.9, 0.7], [0.9, 0.8, 1.0, 0.8, 0.9, 0.3, 0.8, 0.7, 0.9, 0.8]],
      // Casual pong
      [[1, 0.3, 0.4, 0.4, 0.3, 0.2, 0.3, 0.9], [0.3, 0.4, 0.9, 0.2, 0.4, 0.6, 0.7, 0.5, 0.4, 0.3]],
      // Competitive pong
      [[1, 0.8, 0.7, 0.8, 0.6, 0.4, 0.8, 0.8], [0.8, 0.7, 1.0, 0.4, 0.8, 0.4, 0.9, 0.6, 0.8, 0.7]],
      // Chill space invaders
      [[2, 0.2, 0.3, 0.3, 0.4, 0.2, 0.2, 0.8], [0.2, 0.3, 0.8, 0.4, 0.3, 0.8, 0.6, 0.5, 0.3, 0.2]],
      // Intense space invaders
      [[2, 0.9, 0.9, 0.9, 0.9, 0.8, 0.9, 0.6], [0.9, 0.9, 1.0, 0.9, 0.9, 0.2, 1.0, 0.9, 1.0, 0.9]],
      // Relaxing breakout
      [[3, 0.2, 0.3, 0.2, 0.3, 0.1, 0.2, 0.9], [0.2, 0.3, 0.8, 0.5, 0.2, 0.8, 0.5, 0.3, 0.3, 0.2]],
      // Challenging breakout
      [[3, 0.8, 0.7, 0.7, 0.7, 0.5, 0.8, 0.7], [0.8, 0.7, 1.0, 0.7, 0.7, 0.3, 0.8, 0.7, 0.8, 0.7]],
    ];

    for (const [inp, out] of designRules) {
      inputs.push(inp);
      outputs.push(out);

      for (let j = 0; j < 5; j++) {
        const noisyInput = inp.map((v) => Math.max(0, Math.min(1, v + (Math.random() - 0.5) * 0.15)));
        const noisyOutput = out.map((v) => Math.max(0, Math.min(1, v + (Math.random() - 0.5) * 0.08)));
        inputs.push(noisyInput);
        outputs.push(noisyOutput);
      }
    }

    if (this.model) {
      const xs = tf.tensor2d(inputs);
      const ys = tf.tensor2d(outputs);
      await this.model.fit(xs, ys, { epochs: 50, batchSize: 16, verbose: 0 });
      xs.dispose();
      ys.dispose();
    }
    this.ready = true;
  }

  generateConfig(params: {
    type: GameType;
    difficulty: number;
    speed: number;
    aiLevel: number;
    complexity?: number;
    chaos?: number;
    playerSkill?: number;
    funFactor?: number;
  }): GameConfig {
    const typeMap: Record<GameType, number> = {
      snake: 0,
      pong: 1,
      'space-invaders': 2,
      breakout: 3,
    };

    const input = [
      typeMap[params.type] / 3,
      params.difficulty / 10,
      params.speed / 10,
      params.aiLevel / 10,
      (params.complexity ?? 5) / 10,
      (params.chaos ?? 3) / 10,
      (params.playerSkill ?? 5) / 10,
      (params.funFactor ?? 8) / 10,
    ];

    let generatedParams = [0.5, 0.5, 0.8, 0.5, 0.5, 0.5, 0.7, 0.5, 0.5, 0.5];

    if (this.model && this.ready) {
      generatedParams = tf.tidy(() => {
        const inputTensor = tf.tensor2d([input]);
        const output = this.model!.predict(inputTensor) as tf.Tensor;
        return Array.from(output.dataSync());
      });
    }

    const adjustedDiff = generatedParams[0];
    const adjustedSpeed = generatedParams[1];
    const canvasScale = generatedParams[2];
    const entityCount = generatedParams[3];
    const aiReaction = generatedParams[4];
    const colorVibrancy = generatedParams[6];

    const names: Record<GameType, string[]> = {
      snake: ['Neural Serpent', 'Quantum Snake', 'AI Viper', 'Deep Slither', 'Synth Snake'],
      pong: ['Neural Rally', 'Quantum Pong', 'AI Smash', 'Deep Volley', 'Synth Paddle'],
      'space-invaders': ['Neural Defense', 'Quantum Blast', 'AI Armada', 'Deep Space', 'Synth Invaders'],
      breakout: ['Neural Breaker', 'Quantum Bricks', 'AI Crusher', 'Deep Break', 'Synth Blocks'],
    };

    const typeNames = names[params.type];
    const name = typeNames[Math.floor(Math.random() * typeNames.length)];

    const hue = Math.floor(colorVibrancy * 360);
    const primary = `hsl(${hue}, 80%, 60%)`;
    const secondary = `hsl(${(hue + 120) % 360}, 70%, 55%)`;
    const accent = `hsl(${(hue + 240) % 360}, 75%, 65%)`;

    const baseWidth = params.type === 'pong' ? 800 : 700;
    const baseHeight = params.type === 'pong' ? 500 : 600;
    const scale = 0.8 + canvasScale * 0.4;

    const customParams = this.getCustomParams(params.type, {
      entityCount,
      adjustedSpeed,
      adjustedDiff,
    });

    return {
      id: crypto.randomUUID(),
      name,
      type: params.type,
      description: `AI-generated ${params.type} game with ${Math.round(adjustedDiff * 10)}/10 difficulty and ${Math.round(aiReaction * 10)}/10 AI reaction`,
      thumbnail: { snake: '🐍', pong: '🏓', 'space-invaders': '👾', breakout: '🧱' }[params.type],
      difficulty: Math.round(adjustedDiff * 10),
      speed: Math.round(adjustedSpeed * 10),
      colors: {
        background: DEFAULT_COLORS.background,
        primary,
        secondary,
        accent,
        text: '#ffffff',
      },
      canvasWidth: Math.round(baseWidth * scale),
      canvasHeight: Math.round(baseHeight * scale),
      aiEnabled: true,
      aiDifficulty: Math.round(aiReaction * 10),
      customParams,
    };
  }

  private getCustomParams(
    type: GameType,
    gen: { entityCount: number; adjustedSpeed: number; adjustedDiff: number }
  ): Record<string, number | string | boolean> {
    switch (type) {
      case 'snake':
        return {
          gridSize: Math.round(15 + gen.entityCount * 15),
          growthRate: Math.max(1, Math.round(gen.adjustedDiff * 3)),
        };
      case 'pong':
        return {
          paddleSize: Math.round(60 + (1 - gen.adjustedDiff) * 60),
          ballSpeed: Math.round(3 + gen.adjustedSpeed * 7),
        };
      case 'space-invaders':
        return {
          rows: Math.round(3 + gen.entityCount * 5),
          cols: Math.round(5 + gen.entityCount * 7),
          bulletSpeed: Math.round(4 + gen.adjustedSpeed * 6),
        };
      case 'breakout':
        return {
          rows: Math.round(4 + gen.entityCount * 6),
          cols: Math.round(6 + gen.entityCount * 8),
          paddleWidth: Math.round(60 + (1 - gen.adjustedDiff) * 80),
        };
    }
  }

  dispose() {
    if (this.model) {
      this.model.dispose();
      this.model = null;
    }
  }
}
