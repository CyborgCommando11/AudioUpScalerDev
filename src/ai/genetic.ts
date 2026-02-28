import { type GameGenome, type GameType, createRandomGenome, cloneGenome, GENE_KEYS } from './genome';
import { NeuralScorer } from './neural';

export interface EvolutionStats {
  generation: number;
  bestFitness: number;
  avgFitness: number;
  worstFitness: number;
  diversity: number;
}

export class GeneticAlgorithm {
  population: GameGenome[];
  generationNum: number;
  scorer: NeuralScorer;
  history: EvolutionStats[];
  private populationSize: number;

  constructor(populationSize: number = 20, gameType?: GameType) {
    this.populationSize = populationSize;
    this.generationNum = 0;
    this.scorer = new NeuralScorer();
    this.history = [];

    this.population = [];
    for (let i = 0; i < populationSize; i++) {
      this.population.push(createRandomGenome(gameType));
    }

    this.evaluateFitness();
  }

  evaluateFitness(): void {
    for (const genome of this.population) {
      genome.fitness = this.scorer.score(genome);
    }
    this.population.sort((a, b) => b.fitness - a.fitness);
  }

  select(): GameGenome[] {
    const selected: GameGenome[] = [];
    const tournamentSize = 3;

    for (let i = 0; i < this.populationSize; i++) {
      let best: GameGenome | null = null;
      for (let j = 0; j < tournamentSize; j++) {
        const idx = Math.floor(Math.random() * this.population.length);
        if (!best || this.population[idx].fitness > best.fitness) {
          best = this.population[idx];
        }
      }
      selected.push(best!);
    }

    return selected;
  }

  crossover(parent1: GameGenome, parent2: GameGenome): GameGenome {
    const child = cloneGenome(parent1);
    child.generation = this.generationNum + 1;

    for (const key of GENE_KEYS) {
      if (Math.random() < 0.5) {
        child.genes[key] = parent2.genes[key];
      } else if (Math.random() < 0.3) {
        const alpha = Math.random();
        child.genes[key] = parent1.genes[key] * alpha + parent2.genes[key] * (1 - alpha);
      }
    }

    return child;
  }

  mutate(genome: GameGenome, rate: number = 0.1): GameGenome {
    const mutated = cloneGenome(genome);

    for (const key of GENE_KEYS) {
      if (Math.random() < rate) {
        const delta = (Math.random() - 0.5) * 0.4;
        mutated.genes[key] = Math.max(0, Math.min(1, mutated.genes[key] + delta));
      }
    }

    if (Math.random() < 0.05) {
      const key = GENE_KEYS[Math.floor(Math.random() * GENE_KEYS.length)];
      mutated.genes[key] = Math.random();
    }

    return mutated;
  }

  evolve(): GameGenome[] {
    this.generationNum++;

    const selected = this.select();
    const newPopulation: GameGenome[] = [];

    newPopulation.push(cloneGenome(this.population[0]));
    newPopulation.push(cloneGenome(this.population[1]));
    newPopulation[0].generation = this.generationNum;
    newPopulation[1].generation = this.generationNum;

    while (newPopulation.length < this.populationSize) {
      const p1 = selected[Math.floor(Math.random() * selected.length)];
      const p2 = selected[Math.floor(Math.random() * selected.length)];

      let child = this.crossover(p1, p2);
      child = this.mutate(child, 0.15);
      child.type = this.population[0].type;
      newPopulation.push(child);
    }

    this.population = newPopulation;
    this.evaluateFitness();

    const stats = this.getStats();
    this.history.push(stats);

    return this.population;
  }

  getStats(): EvolutionStats {
    const fitnesses = this.population.map(g => g.fitness);
    const avg = fitnesses.reduce((a, b) => a + b, 0) / fitnesses.length;

    let totalDist = 0;
    let pairs = 0;
    for (let i = 0; i < Math.min(this.population.length, 10); i++) {
      for (let j = i + 1; j < Math.min(this.population.length, 10); j++) {
        let dist = 0;
        for (const key of GENE_KEYS) {
          const diff = this.population[i].genes[key] - this.population[j].genes[key];
          dist += diff * diff;
        }
        totalDist += Math.sqrt(dist);
        pairs++;
      }
    }

    return {
      generation: this.generationNum,
      bestFitness: fitnesses[0],
      avgFitness: avg,
      worstFitness: fitnesses[fitnesses.length - 1],
      diversity: pairs > 0 ? totalDist / pairs : 0,
    };
  }

  getBest(): GameGenome {
    return this.population[0];
  }
}
