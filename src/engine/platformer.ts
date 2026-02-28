import { type GameGenome } from '../ai/genome';
import { type GameInstance } from './types';

interface Platform { x: number; y: number; width: number; height: number }
interface Enemy { x: number; y: number; width: number; height: number; vx: number; minX: number; maxX: number; alive: boolean }
interface Coin { x: number; y: number; collected: boolean }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }

export function createPlatformer(canvas: HTMLCanvasElement, genome: GameGenome): GameInstance {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const g = genome.genes;

  const PLAYER_SPEED = 3 + g.speed * 5;
  const JUMP_FORCE = -(10 + g.gravity * 8);
  const GRAVITY = 0.4 + g.gravity * 0.6;
  const PLAYER_SIZE = 15 + g.playerSize * 15;
  const PLATFORM_GAP = 80 + (1 - g.difficulty) * 60;
  const ENEMY_SPEED = 1 + g.enemySpeed * 3;
  const hue = Math.floor(g.colorHue * 360);
  const sat = Math.floor(50 + g.colorSaturation * 50);

  let score = 0;
  let gameOver = false;
  let cameraX = 0;
  const keys: Record<string, boolean> = {};

  const player = {
    x: 100, y: H - 100,
    vx: 0, vy: 0,
    width: PLAYER_SIZE, height: PLAYER_SIZE,
    onGround: false,
    facing: 1,
  };

  let platforms: Platform[] = [];
  let enemies: Enemy[] = [];
  let coins: Coin[] = [];
  let particles: Particle[] = [];
  let furthestX = 0;

  function generatePlatforms(startX: number, endX: number) {
    let x = startX;
    while (x < endX) {
      const pw = 60 + Math.random() * (40 + g.mapSize * 80);
      const py = H - 50 - Math.random() * (H * 0.45);

      platforms.push({ x, y: py, width: pw, height: 12 });

      if (Math.random() < g.enemyCount * 0.4 && g.difficulty > 0.2) {
        enemies.push({
          x: x + pw * 0.3, y: py - 20,
          width: 18, height: 18,
          vx: ENEMY_SPEED * (Math.random() > 0.5 ? 1 : -1),
          minX: x + 5, maxX: x + pw - 23,
          alive: true,
        });
      }

      if (Math.random() < 0.3 + g.powerUpFreq * 0.4) {
        coins.push({ x: x + pw / 2, y: py - 30, collected: false });
      }

      x += pw + PLATFORM_GAP + Math.random() * 40;
    }
    furthestX = endX;
  }

  function spawnParticles(x: number, y: number, color: string, count: number) {
    const n = Math.ceil(count * (0.3 + g.particleIntensity * 0.7));
    for (let i = 0; i < n; i++) {
      particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 1) * 3,
        life: 0.5 + Math.random() * 0.5,
        color,
      });
    }
  }

  function init() {
    platforms = [{ x: -100, y: H - 20, width: 500, height: 20 }];
    enemies = [];
    coins = [];
    particles = [];
    furthestX = 0;
    generatePlatforms(400, 2000);
    score = 0;
    gameOver = false;
    player.x = 100;
    player.y = H - 100;
    player.vx = 0;
    player.vy = 0;
    cameraX = 0;
  }

  function update(_dt: number) {
    if (gameOver) return;

    if (keys['ArrowLeft'] || keys['a']) {
      player.vx = -PLAYER_SPEED;
      player.facing = -1;
    } else if (keys['ArrowRight'] || keys['d']) {
      player.vx = PLAYER_SPEED;
      player.facing = 1;
    } else {
      player.vx *= 0.85;
    }

    if ((keys['ArrowUp'] || keys['w'] || keys[' ']) && player.onGround) {
      player.vy = JUMP_FORCE;
      player.onGround = false;
      spawnParticles(player.x + player.width / 2, player.y + player.height, `hsl(${hue}, ${sat}%, 70%)`, 5);
    }

    player.vy += GRAVITY;
    player.x += player.vx;
    player.y += player.vy;

    player.onGround = false;
    for (const p of platforms) {
      if (player.x + player.width > p.x && player.x < p.x + p.width &&
          player.y + player.height > p.y && player.y + player.height < p.y + p.height + 10 &&
          player.vy >= 0) {
        player.y = p.y - player.height;
        player.vy = 0;
        player.onGround = true;
      }
    }

    for (const e of enemies) {
      if (!e.alive) continue;
      e.x += e.vx;
      if (e.x <= e.minX || e.x >= e.maxX) e.vx = -e.vx;

      if (player.x + player.width > e.x && player.x < e.x + e.width &&
          player.y + player.height > e.y && player.y < e.y + e.height) {
        if (player.vy > 0 && player.y + player.height - e.y < 12) {
          e.alive = false;
          player.vy = JUMP_FORCE * 0.6;
          score += 100;
          spawnParticles(e.x + e.width / 2, e.y + e.height / 2, 'hsl(0, 80%, 60%)', 8);
        } else {
          gameOver = true;
          spawnParticles(player.x + player.width / 2, player.y + player.height / 2, 'hsl(0, 80%, 60%)', 15);
        }
      }
    }

    for (const c of coins) {
      if (c.collected) continue;
      const dx = (player.x + player.width / 2) - c.x;
      const dy = (player.y + player.height / 2) - c.y;
      if (Math.sqrt(dx * dx + dy * dy) < PLAYER_SIZE) {
        c.collected = true;
        score += Math.ceil(10 + g.rewardValue * 40);
        spawnParticles(c.x, c.y, 'hsl(50, 90%, 60%)', 6);
      }
    }

    particles = particles.filter(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.1;
      p.life -= 0.02;
      return p.life > 0;
    });

    if (player.y > H + 50) {
      gameOver = true;
    }

    cameraX += (player.x - W / 3 - cameraX) * 0.1;

    if (player.x + W > furthestX - 500) {
      generatePlatforms(furthestX, furthestX + 1500);
    }

    const distScore = Math.floor(player.x / 10);
    if (distScore > score) score = distScore;
  }

  function render() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `hsl(${(hue + 180) % 360}, 30%, 10%)`);
    grad.addColorStop(1, `hsl(${(hue + 200) % 360}, 40%, 18%)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    for (let i = 0; i < 50; i++) {
      const sx = ((i * 137 + 50) % W + cameraX * 0.05) % W;
      const sy = (i * 97 + 30) % H;
      ctx.fillRect(sx, sy, 2, 2);
    }

    ctx.save();
    ctx.translate(-cameraX, 0);

    for (const p of platforms) {
      if (p.x + p.width < cameraX - 50 || p.x > cameraX + W + 50) continue;
      ctx.fillStyle = `hsl(${hue}, ${sat}%, 42%)`;
      ctx.fillRect(p.x, p.y, p.width, p.height);
      ctx.fillStyle = `hsl(${hue}, ${sat}%, 55%)`;
      ctx.fillRect(p.x, p.y, p.width, 3);
    }

    for (const c of coins) {
      if (c.collected) continue;
      ctx.fillStyle = 'hsl(50, 90%, 60%)';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'hsl(50, 90%, 80%)';
      ctx.beginPath();
      ctx.arc(c.x - 2, c.y - 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const e of enemies) {
      if (!e.alive) continue;
      ctx.fillStyle = 'hsl(0, 70%, 50%)';
      ctx.fillRect(e.x, e.y, e.width, e.height);
      ctx.fillStyle = 'white';
      ctx.fillRect(e.x + 3, e.y + 4, 5, 5);
      ctx.fillRect(e.x + 10, e.y + 4, 5, 5);
      ctx.fillStyle = 'black';
      ctx.fillRect(e.x + 5, e.y + 6, 2, 2);
      ctx.fillRect(e.x + 12, e.y + 6, 2, 2);
    }

    if (!gameOver) {
      ctx.fillStyle = `hsl(${hue}, ${sat}%, 65%)`;
      ctx.fillRect(player.x, player.y, player.width, player.height);
      const eyeX = player.facing === 1 ? player.x + player.width * 0.55 : player.x + player.width * 0.15;
      ctx.fillStyle = 'white';
      ctx.fillRect(eyeX, player.y + player.height * 0.2, player.width * 0.25, player.width * 0.25);
      ctx.fillStyle = 'black';
      const pupilOffset = player.facing === 1 ? 3 : 1;
      ctx.fillRect(eyeX + pupilOffset, player.y + player.height * 0.25, 3, 3);
    }

    for (const p of particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    ctx.fillStyle = 'white';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`Score: ${score}`, 15, 30);
    ctx.font = '12px monospace';
    ctx.fillText(`Gen ${genome.generation} \u2502 ${genome.name}`, 15, 50);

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
