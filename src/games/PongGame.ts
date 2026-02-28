import { GameConfig, GameState, GameEngine } from '../types/game';
import { PongAI } from '../ai/GameAI';

export class PongGame implements GameEngine {
  private ctx!: CanvasRenderingContext2D;
  private config!: GameConfig;
  private inputHandlers: [((e: KeyboardEvent) => void), ((e: KeyboardEvent) => void)] | null = null;
  private state: GameState = {
    score: 0, level: 1, lives: 3,
    isRunning: false, isPaused: false, isGameOver: false,
    aiScore: 0, fps: 0,
  };
  private stateCallback?: (state: GameState) => void;
  private animFrameId = 0;
  private lastTime = 0;

  private playerY = 0;
  private aiPaddleY = 0;
  private paddleH = 80;
  private paddleW = 12;
  private ballX = 0;
  private ballY = 0;
  private ballVX = 0;
  private ballVY = 0;
  private ballR = 8;
  private ballSpeed = 5;
  private trail: { x: number; y: number; alpha: number }[] = [];

  private ai: PongAI | null = null;
  private playerMoving = 0;
  private trainCounter = 0;
  private particles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];

  init(canvas: HTMLCanvasElement, config: GameConfig) {
    this.ctx = canvas.getContext('2d')!;
    this.config = config;
    this.paddleH = (config.customParams.paddleSize as number) || 80;
    this.ballSpeed = (config.customParams.ballSpeed as number) || 5;

    if (config.aiEnabled) {
      this.ai = new PongAI(config.aiDifficulty);
    }

    this.setupInput();
    this.reset();
  }

  private setupInput() {
    const keydown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w') { this.playerMoving = -1; e.preventDefault(); }
      if (e.key === 'ArrowDown' || e.key === 's') { this.playerMoving = 1; e.preventDefault(); }
    };
    const keyup = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'w', 's'].includes(e.key)) {
        this.playerMoving = 0;
      }
    };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    this.inputHandlers = [keydown, keyup];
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
    const { canvasHeight: h } = this.config;
    this.playerY = h / 2 - this.paddleH / 2;
    this.aiPaddleY = h / 2 - this.paddleH / 2;
    this.resetBall();
    this.state = {
      score: 0, level: 1, lives: 3,
      isRunning: false, isPaused: false, isGameOver: false,
      aiScore: 0, fps: 0,
    };
    this.trail = [];
    this.particles = [];
    this.notify();
  }

  private resetBall() {
    const { canvasWidth: w, canvasHeight: h } = this.config;
    this.ballX = w / 2;
    this.ballY = h / 2;
    const angle = (Math.random() - 0.5) * Math.PI / 3;
    const dir = Math.random() > 0.5 ? 1 : -1;
    this.ballVX = Math.cos(angle) * this.ballSpeed * dir;
    this.ballVY = Math.sin(angle) * this.ballSpeed;
    this.trail = [];
  }

  destroy() {
    cancelAnimationFrame(this.animFrameId);
    if (this.inputHandlers) {
      window.removeEventListener('keydown', this.inputHandlers[0]);
      window.removeEventListener('keyup', this.inputHandlers[1]);
    }
    this.ai?.dispose();
  }

  getState() { return { ...this.state }; }
  onStateChange(cb: (s: GameState) => void) { this.stateCallback = cb; }
  private notify() { this.stateCallback?.({ ...this.state }); }

  private getAIState(): number[] {
    const { canvasWidth: w, canvasHeight: h } = this.config;
    return [
      this.ballX / w, this.ballY / h,
      this.ballVX / 10, this.ballVY / 10,
      this.aiPaddleY / h,
      this.playerY / h,
    ];
  }

  private update(dt: number) {
    const { canvasWidth: w, canvasHeight: h } = this.config;
    const speed = 400 * dt;

    this.playerY += this.playerMoving * speed;
    this.playerY = Math.max(0, Math.min(h - this.paddleH, this.playerY));

    if (this.ai) {
      const aiState = this.getAIState();
      const action = this.ai.getAction(aiState);
      const aiSpeed = speed * (0.6 + this.config.aiDifficulty * 0.04);
      if (action === 0) this.aiPaddleY -= aiSpeed;
      else if (action === 2) this.aiPaddleY += aiSpeed;
      this.aiPaddleY = Math.max(0, Math.min(h - this.paddleH, this.aiPaddleY));
    }

    const speedMult = 1 + this.state.level * 0.05;
    this.ballX += this.ballVX * speedMult * dt * 60;
    this.ballY += this.ballVY * speedMult * dt * 60;

    this.trail.push({ x: this.ballX, y: this.ballY, alpha: 1 });
    if (this.trail.length > 20) this.trail.shift();
    this.trail.forEach((t) => (t.alpha -= dt * 3));

    if (this.ballY - this.ballR <= 0 || this.ballY + this.ballR >= h) {
      this.ballVY *= -1;
      this.ballY = this.ballY - this.ballR <= 0 ? this.ballR : h - this.ballR;
    }

    const paddleX = 30;
    if (
      this.ballX - this.ballR <= paddleX + this.paddleW &&
      this.ballX + this.ballR >= paddleX &&
      this.ballY >= this.playerY &&
      this.ballY <= this.playerY + this.paddleH &&
      this.ballVX < 0
    ) {
      this.ballVX = Math.abs(this.ballVX) * 1.05;
      const hitPos = (this.ballY - this.playerY) / this.paddleH - 0.5;
      this.ballVY = hitPos * this.ballSpeed * 1.5;
      this.addParticles(this.ballX, this.ballY, this.config.colors.primary);
    }

    const aiX = w - 30 - this.paddleW;
    if (
      this.ballX + this.ballR >= aiX &&
      this.ballX - this.ballR <= aiX + this.paddleW &&
      this.ballY >= this.aiPaddleY &&
      this.ballY <= this.aiPaddleY + this.paddleH &&
      this.ballVX > 0
    ) {
      this.ballVX = -Math.abs(this.ballVX) * 1.05;
      const hitPos = (this.ballY - this.aiPaddleY) / this.paddleH - 0.5;
      this.ballVY = hitPos * this.ballSpeed * 1.5;
      this.addParticles(this.ballX, this.ballY, this.config.colors.secondary);
    }

    if (this.ballX < 0) {
      this.state.aiScore = (this.state.aiScore || 0) + 1;
      this.ai?.learn(this.getAIState(), 1, 1);
      this.addParticles(0, this.ballY, this.config.colors.secondary);
      this.resetBall();
      if ((this.state.aiScore || 0) >= 5 + this.state.level * 2) {
        this.state.isGameOver = true;
        this.state.isRunning = false;
      }
    }

    if (this.ballX > w) {
      this.state.score += 1;
      this.state.level = Math.floor(this.state.score / 5) + 1;
      this.ai?.learn(this.getAIState(), 1, -1);
      this.addParticles(w, this.ballY, this.config.colors.primary);
      this.resetBall();
    }

    this.trainCounter++;
    if (this.trainCounter % 300 === 0) {
      this.ai?.update();
    }

    this.particles = this.particles.filter((p) => {
      p.x += p.vx; p.y += p.vy; p.life -= dt * 2;
      return p.life > 0;
    });

    this.notify();
  }

  private addParticles(x: number, y: number, color: string) {
    for (let i = 0; i < 12; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6,
        life: 1, color,
      });
    }
  }

  private draw() {
    const { ctx, config } = this;
    const { canvasWidth: w, canvasHeight: h } = config;

    ctx.fillStyle = config.colors.background;
    ctx.fillRect(0, 0, w, h);

    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.shadowColor = config.colors.primary;
    ctx.shadowBlur = 10;
    ctx.fillStyle = config.colors.primary;
    ctx.beginPath();
    ctx.roundRect(30, this.playerY, this.paddleW, this.paddleH, 6);
    ctx.fill();

    ctx.shadowColor = config.colors.secondary;
    ctx.fillStyle = config.colors.secondary;
    ctx.beginPath();
    ctx.roundRect(w - 30 - this.paddleW, this.aiPaddleY, this.paddleW, this.paddleH, 6);
    ctx.fill();
    ctx.shadowBlur = 0;

    for (const t of this.trail) {
      if (t.alpha <= 0) continue;
      ctx.globalAlpha = t.alpha * 0.3;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(t.x, t.y, this.ballR * t.alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 15;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(this.ballX, this.ballY, this.ballR, 0, Math.PI * 2);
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

    ctx.fillStyle = config.colors.primary;
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(this.state.score), w / 4, 60);
    ctx.fillStyle = config.colors.secondary;
    ctx.fillText(String(this.state.aiScore || 0), (w * 3) / 4, 60);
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
