export interface GameInstance {
  init(): void;
  update(dt: number): void;
  render(): void;
  handleKeyDown(key: string): void;
  handleKeyUp(key: string): void;
  getScore(): number;
  isGameOver(): boolean;
  reset(): void;
  destroy(): void;
}
