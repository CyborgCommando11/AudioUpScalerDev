import { GameConfig, GameState, GameEngine } from '../types/game';
import { InvadersAI } from '../ai/GameAI';

interface Invader {
  x: number;
  y: number;
  alive: boolean;
  type: number;
}

interface Bullet {
  x: number;
  y: number;
  vy: number;
  isPlayer: boolean;
}

export class SpaceInvadersGame implements GameEngine {
  private ctx!: CanvasRenderingContext2D;
  private config!: GameConfig;
  private inputHandlers: [((e: KeyboardEvent) => void), ((e: KeyboardEvent) => void)] | null = null;
  private state: GameState = {
    score: 0, level: 1, lives: 3,
    isRunning: false, isPaused: false, isGameOver: false, fps: 0,
  };
  private stateCallback?: (state: GameState) => void;
  private animFrameId = 0;
  private lastTime = 0;

  private playerX = 0;
  private playerW = 40;
  private invaders: Invader[] = [];
  private bullets: Bullet[] = [];
  private invaderDir = 1;
  private invaderSpeed = 0.5;
  private moveTimer = 0;
  private rows = 5;
  private cols = 8;
  private invaderW = 30;
  private invaderH = 20;
  private invaderPadding = 10;

  private keys = new Set<string>();
  private shootCooldown = 0;
  private ai: InvadersAI | null = null;
  private stars: { x: number; y: number; size: number; speed: number }[] = [];
  private particles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
  private shakeAmount = 0;

  init(canvas: HTMLCanvasElement, config: GameConfig) {
    this.ctx = canvas.getContext('2d')!;
    this.config = config;
    this.rows = (config.customParams.rows as number) || 5;
    this.cols = (config.customParams.cols as number) || 8;

    if (config.aiEnabled) {
      this.ai = new InvadersAI(config.aiDifficulty);
    }

    for (let i = 0; i < 80; i++) {
      this.stars.push({
        x: Math.random() * config.canvasWidth,
        y: Math.random() * config.canvasHeight,
        size: Math.random() * 2 + 0.5,
        speed: Math.random() * 30 + 10,
      });
    }

    this.setupInput();
    this.reset();
  }

  private setupInput() {
    const keydown = (e: KeyboardEvent) => {
      this.keys.add(e.key);
      if (['ArrowLeft', 'ArrowRight', ' ', 'a', 'd'].includes(e.key)) e.preventDefault();
    };
    const keyup = (e: KeyboardEvent) => this.keys.delete(e.key);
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
    const w = this.config.canvasWidth;
    this.playerX = w / 2;
    this.bullets = [];
    this.particles = [];
    this.invaders = [];
    this.invaderDir = 1;
    this.shakeAmount = 0;

    this.spawnWave();

    this.state = {
      score: 0, level: 1, lives: 3,
      isRunning: false, isPaused: false, isGameOver: false, fps: 0,
    };
    this.notify();
  }

  private spawnWave() {
    this.invaders = [];
    const totalW = this.cols * (this.invaderW + this.invaderPadding);
    const startX = (this.config.canvasWidth - totalW) / 2;

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.invaders.push({
          x: startX + c * (this.invaderW + this.invaderPadding),
          y: 50 + r * (this.invaderH + this.invaderPadding),
          alive: true,
          type: r < 2 ? 2 : r < 4 ? 1 : 0,
        });
      }
    }
    this.invaderSpeed = 0.5 + this.state.level * 0.15;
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

  private update(dt: number) {
    const { canvasWidth: w, canvasHeight: h } = this.config;
    const moveSpeed = 300 * dt;

    if (this.keys.has('ArrowLeft') || this.keys.has('a')) {
      this.playerX = Math.max(this.playerW / 2, this.playerX - moveSpeed);
    }
    if (this.keys.has('ArrowRight') || this.keys.has('d')) {
      this.playerX = Math.min(w - this.playerW / 2, this.playerX + moveSpeed);
    }

    this.shootCooldown -= dt;
    if (this.keys.has(' ') && this.shootCooldown <= 0) {
      this.bullets.push({
        x: this.playerX, y: h - 50,
        vy: -(config => (config.customParams.bulletSpeed as number) || 7)(this.config),
        isPlayer: true,
      });
      this.shootCooldown = 0.3;
    }

    this.moveTimer += dt;
    const moveInterval = Math.max(0.02, 0.5 / this.invaderSpeed);
    if (this.moveTimer >= moveInterval) {
      this.moveTimer = 0;
      let hitEdge = false;

      for (const inv of this.invaders) {
        if (!inv.alive) continue;
        inv.x += this.invaderDir * (10 + this.state.level * 2);
        if (inv.x <= 10 || inv.x + this.invaderW >= w - 10) hitEdge = true;
      }

      if (hitEdge) {
        this.invaderDir *= -1;
        for (const inv of this.invaders) {
          if (inv.alive) inv.y += 15;
        }
      }

      if (this.ai) {
        const aliveInvaders = this.invaders.filter((i) => i.alive);
        for (const inv of aliveInvaders) {
          if (this.ai.shouldShoot()) {
            this.bullets.push({
              x: inv.x + this.invaderW / 2,
              y: inv.y + this.invaderH,
              vy: 3 + this.config.aiDifficulty * 0.3,
              isPlayer: false,
            });
            break;
          }
        }
      }
    }

    this.bullets = this.bullets.filter((b) => {
      b.y += b.vy * dt * 60;
      return b.y > -10 && b.y < h + 10;
    });

    for (const bullet of this.bullets) {
      if (bullet.isPlayer) {
        for (const inv of this.invaders) {
          if (
            inv.alive &&
            bullet.x >= inv.x && bullet.x <= inv.x + this.invaderW &&
            bullet.y >= inv.y && bullet.y <= inv.y + this.invaderH
          ) {
            inv.alive = false;
            bullet.y = -100;
            this.state.score += (inv.type + 1) * 10;
            this.addParticles(inv.x + this.invaderW / 2, inv.y + this.invaderH / 2,
              inv.type === 2 ? this.config.colors.secondary : this.config.colors.accent);
            this.shakeAmount = 3;
            break;
          }
        }
      } else {
        if (
          bullet.x >= this.playerX - this.playerW / 2 &&
          bullet.x <= this.playerX + this.playerW / 2 &&
          bullet.y >= h - 50 && bullet.y <= h - 30
        ) {
          bullet.y = h + 100;
          this.state.lives--;
          this.shakeAmount = 8;
          this.addParticles(this.playerX, h - 40, this.config.colors.primary);
          if (this.state.lives <= 0) {
            this.state.isGameOver = true;
            this.state.isRunning = false;
          }
        }
      }
    }

    if (this.invaders.every((i) => !i.alive)) {
      this.state.level++;
      this.spawnWave();
    }

    const lowestInvader = Math.max(...this.invaders.filter((i) => i.alive).map((i) => i.y + this.invaderH));
    if (lowestInvader >= h - 60) {
      this.state.isGameOver = true;
      this.state.isRunning = false;
    }

    this.shakeAmount *= 0.9;
    if (this.shakeAmount < 0.1) this.shakeAmount = 0;

    for (const star of this.stars) {
      star.y += star.speed * dt;
      if (star.y > this.config.canvasHeight) {
        star.y = 0;
        star.x = Math.random() * w;
      }
    }

    this.particles = this.particles.filter((p) => {
      p.x += p.vx; p.y += p.vy; p.life -= dt * 2;
      return p.life > 0;
    });

    this.notify();
  }

  private addParticles(x: number, y: number, color: string) {
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.5) * 8,
        life: 1, color,
      });
    }
  }

  private draw() {
    const { ctx, config } = this;
    const { canvasWidth: w, canvasHeight: h } = config;

    ctx.save();
    if (this.shakeAmount > 0) {
      ctx.translate(
        (Math.random() - 0.5) * this.shakeAmount * 2,
        (Math.random() - 0.5) * this.shakeAmount * 2
      );
    }

    ctx.fillStyle = config.colors.background;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (const star of this.stars) {
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fill();
    }

    const typeColors = [config.colors.accent, config.colors.primary, config.colors.secondary];
    for (const inv of this.invaders) {
      if (!inv.alive) continue;
      ctx.fillStyle = typeColors[inv.type];
      ctx.shadowColor = typeColors[inv.type];
      ctx.shadowBlur = 5;

      const cx = inv.x + this.invaderW / 2;
      const cy = inv.y + this.invaderH / 2;

      ctx.beginPath();
      if (inv.type === 0) {
        ctx.roundRect(inv.x, inv.y, this.invaderW, this.invaderH, 4);
      } else if (inv.type === 1) {
        ctx.moveTo(cx, inv.y);
        ctx.lineTo(inv.x + this.invaderW, inv.y + this.invaderH);
        ctx.lineTo(inv.x, inv.y + this.invaderH);
        ctx.closePath();
      } else {
        ctx.arc(cx, cy, this.invaderW / 2.2, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.shadowColor = config.colors.primary;
    ctx.shadowBlur = 10;
    ctx.fillStyle = config.colors.primary;
    ctx.beginPath();
    ctx.moveTo(this.playerX, h - 50);
    ctx.lineTo(this.playerX - this.playerW / 2, h - 30);
    ctx.lineTo(this.playerX + this.playerW / 2, h - 30);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    for (const bullet of this.bullets) {
      ctx.fillStyle = bullet.isPlayer ? config.colors.primary : config.colors.secondary;
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 8;
      ctx.fillRect(bullet.x - 2, bullet.y - 6, 4, 12);
      ctx.shadowBlur = 0;
    }

    for (const p of this.particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3 * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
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
