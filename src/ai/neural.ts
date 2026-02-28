import { type GameGenome, genomeToVector } from './genome';

export class NeuralScorer {
  private weights1: number[][];
  private biases1: number[];
  private weights2: number[][];
  private biases2: number[];
  private weights3: number[];
  private bias3: number;

  constructor() {
    this.weights1 = this.initWeights(14, 10);
    this.biases1 = this.initBiases(10);
    this.weights2 = this.initWeights(10, 6);
    this.biases2 = this.initBiases(6);
    this.weights3 = this.initOutputWeights(6);
    this.bias3 = 0.1;
    this.applyDesignHeuristics();
  }

  private initWeights(inputs: number, outputs: number): number[][] {
    const w: number[][] = [];
    for (let i = 0; i < inputs; i++) {
      w[i] = [];
      for (let j = 0; j < outputs; j++) {
        w[i][j] = (Math.random() - 0.5) * 0.5;
      }
    }
    return w;
  }

  private initBiases(size: number): number[] {
    return Array.from({ length: size }, () => (Math.random() - 0.5) * 0.2);
  }

  private initOutputWeights(size: number): number[] {
    return Array.from({ length: size }, () => (Math.random() - 0.5) * 0.5);
  }

  private applyDesignHeuristics(): void {
    // Speed-difficulty balance neuron
    this.weights1[0][0] = 0.8;
    this.weights1[2][0] = -0.6;
    this.biases1[0] = 0.3;

    // Enemy balance neuron
    this.weights1[3][1] = -0.5;
    this.weights1[4][1] = -0.3;
    this.weights1[5][1] = 0.7;
    this.biases1[1] = 0.4;

    // Visual appeal neuron
    this.weights1[6][2] = 0.6;
    this.weights1[7][2] = 0.8;
    this.weights1[13][2] = 0.5;
    this.biases1[2] = 0.2;

    // Variety neuron
    this.weights1[8][3] = 0.4;
    this.weights1[11][3] = 0.3;
    this.weights1[12][3] = 0.5;
    this.biases1[3] = 0.1;

    // Output weights favor balance
    this.weights3[0] = 0.7;
    this.weights3[1] = 0.6;
    this.weights3[2] = 0.5;
    this.weights3[3] = 0.4;
  }

  private sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
  }

  private relu(x: number): number {
    return Math.max(0, x);
  }

  private forward(input: number[]): number {
    const hidden1: number[] = new Array(this.biases1.length).fill(0);
    for (let j = 0; j < hidden1.length; j++) {
      let sum = this.biases1[j];
      for (let i = 0; i < input.length; i++) {
        sum += input[i] * (this.weights1[i]?.[j] ?? 0);
      }
      hidden1[j] = this.relu(sum);
    }

    const hidden2: number[] = new Array(this.biases2.length).fill(0);
    for (let j = 0; j < hidden2.length; j++) {
      let sum = this.biases2[j];
      for (let i = 0; i < hidden1.length; i++) {
        sum += hidden1[i] * (this.weights2[i]?.[j] ?? 0);
      }
      hidden2[j] = this.relu(sum);
    }

    let output = this.bias3;
    for (let i = 0; i < hidden2.length; i++) {
      output += hidden2[i] * (this.weights3[i] ?? 0);
    }

    return this.sigmoid(output);
  }

  score(genome: GameGenome): number {
    const input = genomeToVector(genome);
    const rawScore = this.forward(input);

    let bonus = 0;
    const g = genome.genes;

    const balance = 1 - Math.abs(g.difficulty - 0.5) * 2;
    bonus += balance * 0.15;

    if (Math.abs(g.speed - g.difficulty) < 0.3) {
      bonus += 0.1;
    }

    switch (genome.type) {
      case 'platformer':
        if (g.gravity > 0.3 && g.gravity < 0.8) bonus += 0.1;
        break;
      case 'shooter':
        if (g.projectileSpeed > 0.4 && g.enemyCount > 0.2) bonus += 0.1;
        break;
      case 'snake':
        if (g.speed < 0.7 && g.mapSize > 0.3) bonus += 0.1;
        break;
      case 'breakout':
        if (g.speed > 0.3 && g.playerSize > 0.3) bonus += 0.1;
        break;
    }

    return Math.max(0, Math.min(1, rawScore + bonus));
  }
}
