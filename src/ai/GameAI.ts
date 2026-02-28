import { NeuralNetwork } from './NeuralNetwork';

export class SnakeAI {
  private nn: NeuralNetwork;
  private explorationRate: number;

  constructor(difficulty: number = 5) {
    this.nn = new NeuralNetwork(12, 4, [24, 24], 0.005);
    this.explorationRate = Math.max(0.05, 0.5 - difficulty * 0.05);
    this.initializeWithHeuristics();
  }

  private initializeWithHeuristics() {
    const trainingInputs: number[][] = [];
    const trainingOutputs: number[][] = [];

    for (let i = 0; i < 200; i++) {
      const input = Array.from({ length: 12 }, () => Math.random());
      const output = [0, 0, 0, 0];
      const foodDx = input[4] - input[0];
      const foodDy = input[5] - input[1];

      if (Math.abs(foodDx) > Math.abs(foodDy)) {
        output[foodDx > 0 ? 1 : 3] = 1; // right or left
      } else {
        output[foodDy > 0 ? 2 : 0] = 1; // down or up
      }

      if (input[6] < 0.2) output[0] = 0; // wall above
      if (input[7] < 0.2) output[1] = 0; // wall right
      if (input[8] < 0.2) output[2] = 0; // wall below
      if (input[9] < 0.2) output[3] = 0; // wall left

      const sum = output.reduce((a, b) => a + b, 0);
      if (sum === 0) output[Math.floor(Math.random() * 4)] = 1;
      else output.forEach((v, idx) => (output[idx] = v / sum));

      trainingInputs.push(input);
      trainingOutputs.push(output);
    }

    this.nn.train(trainingInputs, trainingOutputs, 20);
  }

  getDirection(state: number[]): number {
    if (Math.random() < this.explorationRate) {
      return Math.floor(Math.random() * 4);
    }
    return this.nn.bestAction(state);
  }

  learn(state: number[], action: number, reward: number) {
    const output = [0, 0, 0, 0];
    output[action] = reward > 0 ? 1 : 0;
    if (reward <= 0) {
      const best = this.nn.bestAction(state);
      output[best] = 0.7;
    }
    const sum = output.reduce((a, b) => a + b, 0);
    if (sum > 0) output.forEach((v, idx) => (output[idx] = v / sum));
    else output[Math.floor(Math.random() * 4)] = 1;

    this.nn.addTrainingData(state, output);
  }

  async update() {
    await this.nn.trainOnCollectedData(3);
  }

  dispose() {
    this.nn.dispose();
  }
}

export class PongAI {
  private nn: NeuralNetwork;
  private difficulty: number;

  constructor(difficulty: number = 5) {
    this.difficulty = difficulty;
    this.nn = new NeuralNetwork(6, 3, [16, 16], 0.01);
    this.initializeWithHeuristics();
  }

  private initializeWithHeuristics() {
    const inputs: number[][] = [];
    const outputs: number[][] = [];

    for (let i = 0; i < 300; i++) {
      const input = Array.from({ length: 6 }, () => Math.random());
      const ballY = input[1];
      const paddleY = input[3];
      const output = [0, 0, 0]; // up, stay, down

      if (ballY < paddleY - 0.05) output[0] = 1;
      else if (ballY > paddleY + 0.05) output[2] = 1;
      else output[1] = 1;

      inputs.push(input);
      outputs.push(output);
    }

    this.nn.train(inputs, outputs, 30);
  }

  getAction(state: number[]): number {
    const jitter = (10 - this.difficulty) * 0.03;
    if (Math.random() < jitter) {
      return Math.floor(Math.random() * 3);
    }
    return this.nn.bestAction(state);
  }

  learn(state: number[], action: number, reward: number) {
    const output = [0, 0, 0];
    if (reward > 0) {
      output[action] = 1;
    } else {
      const ballY = state[1];
      const paddleY = state[3];
      if (ballY < paddleY) output[0] = 1;
      else if (ballY > paddleY) output[2] = 1;
      else output[1] = 1;
    }
    this.nn.addTrainingData(state, output);
  }

  async update() {
    await this.nn.trainOnCollectedData(3);
  }

  dispose() {
    this.nn.dispose();
  }
}

export class InvadersAI {
  private nn: NeuralNetwork;
  private aggressiveness: number;

  constructor(difficulty: number = 5) {
    this.nn = new NeuralNetwork(8, 3, [16, 12], 0.01);
    this.aggressiveness = difficulty * 0.1;
    this.initializeSwarmBehavior();
  }

  private initializeSwarmBehavior() {
    const inputs: number[][] = [];
    const outputs: number[][] = [];

    for (let i = 0; i < 200; i++) {
      const input = Array.from({ length: 8 }, () => Math.random());
      const output = [0, 0, 0]; // move left, stay, move right

      const playerX = input[0];
      const swarmCenterX = input[2];

      if (swarmCenterX < playerX - 0.1) output[2] = 1;
      else if (swarmCenterX > playerX + 0.1) output[0] = 1;
      else output[1] = 1;

      inputs.push(input);
      outputs.push(output);
    }

    this.nn.train(inputs, outputs, 20);
  }

  getSwarmAction(state: number[]): number {
    if (Math.random() < this.aggressiveness * 0.2) {
      return Math.floor(Math.random() * 3);
    }
    return this.nn.bestAction(state);
  }

  shouldShoot(): boolean {
    return Math.random() < this.aggressiveness * 0.15;
  }

  dispose() {
    this.nn.dispose();
  }
}

export class BreakoutAI {
  private nn: NeuralNetwork;
  private assistLevel: number;

  constructor(difficulty: number = 5) {
    this.nn = new NeuralNetwork(6, 3, [16, 12], 0.01);
    this.assistLevel = (10 - difficulty) * 0.1;
    this.initializeTracking();
  }

  private initializeTracking() {
    const inputs: number[][] = [];
    const outputs: number[][] = [];

    for (let i = 0; i < 300; i++) {
      const input = Array.from({ length: 6 }, () => Math.random());
      const output = [0, 0, 0]; // left, stay, right

      const ballX = input[0];
      const paddleX = input[2];

      if (ballX < paddleX - 0.05) output[0] = 1;
      else if (ballX > paddleX + 0.05) output[2] = 1;
      else output[1] = 1;

      inputs.push(input);
      outputs.push(output);
    }

    this.nn.train(inputs, outputs, 20);
  }

  getAssistAction(state: number[]): number | null {
    if (Math.random() > this.assistLevel) return null;
    return this.nn.bestAction(state);
  }

  dispose() {
    this.nn.dispose();
  }
}
