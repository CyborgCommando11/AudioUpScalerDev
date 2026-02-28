/**
 * Lightweight neural network implementation for game AI.
 * Supports feedforward networks with backpropagation training.
 */

export class NeuralNetwork {
  private weights: number[][][];
  private biases: number[][];
  private layerSizes: number[];
  private learningRate: number;

  constructor(layerSizes: number[], learningRate = 0.1) {
    this.layerSizes = layerSizes;
    this.learningRate = learningRate;
    this.weights = [];
    this.biases = [];

    for (let i = 0; i < layerSizes.length - 1; i++) {
      const layerWeights: number[][] = [];
      const layerBiases: number[] = [];
      for (let j = 0; j < layerSizes[i + 1]; j++) {
        const neuronWeights: number[] = [];
        for (let k = 0; k < layerSizes[i]; k++) {
          neuronWeights.push((Math.random() - 0.5) * 2 * Math.sqrt(2 / layerSizes[i]));
        }
        layerWeights.push(neuronWeights);
        layerBiases.push(0);
      }
      this.weights.push(layerWeights);
      this.biases.push(layerBiases);
    }
  }

  private sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-Math.max(-500, Math.min(500, x))));
  }

  private sigmoidDerivative(x: number): number {
    const s = this.sigmoid(x);
    return s * (1 - s);
  }

  private relu(x: number): number {
    return Math.max(0, x);
  }

  private reluDerivative(x: number): number {
    return x > 0 ? 1 : 0;
  }

  predict(inputs: number[]): number[] {
    let activations = inputs;
    for (let layer = 0; layer < this.weights.length; layer++) {
      const newActivations: number[] = [];
      for (let j = 0; j < this.weights[layer].length; j++) {
        let sum = this.biases[layer][j];
        for (let k = 0; k < activations.length; k++) {
          sum += activations[k] * this.weights[layer][j][k];
        }
        const isLastLayer = layer === this.weights.length - 1;
        newActivations.push(isLastLayer ? this.sigmoid(sum) : this.relu(sum));
      }
      activations = newActivations;
    }
    return activations;
  }

  train(inputs: number[], targets: number[]): number {
    const layerOutputs: number[][] = [inputs];
    const layerRaw: number[][] = [inputs];
    let activations = inputs;

    for (let layer = 0; layer < this.weights.length; layer++) {
      const raw: number[] = [];
      const newActivations: number[] = [];
      for (let j = 0; j < this.weights[layer].length; j++) {
        let sum = this.biases[layer][j];
        for (let k = 0; k < activations.length; k++) {
          sum += activations[k] * this.weights[layer][j][k];
        }
        raw.push(sum);
        const isLastLayer = layer === this.weights.length - 1;
        newActivations.push(isLastLayer ? this.sigmoid(sum) : this.relu(sum));
      }
      layerRaw.push(raw);
      layerOutputs.push(newActivations);
      activations = newActivations;
    }

    const output = layerOutputs[layerOutputs.length - 1];
    let error = 0;
    const deltas: number[][] = [];

    const outputDeltas: number[] = [];
    for (let j = 0; j < output.length; j++) {
      const e = targets[j] - output[j];
      error += e * e;
      outputDeltas.push(e * this.sigmoidDerivative(layerRaw[layerRaw.length - 1][j]));
    }
    deltas.unshift(outputDeltas);

    for (let layer = this.weights.length - 2; layer >= 0; layer--) {
      const layerDeltas: number[] = [];
      for (let j = 0; j < this.weights[layer].length; j++) {
        let deltaSum = 0;
        for (let k = 0; k < this.weights[layer + 1].length; k++) {
          deltaSum += deltas[0][k] * this.weights[layer + 1][k][j];
        }
        layerDeltas.push(deltaSum * this.reluDerivative(layerRaw[layer + 1][j]));
      }
      deltas.unshift(layerDeltas);
    }

    for (let layer = 0; layer < this.weights.length; layer++) {
      for (let j = 0; j < this.weights[layer].length; j++) {
        for (let k = 0; k < this.weights[layer][j].length; k++) {
          this.weights[layer][j][k] += this.learningRate * deltas[layer][j] * layerOutputs[layer][k];
        }
        this.biases[layer][j] += this.learningRate * deltas[layer][j];
      }
    }

    return error / output.length;
  }

  clone(): NeuralNetwork {
    const nn = new NeuralNetwork(this.layerSizes, this.learningRate);
    nn.weights = this.weights.map(layer =>
      layer.map(neuron => [...neuron])
    );
    nn.biases = this.biases.map(layer => [...layer]);
    return nn;
  }

  mutate(rate: number): void {
    for (let layer = 0; layer < this.weights.length; layer++) {
      for (let j = 0; j < this.weights[layer].length; j++) {
        for (let k = 0; k < this.weights[layer][j].length; k++) {
          if (Math.random() < rate) {
            this.weights[layer][j][k] += (Math.random() - 0.5) * 0.5;
          }
        }
        if (Math.random() < rate) {
          this.biases[layer][j] += (Math.random() - 0.5) * 0.5;
        }
      }
    }
  }

  serialize(): string {
    return JSON.stringify({ layerSizes: this.layerSizes, weights: this.weights, biases: this.biases, learningRate: this.learningRate });
  }

  static deserialize(json: string): NeuralNetwork {
    const data = JSON.parse(json);
    const nn = new NeuralNetwork(data.layerSizes, data.learningRate);
    nn.weights = data.weights;
    nn.biases = data.biases;
    return nn;
  }
}

export class GeneticAlgorithm {
  private population: NeuralNetwork[];
  private fitness: number[];
  private populationSize: number;
  private mutationRate: number;

  constructor(
    populationSize: number,
    layerSizes: number[],
    mutationRate = 0.1,
    learningRate = 0.1
  ) {
    this.populationSize = populationSize;
    this.mutationRate = mutationRate;
    this.fitness = new Array(populationSize).fill(0);
    this.population = Array.from({ length: populationSize }, () =>
      new NeuralNetwork(layerSizes, learningRate)
    );
  }

  getNetwork(index: number): NeuralNetwork {
    return this.population[index];
  }

  setFitness(index: number, value: number): void {
    this.fitness[index] = value;
  }

  evolve(): void {
    const indexed = this.population.map((nn, i) => ({ nn, fit: this.fitness[i] }));
    indexed.sort((a, b) => b.fit - a.fit);

    const newPopulation: NeuralNetwork[] = [];
    const eliteCount = Math.max(2, Math.floor(this.populationSize * 0.1));

    for (let i = 0; i < eliteCount; i++) {
      newPopulation.push(indexed[i].nn.clone());
    }

    while (newPopulation.length < this.populationSize) {
      const parent = this.tournamentSelect(indexed);
      const child = parent.clone();
      child.mutate(this.mutationRate);
      newPopulation.push(child);
    }

    this.population = newPopulation;
    this.fitness = new Array(this.populationSize).fill(0);
  }

  private tournamentSelect(sorted: { nn: NeuralNetwork; fit: number }[]): NeuralNetwork {
    const tournamentSize = 3;
    let best = sorted[Math.floor(Math.random() * sorted.length)];
    for (let i = 1; i < tournamentSize; i++) {
      const candidate = sorted[Math.floor(Math.random() * sorted.length)];
      if (candidate.fit > best.fit) best = candidate;
    }
    return best.nn;
  }

  get size(): number {
    return this.populationSize;
  }
}
