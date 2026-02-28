import { type GameGenome } from '../ai/genome';
import { type GameInstance } from './types';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }

export function createSnake(canvas: HTMLCanvasElement, genome: GameGenome): GameInstance {
  const ctx = canvas.getContext('2d')!;
  const g = genome.genes;

  const CELL_SIZE = 15 + Math.floor(g.playerSize * 10);
  const COLS = Math.floor(canvas.width / CELL_SIZE);
  const ROWS = Math.floor(canvas.height / CELL_SIZE);
  const TICK_RATE = Math.max(3, Math.floor(15 - g.speed * 12));
  const hue = Math.floor(g.colorHue * 360);
  const sat = Math.floor(50 + g.colorSaturation * 50);

  let score = 0;
  let gameOver = false;
  let tickCounter = 0;

  let snake: { x: number; y: number }[] = [];
  let direction = { x: 1, y: 0 };
  let nextDirection = { x: 1, y: 0 };
  let food = { x: 0, y: 0 };
  let obstacles: { x: number; y: number }[] = [];
  let particles: Particle[] = [];

  function placeFood() {
    for (let attempt = 0; attempt < 200; attempt++) {
      const fx = Math.floor(Math.random() * COLS);
      const fy = Math.floor(Math.random() * ROWS);
      const onSnake = snake.some(s => s.x === fx && s.y === fy);
      const onObstacle = obstacles.some(o => o.x === fx && o.y === fy);
      if (!onSnake && !onObstacle) {
        food = { x: fx, y: fy };
        return;
      }
    }
  }

  function spawnParticles(cellX: number, cellY: number, color: string) {
    const n = Math.ceil(5 * (0.3 + g.particleIntensity * 0.7));
    const px = cellX * CELL_SIZE + CELL_SIZE / 2;
    const py = cellY * CELL_SIZE + CELL_SIZE / 2;
    for (let i = 0; i < n; i++) {
      particles.push({
        x: px, y: py,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        life: 0.6 + Math.random() * 0.4,
        color,
      });
    }
  }

  function init() {
    score = 0;
    gameOver = false;
    tickCounter = 0;
    particles = [];

    const startX = Math.floor(COLS / 2);
    const startY = Math.floor(ROWS / 2);
    snake = [
      { x: startX, y: startY },
      { x: startX - 1, y: startY },
      { x: startX - 2, y: startY },
    ];
    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };

    obstacles = [];
    const numObstacles = Math.floor(g.obstacleFreq * 15);
    for (let i = 0; i < numObstacles; i++) {
      const ox = Math.floor(Math.random() * COLS);
      const oy = Math.floor(Math.random() * ROWS);
      if (Math.abs(ox - startX) > 3 || Math.abs(oy - startY) > 3) {
        obstacles.push({ x: ox, y: oy });
      }
    }

    placeFood();
  }

  function update(_dt: number) {
    if (gameOver) return;

    tickCounter++;
    if (tickCounter < TICK_RATE) {
      particles = particles.filter(p => { p.x += p.vx; p.y += p.vy; p.life -= 0.03; return p.life > 0; });
      return;
    }
    tickCounter = 0;

    direction = nextDirection;
    const head = snake[0];
    const newHead = { x: head.x + direction.x, y: head.y + direction.y };

    if (newHead.x < 0 || newHead.x >= COLS || newHead.y < 0 || newHead.y >= ROWS) {
      gameOver = true;
      return;
    }

    if (snake.some(s => s.x === newHead.x && s.y === newHead.y)) {
      gameOver = true;
      return;
    }

    if (obstacles.some(o => o.x === newHead.x && o.y === newHead.y)) {
      gameOver = true;
      return;
    }

    snake.unshift(newHead);

    if (newHead.x === food.x && newHead.y === food.y) {
      score += Math.ceil(10 * (1 + g.rewardValue));
      spawnParticles(food.x, food.y, 'hsl(50, 90%, 60%)');
      placeFood();
    } else {
      snake.pop();
    }

    particles = particles.filter(p => { p.x += p.vx; p.y += p.vy; p.life -= 0.03; return p.life > 0; });
  }

  function render() {
    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = `hsl(${(hue + 180) % 360}, 20%, 8%)`;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = `hsl(${(hue + 180) % 360}, 15%, 13%)`;
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL_SIZE, 0);
      ctx.lineTo(x * CELL_SIZE, ROWS * CELL_SIZE);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL_SIZE);
      ctx.lineTo(COLS * CELL_SIZE, y * CELL_SIZE);
      ctx.stroke();
    }

    ctx.fillStyle = `hsl(${hue}, 20%, 28%)`;
    for (const o of obstacles) {
      ctx.fillRect(o.x * CELL_SIZE + 1, o.y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
    }

    ctx.fillStyle = 'hsl(50, 90%, 55%)';
    ctx.beginPath();
    ctx.arc(food.x * CELL_SIZE + CELL_SIZE / 2, food.y * CELL_SIZE + CELL_SIZE / 2, CELL_SIZE / 2 - 2, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < snake.length; i++) {
      const s = snake[i];
      const lightness = 55 - (i / snake.length) * 20;
      ctx.fillStyle = i === 0
        ? `hsl(${hue}, ${sat}%, 70%)`
        : `hsl(${hue}, ${sat}%, ${lightness}%)`;
      ctx.fillRect(s.x * CELL_SIZE + 1, s.y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
    }

    if (snake.length > 0) {
      const head = snake[0];
      ctx.fillStyle = 'white';
      const eyeSize = Math.max(2, CELL_SIZE * 0.15);
      const cx = head.x * CELL_SIZE + CELL_SIZE / 2;
      const cy = head.y * CELL_SIZE + CELL_SIZE / 2;
      const offsetX = direction.x * CELL_SIZE * 0.15;
      const offsetY = direction.y * CELL_SIZE * 0.15;
      ctx.beginPath();
      ctx.arc(cx + offsetX - 3, cy + offsetY - 3, eyeSize, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + offsetX + 3, cy + offsetY + 3, eyeSize, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'white';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`Score: ${score}`, 15, 30);
    ctx.font = '12px monospace';
    ctx.fillText(`Length: ${snake.length} \u2502 Gen ${genome.generation} \u2502 ${genome.name}`, 15, 50);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'white';
      ctx.font = 'bold 36px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', W / 2, H / 2 - 20);
      ctx.font = '18px monospace';
      ctx.fillText(`Score: ${score} \u2502 Length: ${snake.length}`, W / 2, H / 2 + 20);
      ctx.font = '14px monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillText('Press R to restart', W / 2, H / 2 + 50);
      ctx.textAlign = 'left';
    }
  }

  function handleKeyDown(key: string) {
    switch (key) {
      case 'ArrowUp': case 'w':
        if (direction.y !== 1) nextDirection = { x: 0, y: -1 };
        break;
      case 'ArrowDown': case 's':
        if (direction.y !== -1) nextDirection = { x: 0, y: 1 };
        break;
      case 'ArrowLeft': case 'a':
        if (direction.x !== 1) nextDirection = { x: -1, y: 0 };
        break;
      case 'ArrowRight': case 'd':
        if (direction.x !== -1) nextDirection = { x: 1, y: 0 };
        break;
      case 'r': case 'R':
        if (gameOver) reset();
        break;
    }
  }

  function handleKeyUp(_key: string) { /* no-op */ }
  function getScore() { return score; }
  function isGameOver() { return gameOver; }
  function reset() { init(); }
  function destroy() { /* no-op */ }

  return { init, update, render, handleKeyDown, handleKeyUp, getScore, isGameOver, reset, destroy };
}
