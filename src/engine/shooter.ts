import { type GameGenome } from '../ai/genome';
import { type GameInstance } from './types';

interface Bullet { x: number; y: number; vy: number; isEnemy: boolean }
interface Enemy { x: number; y: number; width: number; height: number; vx: number; vy: number; hp: number; type: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }
interface Star { x: number; y: number; speed: number }
interface PowerUp { x: number; y: number }

export function createShooter(canvas: HTMLCanvasElement, genome: GameGenome): GameInstance {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const g = genome.genes;

  const PLAYER_SPEED = 4 + g.speed * 4;
  const BULLET_SPEED = 6 + g.projectileSpeed * 6;
  const ENEMY_SPEED = 1 + g.enemySpeed * 3;
  const SPAWN_RATE = 0.02 + g.difficulty * 0.04;
  const MAX_ENEMIES = 5 + Math.floor(g.enemyCount * 15);
  const SHIP_SIZE = 20 + g.playerSize * 15;
  const hue = Math.floor(g.colorHue * 360);
  const sat = Math.floor(50 + g.colorSaturation * 50);

  let score = 0;
  let gameOver = false;
  let lives = 3;
  let fireTimer = 0;
  const keys: Record<string, boolean> = {};

  const player = { x: W / 2, y: H - 60, width: SHIP_SIZE, height: SHIP_SIZE };

  let bullets: Bullet[] = [];
  let enemies: Enemy[] = [];
  let particles: Particle[] = [];
  let powerUps: PowerUp[] = [];
  let stars: Star[] = [];

  function spawnParticles(x: number, y: number, color: string, count: number) {
    const n = Math.ceil(count * (0.3 + g.particleIntensity * 0.7));
    for (let i = 0; i < n; i++) {
      particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6,
        life: 0.5 + Math.random() * 0.5,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  function init() {
    score = 0;
    gameOver = false;
    lives = 3;
    fireTimer = 0;
    bullets = [];
    enemies = [];
    particles = [];
    powerUps = [];
    player.x = W / 2;
    player.y = H - 60;

    stars = [];
    for (let i = 0; i < 100; i++) {
      stars.push({ x: Math.random() * W, y: Math.random() * H, speed: 0.5 + Math.random() * 2 });
    }
  }

  function spawnEnemy() {
    if (enemies.length >= MAX_ENEMIES) return;
    const type = Math.floor(Math.random() * 3);
    const size = 20 + type * 10;
    enemies.push({
      x: Math.random() * (W - size), y: -size,
      width: size, height: size,
      vx: (Math.random() - 0.5) * 2,
      vy: ENEMY_SPEED * (0.5 + type * 0.3),
      hp: 1 + type, type,
    });
  }

  function update(_dt: number) {
    if (gameOver) return;

    if (keys['ArrowLeft'] || keys['a']) player.x -= PLAYER_SPEED;
    if (keys['ArrowRight'] || keys['d']) player.x += PLAYER_SPEED;
    player.x = Math.max(0, Math.min(W - player.width, player.x));

    fireTimer++;
    if (fireTimer >= 10) {
      fireTimer = 0;
      bullets.push({ x: player.x + player.width / 2 - 2, y: player.y, vy: -BULLET_SPEED, isEnemy: false });
    }

    bullets = bullets.filter(b => { b.y += b.vy; return b.y > -10 && b.y < H + 10; });

    if (Math.random() < SPAWN_RATE) spawnEnemy();

    for (const e of enemies) {
      e.x += e.vx;
      e.y += e.vy;
      if (e.x <= 0 || e.x >= W - e.width) e.vx = -e.vx;
      if (Math.random() < 0.005 + g.difficulty * 0.01) {
        bullets.push({ x: e.x + e.width / 2, y: e.y + e.height, vy: ENEMY_SPEED * 2, isEnemy: true });
      }
    }
    enemies = enemies.filter(e => e.y < H + 20 && e.hp > 0);

    for (const b of bullets) {
      if (b.isEnemy) continue;
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        if (b.x > e.x && b.x < e.x + e.width && b.y > e.y && b.y < e.y + e.height) {
          e.hp--;
          b.y = -100;
          if (e.hp <= 0) {
            score += Math.ceil((e.type + 1) * 10 * (1 + g.rewardValue));
            spawnParticles(e.x + e.width / 2, e.y + e.height / 2, `hsl(${hue}, ${sat}%, 60%)`, 10);
            if (Math.random() < g.powerUpFreq * 0.3) {
              powerUps.push({ x: e.x + e.width / 2, y: e.y });
            }
          }
          break;
        }
      }
    }

    for (const b of bullets) {
      if (!b.isEnemy) continue;
      if (b.x > player.x && b.x < player.x + player.width &&
          b.y > player.y && b.y < player.y + player.height) {
        lives--;
        b.y = H + 100;
        spawnParticles(player.x + player.width / 2, player.y + player.height / 2, 'hsl(0, 80%, 60%)', 8);
        if (lives <= 0) gameOver = true;
      }
    }

    for (const e of enemies) {
      if (e.hp <= 0) continue;
      if (player.x + player.width > e.x && player.x < e.x + e.width &&
          player.y + player.height > e.y && player.y < e.y + e.height) {
        lives--;
        e.hp = 0;
        spawnParticles(player.x + player.width / 2, player.y, 'hsl(0, 80%, 60%)', 12);
        if (lives <= 0) gameOver = true;
      }
    }

    powerUps = powerUps.filter(p => {
      p.y += 1;
      const dx = p.x - (player.x + player.width / 2);
      const dy = p.y - (player.y + player.height / 2);
      if (Math.sqrt(dx * dx + dy * dy) < SHIP_SIZE) {
        lives = Math.min(lives + 1, 5);
        spawnParticles(p.x, p.y, 'hsl(120, 80%, 60%)', 6);
        return false;
      }
      return p.y < H + 10;
    });

    for (const s of stars) {
      s.y += s.speed;
      if (s.y > H) { s.y = 0; s.x = Math.random() * W; }
    }

    particles = particles.filter(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.02;
      return p.life > 0;
    });
  }

  function render() {
    ctx.fillStyle = `hsl(${(hue + 180) % 360}, 20%, 5%)`;
    ctx.fillRect(0, 0, W, H);

    for (const s of stars) {
      ctx.fillStyle = `rgba(255,255,255,${0.3 + s.speed * 0.2})`;
      ctx.fillRect(s.x, s.y, 1 + s.speed * 0.5, 1 + s.speed * 0.5);
    }

    for (const p of particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    for (const p of powerUps) {
      ctx.fillStyle = 'hsl(120, 80%, 50%)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'white';
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('+', p.x, p.y + 4);
    }

    const eHue = (hue + 120) % 360;
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      ctx.fillStyle = `hsl(${eHue}, 70%, ${40 + e.type * 10}%)`;
      ctx.beginPath();
      ctx.moveTo(e.x + e.width / 2, e.y + e.height);
      ctx.lineTo(e.x, e.y);
      ctx.lineTo(e.x + e.width, e.y);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = `hsl(${hue}, ${sat}%, 70%)`;
    for (const b of bullets) {
      if (!b.isEnemy) ctx.fillRect(b.x - 2, b.y, 4, 10);
    }
    ctx.fillStyle = 'hsl(0, 70%, 60%)';
    for (const b of bullets) {
      if (b.isEnemy) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (!gameOver) {
      ctx.fillStyle = `hsl(${hue}, ${sat}%, 60%)`;
      ctx.beginPath();
      ctx.moveTo(player.x + player.width / 2, player.y);
      ctx.lineTo(player.x, player.y + player.height);
      ctx.lineTo(player.x + player.width, player.y + player.height);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `hsl(${hue}, ${sat}%, 80%)`;
      ctx.beginPath();
      ctx.arc(player.x + player.width / 2, player.y + player.height + 3, 4 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = 'white';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`Score: ${score}`, 15, 30);
    ctx.font = '14px monospace';
    const hearts = Array(lives).fill('\u2764').join('');
    ctx.fillText(`Lives: ${hearts}`, 15, 52);
    ctx.font = '12px monospace';
    ctx.fillText(`Gen ${genome.generation} \u2502 ${genome.name}`, 15, 72);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'white';
      ctx.font = 'bold 36px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', W / 2, H / 2 - 20);
      ctx.font = '18px monospace';
      ctx.fillText(`Score: ${score}`, W / 2, H / 2 + 20);
      ctx.font = '14px monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillText('Press R to restart', W / 2, H / 2 + 50);
      ctx.textAlign = 'left';
    }
  }

  function handleKeyDown(key: string) {
    keys[key] = true;
    if ((key === 'r' || key === 'R') && gameOver) reset();
  }

  function handleKeyUp(key: string) { keys[key] = false; }
  function getScore() { return score; }
  function isGameOver() { return gameOver; }
  function reset() { init(); }
  function destroy() { /* no-op */ }

  return { init, update, render, handleKeyDown, handleKeyUp, getScore, isGameOver, reset, destroy };
}
