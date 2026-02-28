import { GameConfig, GameState, GameEngine } from '../types/game';
import { BreakoutAI } from '../ai/GameAI';

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  alive: boolean;
  color: string;
  hits: number;
}

export class BreakoutGame implements GameEngine {
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private config!: GameConfig;
  private inputHandlers: [((e: KeyboardEvent) => void), ((e: KeyboardEvent) => void), ((e: MouseEvent) => void)] | null = null;
  private state: GameState = {
    score: 0, level: 1, lives: 3,
    isRunning: false, isPaused: false, isGameOver: false, fps: 0,
  };
  private stateCallback?: (state: GameState) => void;
  private animFrameId = 0;
  private lastTime = 0;

  private paddleX = 0;
  private paddleW = 100;
  private paddleH = 14;
  private ballX = 0;
  private ballY = 0;
  private ballVX = 0;
  private ballVY = 0;
  private ballR = 7;
  private bricks: Brick[] = [];
  private rows = 6;
  private cols = 10;
  private trail: { x: number; y: number; alpha: number }[] = [];

  private keys = new Set<string>();
  private mouseX: number | null = null;
  private ai: BreakoutAI | null = null;
  private particles: { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }[] = [];

  init(canvas: HTMLCanvasElement, config: GameConfig) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.config = config;
    this.rows = (config.customParams.rows as number) || 6;
    this.cols = (config.customParams.cols as number) || 10;
    this.paddleW = (config.customParams.paddleWidth as number) || 100;

    if (config.aiEnabled) {
      this.ai = new BreakoutAI(config.aiDifficulty);
    }

    this.setupInput();
    this.reset();
  }

  private setupInput() {
    const keydown = (e: KeyboardEvent) => {
      this.keys.add(e.key);
      if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) e.preventDefault();
    };
    const keyup = (e: KeyboardEvent) => this.keys.delete(e.key);
    const mousemove = (e: MouseEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - rect.left) / rect.width) * this.config.canvasWidth;
    };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    this.canvas.addEventListener('mousemove', mousemove);
    this.inputHandlers = [keydown, keyup, mousemove];
  }

  start() {
    this.state.isRunning = true;
    this.state.isGameOver = false;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  pause() { this.state.isPaused = true; this.notify(); }
  resume() { this.state.isPaused = false; this.lastTime = performance.now(); this.notify(); }

  reset() {
    const { canvasWidth: w } = this.config;
    this.paddleX = w / 2 - this.paddleW / 2;
    this.resetBall();
    this.spawnBricks();
    this.particles = [];
    this.trail = [];
    this.state = {
      score: 0, level: 1, lives: 3,
      isRunning: false, isPaused: false, isGameOver: false, fps: 0,
    };
    this.notify();
  }

  private resetBall() {
    const { canvasWidth: w, canvasHeight: h } = this.config;
    this.ballX = w / 2;
    this.ballY = h - 80;
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.8;
    const speed = 4 + this.config.speed * 0.3;
    this.ballVX = Math.cos(angle) * speed;
    this.ballVY = Math.sin(angle) * speed;
    this.trail = [];
  }

  private spawnBricks() {
    this.bricks = [];
    const { canvasWidth: w } = this.config;
    const padding = 4;
    const bw = (w - padding * (this.cols + 1)) / this.cols;
    const bh = 22;
    const colors = [
      this.config.colors.secondary,
      this.config.colors.accent,
      this.config.colors.primary,
    ];

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.bricks.push({
          x: padding + c * (bw + padding),
          y: 40 + r * (bh + padding),
          w: bw,
          h: bh,
          alive: true,
          color: r < this.rows / 3
            ? colors[0]
            : r < (this.rows * 2) / 3
              ? colors[1]
              : colors[2],
          hits: r < 2 ? 2 : 1,
        });
      }
    }
  }

  destroy() {
    cancelAnimationFrame(this.animFrameId);
    if (this.inputHandlers) {
      window.removeEventListener('keydown', this.inputHandlers[0]);
      window.removeEventListener('keyup', this.inputHandlers[1]);
      this.canvas.removeEventListener('mousemove', this.inputHandlers[2]);
    }
    this.ai?.dispose();
  }

  getState() { return { ...this.state }; }
  onStateChange(cb: (s: GameState) => void) { this.stateCallback = cb; }
  private notify() { this.stateCallback?.({ ...this.state }); }

  private update(dt: number) {
    const { canvasWidth: w, canvasHeight: h } = this.config;
    const moveSpeed = 400 * dt;

    if (this.mouseX !== null) {
      this.paddleX = this.mouseX - this.paddleW / 2;
    }
    if (this.keys.has('ArrowLeft') || this.keys.has('a')) this.paddleX -= moveSpeed;
    if (this.keys.has('ArrowRight') || this.keys.has('d')) this.paddleX += moveSpeed;

    if (this.ai) {
      const aiState = [
        this.ballX / w, this.ballY / h,
        this.paddleX / w, (this.paddleX + this.paddleW / 2) / w,
        this.ballVX / 10, this.ballVY / 10,
      ];
      const assist = this.ai.getAssistAction(aiState);
      if (assist !== null) {
        if (assist === 0) this.paddleX -= moveSpeed * 0.5;
        else if (assist === 2) this.paddleX += moveSpeed * 0.5;
      }
    }

    this.paddleX = Math.max(0, Math.min(w - this.paddleW, this.paddleX));

    const speedMult = 1 + this.state.level * 0.08;
    this.ballX += this.ballVX * speedMult * dt * 60;
    this.ballY += this.ballVY * speedMult * dt * 60;

    this.trail.push({ x: this.ballX, y: this.ballY, alpha: 1 });
    if (this.trail.length > 15) this.trail.shift();
    this.trail.forEach((t) => (t.alpha -= dt * 4));

    if (this.ballX - this.ballR <= 0 || this.ballX + this.ballR >= w) {
      this.ballVX *= -1;
      this.ballX = this.ballX - this.ballR <= 0 ? this.ballR : w - this.ballR;
    }
    if (this.ballY - this.ballR <= 0) {
      this.ballVY = Math.abs(this.ballVY);
      this.ballY = this.ballR;
    }

    const paddleTop = h - 40;
    if (
      this.ballVY > 0 &&
      this.ballY + this.ballR >= paddleTop &&
      this.ballY - this.ballR <= paddleTop + this.paddleH &&
      this.ballX >= this.paddleX &&
      this.ballX <= this.paddleX + this.paddleW
    ) {
      const hitPos = (this.ballX - this.paddleX) / this.paddleW;
      const angle = (hitPos - 0.5) * Math.PI * 0.7;
      const speed = Math.sqrt(this.ballVX ** 2 + this.ballVY ** 2);
      this.ballVX = Math.sin(angle) * speed;
      this.ballVY = -Math.abs(Math.cos(angle) * speed);
      this.ballY = paddleTop - this.ballR;
      this.addParticles(this.ballX, paddleTop, this.config.colors.primary, 6);
    }

    if (this.ballY > h + 20) {
      this.state.lives--;
      if (this.state.lives <= 0) {
        this.state.isGameOver = true;
        this.state.isRunning = false;
      } else {
        this.resetBall();
      }
    }

    for (const brick of this.bricks) {
      if (!brick.alive) continue;
      if (
        this.ballX + this.ballR >= brick.x &&
        this.ballX - this.ballR <= brick.x + brick.w &&
        this.ballY + this.ballR >= brick.y &&
        this.ballY - this.ballR <= brick.y + brick.h
      ) {
        brick.hits--;
        if (brick.hits <= 0) {
          brick.alive = false;
          this.state.score += 10;
          this.addParticles(brick.x + brick.w / 2, brick.y + brick.h / 2, brick.color, 12);
        } else {
          this.addParticles(brick.x + brick.w / 2, brick.y + brick.h / 2, brick.color, 4);
        }

        const overlapLeft = (this.ballX + this.ballR) - brick.x;
        const overlapRight = (brick.x + brick.w) - (this.ballX - this.ballR);
        const overlapTop = (this.ballY + this.ballR) - brick.y;
        const overlapBottom = (brick.y + brick.h) - (this.ballY - this.ballR);
        const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

        if (minOverlap === overlapTop || minOverlap === overlapBottom) {
          this.ballVY *= -1;
        } else {
          this.ballVX *= -1;
        }
        break;
      }
    }

    if (this.bricks.every((b) => !b.alive)) {
      this.state.level++;
      this.spawnBricks();
      this.resetBall();
    }

    this.particles = this.particles.filter((p) => {
      p.x += p.vx; p.y += p.vy; p.vy += 0.1; p.life -= dt * 2;
      return p.life > 0;
    });

    this.notify();
  }

  private addParticles(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6 - 2,
        life: 1, color,
        size: Math.random() * 4 + 2,
      });
    }
  }

  private draw() {
    const { ctx, config } = this;
    const { canvasWidth: w, canvasHeight: h } = config;

    ctx.fillStyle = config.colors.background;
    ctx.fillRect(0, 0, w, h);

    for (const brick of this.bricks) {
      if (!brick.alive) continue;
      ctx.fillStyle = brick.color;
      ctx.shadowColor = brick.color;
      ctx.shadowBlur = brick.hits > 1 ? 8 : 3;
      ctx.beginPath();
      ctx.roundRect(brick.x, brick.y, brick.w, brick.h, 4);
      ctx.fill();

      if (brick.hits > 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;

    const paddleTop = h - 40;
    const gradient = ctx.createLinearGradient(this.paddleX, paddleTop, this.paddleX + this.paddleW, paddleTop);
    gradient.addColorStop(0, config.colors.primary);
    gradient.addColorStop(1, config.colors.accent);
    ctx.fillStyle = gradient;
    ctx.shadowColor = config.colors.primary;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.roundRect(this.paddleX, paddleTop, this.paddleW, this.paddleH, 7);
    ctx.fill();
    ctx.shadowBlur = 0;

    for (const t of this.trail) {
      if (t.alpha <= 0) continue;
      ctx.globalAlpha = t.alpha * 0.4;
      ctx.fillStyle = config.colors.accent;
      ctx.beginPath();
      ctx.arc(t.x, t.y, this.ballR * t.alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(this.ballX, this.ballY, this.ballR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    for (const p of this.particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private loop = (time: number) => {
    if (!this.state.isRunning) return;
    const dt = Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;
    this.state.fps = Math.round(1 / dt);
    if (!this.state.isPaused) this.update(dt);
    this.draw();
    this.animFrameId = requestAnimationFrame(this.loop);
  };
}
