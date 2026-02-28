import * as tf from '@tensorflow/tfjs';

export class NeuralNetwork {
  private model: tf.Sequential | null = null;
  private inputSize: number;
  private outputSize: number;
  private hiddenLayers: number[];
  private learningRate: number;
  private trainingData: { inputs: number[][]; outputs: number[][] } = {
    inputs: [],
    outputs: [],
  };

  constructor(
    inputSize: number,
    outputSize: number,
    hiddenLayers: number[] = [16, 16],
    learningRate: number = 0.01
  ) {
    this.inputSize = inputSize;
    this.outputSize = outputSize;
    this.hiddenLayers = hiddenLayers;
    this.learningRate = learningRate;
    this.buildModel();
  }

  private buildModel() {
    this.model = tf.sequential();

    this.model.add(
      tf.layers.dense({
        inputShape: [this.inputSize],
        units: this.hiddenLayers[0],
        activation: 'relu',
        kernelInitializer: 'glorotUniform',
      })
    );

    for (let i = 1; i < this.hiddenLayers.length; i++) {
      this.model.add(
        tf.layers.dense({
          units: this.hiddenLayers[i],
          activation: 'relu',
        })
      );
    }

    this.model.add(
      tf.layers.dense({
        units: this.outputSize,
        activation: 'softmax',
      })
    );

    this.model.compile({
      optimizer: tf.train.adam(this.learningRate),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy'],
    });
  }

  predict(input: number[]): number[] {
    if (!this.model) return new Array(this.outputSize).fill(0);

    return tf.tidy(() => {
      const inputTensor = tf.tensor2d([input]);
      const prediction = this.model!.predict(inputTensor) as tf.Tensor;
      return Array.from(prediction.dataSync());
    });
  }

  bestAction(input: number[]): number {
    const predictions = this.predict(input);
    return predictions.indexOf(Math.max(...predictions));
  }

  async train(inputs: number[][], outputs: number[][], epochs = 10): Promise<void> {
    if (!this.model || inputs.length === 0) return;

    const xs = tf.tensor2d(inputs);
    const ys = tf.tensor2d(outputs);

    await this.model.fit(xs, ys, {
      epochs,
      batchSize: Math.min(32, inputs.length),
      shuffle: true,
      verbose: 0,
    });

    xs.dispose();
    ys.dispose();
  }

  addTrainingData(input: number[], output: number[]) {
    this.trainingData.inputs.push(input);
    this.trainingData.outputs.push(output);

    if (this.trainingData.inputs.length > 1000) {
      this.trainingData.inputs.shift();
      this.trainingData.outputs.shift();
    }
  }

  async trainOnCollectedData(epochs = 5): Promise<void> {
    if (this.trainingData.inputs.length < 10) return;
    await this.train(this.trainingData.inputs, this.trainingData.outputs, epochs);
  }

  dispose() {
    if (this.model) {
      this.model.dispose();
      this.model = null;
    }
  }
}
