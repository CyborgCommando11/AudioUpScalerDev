import { type GameGenome, type GameType, type GeneSet, createRandomGenome, cloneGenome } from './genome';
import { GeneticAlgorithm, type EvolutionStats } from './genetic';
import { NeuralScorer } from './neural';

export class GameGenerator {
  private ga: GeneticAlgorithm | null = null;
  private scorer: NeuralScorer;
  private generatedGames: GameGenome[] = [];

  constructor() {
    this.scorer = new NeuralScorer();
  }

  quickGenerate(type: GameType): GameGenome {
    let best: GameGenome | null = null;
    for (let i = 0; i < 50; i++) {
      const genome = createRandomGenome(type);
      genome.fitness = this.scorer.score(genome);
      if (!best || genome.fitness > best.fitness) {
        best = genome;
      }
    }
    this.generatedGames.push(best!);
    return best!;
  }

  startEvolution(type: GameType, populationSize: number = 20): GeneticAlgorithm {
    this.ga = new GeneticAlgorithm(populationSize, type);
    return this.ga;
  }

  evolveStep(): { population: GameGenome[]; best: GameGenome; stats: EvolutionStats } | null {
    if (!this.ga) return null;
    this.ga.evolve();
    const best = this.ga.getBest();
    return {
      population: this.ga.population,
      best: cloneGenome(best),
      stats: this.ga.getStats(),
    };
  }

  mutateGame(genome: GameGenome): GameGenome {
    if (!this.ga) {
      this.ga = new GeneticAlgorithm(10, genome.type);
    }
    const mutated = this.ga.mutate(genome, 0.25);
    mutated.fitness = this.scorer.score(mutated);
    mutated.type = genome.type;
    this.generatedGames.push(mutated);
    return mutated;
  }

  customGenerate(type: GameType, preferences: Partial<GeneSet>): GameGenome {
    let best: GameGenome | null = null;
    for (let i = 0; i < 100; i++) {
      const genome = createRandomGenome(type);
      for (const [key, value] of Object.entries(preferences)) {
        if (value !== undefined) {
          genome.genes[key as keyof GeneSet] = value;
        }
      }
      genome.fitness = this.scorer.score(genome);
      if (!best || genome.fitness > best.fitness) {
        best = genome;
      }
    }
    this.generatedGames.push(best!);
    return best!;
  }

  getGeneratedGames(): GameGenome[] {
    return [...this.generatedGames];
  }

  getEvolutionHistory(): EvolutionStats[] {
    return this.ga ? this.ga.history : [];
  }

  getGA(): GeneticAlgorithm | null {
    return this.ga;
  }
}
