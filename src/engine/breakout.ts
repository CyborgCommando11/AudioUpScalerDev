import { type GameGenome } from '../ai/genome';
import { type GameInstance } from './types';

interface Brick { x: number; y: number; width: number; height: number; hp: number; hue: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }

export function createBreakout(canvas: HTMLCanvasElement, genome: GameGenome): GameInstance {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const g = genome.genes;

  const PADDLE_WIDTH = 60 + g.playerSize * 60;
  const PADDLE_HEIGHT = 12;
  const BALL_RADIUS = 5 + g.playerSize * 3;
  const BALL_SPEED = 3 + g.speed * 4;
  const BRICK_ROWS = 4 + Math.floor(g.difficulty * 4);
  const BRICK_COLS = 8 + Math.floor(g.mapSize * 4);
  const hue = Math.floor(g.colorHue * 360);
  const sat = Math.floor(50 + g.colorSaturation * 50);

  let score = 0;
  let gameOver = false;
  let lives = 3;
  const keys: Record<string, boolean> = {};

  const paddle = { x: W / 2 - PADDLE_WIDTH / 2, y: H - 30, width: PADDLE_WIDTH, height: PADDLE_HEIGHT };
  const ball = { x: W / 2, y: H - 50, vx: BALL_SPEED * 0.7, vy: -BALL_SPEED };

  let bricks: Brick[] = [];
  let particles: Particle[] = [];

  function initBricks() {
    bricks = [];
    const brickWidth = (W - 20) / BRICK_COLS - 4;
    const brickHeight = 15;

    for (let r = 0; r < BRICK_ROWS; r++) {
      for (let c = 0; c < BRICK_COLS; c++) {
        bricks.push({
          x: 12 + c * (brickWidth + 4),
          y: 50 + r * (brickHeight + 4),
          width: brickWidth,
          height: brickHeight,
          hp: r < 2 ? 2 : 1,
          hue: (hue + r * 30) % 360,
        });
      }
    }
  }

  function spawnParticles(x: number, y: number, color: string, count: number) {
    const n = Math.ceil(count * (0.3 + g.particleIntensity * 0.7));
    for (let i = 0; i < n; i++) {
      particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 5,
        vy: (Math.random() - 0.5) * 5,
        life: 0.4 + Math.random() * 0.4,
        color,
      });
    }
  }

  function init() {
    score = 0;
    gameOver = false;
    lives = 3;
    paddle.x = W / 2 - PADDLE_WIDTH / 2;
    ball.x = W / 2;
    ball.y = H - 50;
    ball.vx = BALL_SPEED * (Math.random() > 0.5 ? 0.7 : -0.7);
    ball.vy = -BALL_SPEED;
    particles = [];
    initBricks();
  }

  function update(_dt: number) {
    if (gameOver) return;

    const PADDLE_SPEED = 5 + g.speed * 3;
    if (keys['ArrowLeft'] || keys['a']) paddle.x -= PADDLE_SPEED;
    if (keys['ArrowRight'] || keys['d']) paddle.x += PADDLE_SPEED;
    paddle.x = Math.max(0, Math.min(W - paddle.width, paddle.x));

    ball.x += ball.vx;
    ball.y += ball.vy;

    if (ball.x - BALL_RADIUS <= 0) { ball.vx = Math.abs(ball.vx); ball.x = BALL_RADIUS; }
    if (ball.x + BALL_RADIUS >= W) { ball.vx = -Math.abs(ball.vx); ball.x = W - BALL_RADIUS; }
    if (ball.y - BALL_RADIUS <= 0) { ball.vy = Math.abs(ball.vy); ball.y = BALL_RADIUS; }

    if (ball.y + BALL_RADIUS >= H) {
      lives--;
      if (lives <= 0) {
        gameOver = true;
      } else {
        ball.x = paddle.x + paddle.width / 2;
        ball.y = paddle.y - 20;
        ball.vx = BALL_SPEED * (Math.random() > 0.5 ? 0.7 : -0.7);
        ball.vy = -BALL_SPEED;
      }
    }

    if (ball.y + BALL_RADIUS >= paddle.y &&
        ball.y - BALL_RADIUS <= paddle.y + paddle.height &&
        ball.x >= paddle.x && ball.x <= paddle.x + paddle.width &&
        ball.vy > 0) {
      ball.vy = -Math.abs(ball.vy);
      const hitPos = (ball.x - paddle.x) / paddle.width;
      ball.vx = BALL_SPEED * (hitPos - 0.5) * 2;
      ball.y = paddle.y - BALL_RADIUS;
    }

    for (let i = bricks.length - 1; i >= 0; i--) {
      const b = bricks[i];
      if (ball.x + BALL_RADIUS > b.x && ball.x - BALL_RADIUS < b.x + b.width &&
          ball.y + BALL_RADIUS > b.y && ball.y - BALL_RADIUS < b.y + b.height) {

        const overlapLeft = (ball.x + BALL_RADIUS) - b.x;
        const overlapRight = (b.x + b.width) - (ball.x - BALL_RADIUS);
        const overlapTop = (ball.y + BALL_RADIUS) - b.y;
        const overlapBottom = (b.y + b.height) - (ball.y - BALL_RADIUS);
        const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

        if (minOverlap === overlapTop || minOverlap === overlapBottom) {
          ball.vy = -ball.vy;
        } else {
          ball.vx = -ball.vx;
        }

        b.hp--;
        if (b.hp <= 0) {
          score += Math.ceil(10 * (1 + g.rewardValue));
          spawnParticles(b.x + b.width / 2, b.y + b.height / 2, `hsl(${b.hue}, ${sat}%, 60%)`, 6);
          bricks.splice(i, 1);
        }
        break;
      }
    }

    if (bricks.length === 0) {
      score += 500;
      initBricks();
      ball.x = W / 2;
      ball.y = H / 2;
      ball.vx *= 1.05;
      ball.vy = -Math.abs(ball.vy) * 1.05;
    }

    particles = particles.filter(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.03;
      return p.life > 0;
    });
  }

  function render() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `hsl(${(hue + 180) % 360}, 25%, 8%)`);
    grad.addColorStop(1, `hsl(${(hue + 200) % 360}, 25%, 12%)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    for (const b of bricks) {
      ctx.fillStyle = `hsl(${b.hue}, ${sat}%, ${b.hp > 1 ? 50 : 65}%)`;
      ctx.fillRect(b.x, b.y, b.width, b.height);
      ctx.fillStyle = `rgba(255,255,255,${b.hp > 1 ? 0.15 : 0.08})`;
      ctx.fillRect(b.x, b.y, b.width, b.height / 3);
    }

    ctx.fillStyle = `hsl(${hue}, ${sat}%, 55%)`;
    ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);
    ctx.fillStyle = `hsl(${hue}, ${sat}%, 70%)`;
    ctx.fillRect(paddle.x, paddle.y, paddle.width, paddle.height / 3);

    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `hsla(${hue}, ${sat}%, 70%, 0.25)`;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS * 2, 0, Math.PI * 2);
    ctx.fill();

    for (const p of particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'white';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`Score: ${score}`, 15, 25);
    ctx.font = '14px monospace';
    const hearts = Array(lives).fill('\u2764').join('');
    ctx.textAlign = 'right';
    ctx.fillText(`Lives: ${hearts}`, W - 15, 25);
    ctx.textAlign = 'left';
    ctx.font = '12px monospace';
    ctx.fillText(`Gen ${genome.generation} \u2502 ${genome.name}`, 15, H - 10);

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
