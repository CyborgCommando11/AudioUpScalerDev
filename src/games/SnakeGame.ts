import { GameConfig, GameState, GameEngine } from '../types/game';
import { SnakeAI } from '../ai/GameAI';

interface Point {
  x: number;
  y: number;
}

export class SnakeGame implements GameEngine {
  private ctx!: CanvasRenderingContext2D;
  private config!: GameConfig;
  private keyHandler: ((e: KeyboardEvent) => void) | null = null;
  private state: GameState = {
    score: 0, level: 1, lives: 1,
    isRunning: false, isPaused: false, isGameOver: false,
    aiScore: 0, fps: 0,
  };
  private stateCallback?: (state: GameState) => void;
  private animFrameId = 0;
  private lastTime = 0;
  private accumulator = 0;

  private gridSize = 20;
  private cellSize = 0;
  private snake: Point[] = [];
  private aiSnake: Point[] = [];
  private food: Point = { x: 0, y: 0 };
  private direction: Point = { x: 1, y: 0 };
  private aiDirection: Point = { x: -1, y: 0 };
  private nextDirection: Point = { x: 1, y: 0 };

  private ai: SnakeAI | null = null;
  private particles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];

  init(canvas: HTMLCanvasElement, config: GameConfig) {
    this.ctx = canvas.getContext('2d')!;
    this.config = config;
    this.gridSize = (config.customParams.gridSize as number) || 20;
    this.cellSize = Math.min(config.canvasWidth, config.canvasHeight) / this.gridSize;

    if (config.aiEnabled) {
      this.ai = new SnakeAI(config.aiDifficulty);
    }

    this.setupInput();
    this.reset();
  }

  private setupInput() {
    const handler = (e: KeyboardEvent) => {
      if (!this.state.isRunning || this.state.isPaused) return;
      const map: Record<string, Point> = {
        ArrowUp: { x: 0, y: -1 }, w: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 }, d: { x: 1, y: 0 },
      };
      const dir = map[e.key];
      if (dir && (dir.x + this.direction.x !== 0 || dir.y + this.direction.y !== 0)) {
        this.nextDirection = dir;
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handler);
    this.keyHandler = handler;
  }

  start() {
    this.state.isRunning = true;
    this.state.isGameOver = false;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  pause() {
    this.state.isPaused = true;
    this.notify();
  }

  resume() {
    this.state.isPaused = false;
    this.lastTime = performance.now();
    this.notify();
  }

  reset() {
    const mid = Math.floor(this.gridSize / 2);
    this.snake = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
    ];
    this.direction = { x: 1, y: 0 };
    this.nextDirection = { x: 1, y: 0 };

    if (this.config.aiEnabled) {
      this.aiSnake = [
        { x: mid, y: mid - 4 },
        { x: mid + 1, y: mid - 4 },
        { x: mid + 2, y: mid - 4 },
      ];
      this.aiDirection = { x: -1, y: 0 };
    }

    this.state = {
      score: 0, level: 1, lives: 1,
      isRunning: false, isPaused: false, isGameOver: false,
      aiScore: 0, fps: 0,
    };
    this.particles = [];
    this.spawnFood();
    this.notify();
  }

  destroy() {
    cancelAnimationFrame(this.animFrameId);
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
    }
    this.ai?.dispose();
  }

  getState() {
    return { ...this.state };
  }

  onStateChange(callback: (state: GameState) => void) {
    this.stateCallback = callback;
  }

  private notify() {
    this.stateCallback?.({ ...this.state });
  }

  private spawnFood() {
    const occupied = new Set([
      ...this.snake.map((p) => `${p.x},${p.y}`),
      ...this.aiSnake.map((p) => `${p.x},${p.y}`),
    ]);
    let attempts = 0;
    do {
      this.food = {
        x: Math.floor(Math.random() * this.gridSize),
        y: Math.floor(Math.random() * this.gridSize),
      };
      attempts++;
    } while (occupied.has(`${this.food.x},${this.food.y}`) && attempts < 100);
  }

  private getAIState(): number[] {
    const head = this.aiSnake[0];
    const gs = this.gridSize;
    return [
      head.x / gs, head.y / gs,
      this.aiDirection.x, this.aiDirection.y,
      this.food.x / gs, this.food.y / gs,
      head.y / gs, // dist to top wall
      (gs - head.x) / gs, // dist to right wall
      (gs - head.y) / gs, // dist to bottom wall
      head.x / gs, // dist to left wall
      this.aiSnake.length / (gs * gs),
      this.snake.length > 0 ? this.snake[0].x / gs : 0.5,
    ];
  }

  private updateAI() {
    if (!this.ai || this.aiSnake.length === 0) return;

    const aiState = this.getAIState();
    const action = this.ai.getDirection(aiState);
    const dirs: Point[] = [
      { x: 0, y: -1 }, { x: 1, y: 0 },
      { x: 0, y: 1 }, { x: -1, y: 0 },
    ];

    const newDir = dirs[action];
    if (newDir.x + this.aiDirection.x !== 0 || newDir.y + this.aiDirection.y !== 0) {
      this.aiDirection = newDir;
    }

    const head = this.aiSnake[0];
    const newHead = { x: head.x + this.aiDirection.x, y: head.y + this.aiDirection.y };

    if (
      newHead.x < 0 || newHead.x >= this.gridSize ||
      newHead.y < 0 || newHead.y >= this.gridSize ||
      this.aiSnake.some((p) => p.x === newHead.x && p.y === newHead.y) ||
      this.snake.some((p) => p.x === newHead.x && p.y === newHead.y)
    ) {
      this.ai.learn(aiState, action, -1);
      this.aiSnake = [
        { x: Math.floor(Math.random() * this.gridSize), y: 2 },
      ];
      this.aiDirection = { x: 0, y: 1 };
      return;
    }

    this.aiSnake.unshift(newHead);

    if (newHead.x === this.food.x && newHead.y === this.food.y) {
      this.state.aiScore = (this.state.aiScore || 0) + 10;
      this.ai.learn(aiState, action, 1);
      this.spawnFood();
      this.addParticles(newHead.x * this.cellSize, newHead.y * this.cellSize, this.config.colors.secondary);
    } else {
      this.aiSnake.pop();
      this.ai.learn(aiState, action, 0.1);
    }
  }

  private update() {
    this.direction = this.nextDirection;
    const head = this.snake[0];
    const newHead = { x: head.x + this.direction.x, y: head.y + this.direction.y };

    if (
      newHead.x < 0 || newHead.x >= this.gridSize ||
      newHead.y < 0 || newHead.y >= this.gridSize ||
      this.snake.some((p) => p.x === newHead.x && p.y === newHead.y) ||
      this.aiSnake.some((p) => p.x === newHead.x && p.y === newHead.y)
    ) {
      this.state.isGameOver = true;
      this.state.isRunning = false;
      this.notify();
      return;
    }

    this.snake.unshift(newHead);

    if (newHead.x === this.food.x && newHead.y === this.food.y) {
      this.state.score += 10;
      this.state.level = Math.floor(this.state.score / 50) + 1;
      this.spawnFood();
      this.addParticles(newHead.x * this.cellSize, newHead.y * this.cellSize, this.config.colors.primary);
    } else {
      this.snake.pop();
    }

    this.updateAI();
    this.notify();
  }

  private addParticles(x: number, y: number, color: string) {
    for (let i = 0; i < 8; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        life: 1,
        color,
      });
    }
  }

  private updateParticles(dt: number) {
    this.particles = this.particles.filter((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= dt * 2;
      return p.life > 0;
    });
  }

  private draw() {
    const { ctx, config } = this;
    const w = config.canvasWidth;
    const h = config.canvasHeight;

    ctx.fillStyle = config.colors.background;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= this.gridSize; i++) {
      const pos = i * this.cellSize;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(w, pos);
      ctx.stroke();
    }

    this.drawSnake(this.snake, config.colors.primary);
    if (this.config.aiEnabled) {
      this.drawSnake(this.aiSnake, config.colors.secondary);
    }

    const glow = 5 + Math.sin(performance.now() / 200) * 3;
    ctx.shadowColor = config.colors.accent;
    ctx.shadowBlur = glow;
    ctx.fillStyle = config.colors.accent;
    ctx.beginPath();
    ctx.arc(
      this.food.x * this.cellSize + this.cellSize / 2,
      this.food.y * this.cellSize + this.cellSize / 2,
      this.cellSize / 2.5,
      0, Math.PI * 2
    );
    ctx.fill();
    ctx.shadowBlur = 0;

    for (const p of this.particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3 * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawSnake(snake: Point[], color: string) {
    const { ctx } = this;
    for (let i = 0; i < snake.length; i++) {
      const p = snake[i];
      const alpha = 1 - i * 0.03;
      ctx.fillStyle = color;
      ctx.globalAlpha = Math.max(0.3, alpha);

      const padding = 1;
      const radius = 4;
      const x = p.x * this.cellSize + padding;
      const y = p.y * this.cellSize + padding;
      const size = this.cellSize - padding * 2;

      ctx.beginPath();
      ctx.roundRect(x, y, size, size, radius);
      ctx.fill();

      if (i === 0) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    ctx.globalAlpha = 1;
  }

  private loop = (time: number) => {
    if (!this.state.isRunning) return;

    const dt = (time - this.lastTime) / 1000;
    this.lastTime = time;
    this.state.fps = Math.round(1 / dt);

    if (!this.state.isPaused) {
      const tickRate = 1 / (3 + this.config.speed * 0.8 + this.state.level * 0.3);
      this.accumulator += dt;
      while (this.accumulator >= tickRate) {
        this.update();
        this.accumulator -= tickRate;
        if (this.state.isGameOver) return;
      }
      this.updateParticles(dt);
    }

    this.draw();
    this.animFrameId = requestAnimationFrame(this.loop);
  };
}
