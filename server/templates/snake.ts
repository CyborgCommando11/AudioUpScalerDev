import { ExtractedParams } from '../ai/nlp.js';

export function generateSnakeGame(params: ExtractedParams): string {
  const { primaryColor, secondaryColor, backgroundColor, difficulty, speed, title } = params;
  const baseSpeed = Math.round(200 - speed * 140);
  const gridSize = difficulty > 0.7 ? 25 : difficulty > 0.4 ? 20 : 15;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - Snake</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: ${backgroundColor};
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    min-height: 100vh; font-family: 'Segoe UI', system-ui, sans-serif; color: #fff;
    overflow: hidden;
  }
  h1 { font-size: 1.5rem; margin-bottom: 12px; color: ${primaryColor}; text-shadow: 0 0 20px ${primaryColor}44; }
  canvas { border: 2px solid ${primaryColor}44; border-radius: 8px; box-shadow: 0 0 30px ${primaryColor}22; }
  .hud { display: flex; gap: 24px; margin-top: 12px; font-size: 1rem; }
  .hud span { color: ${secondaryColor}; }
  #overlay {
    position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
    background: ${backgroundColor}ee; padding: 32px 48px; border-radius: 16px;
    text-align: center; border: 2px solid ${primaryColor}66;
    box-shadow: 0 0 40px ${primaryColor}33;
  }
  #overlay h2 { font-size: 2rem; color: ${primaryColor}; margin-bottom: 8px; }
  #overlay p { color: #94a3b8; margin-bottom: 16px; }
  #overlay button {
    background: ${primaryColor}; color: #fff; border: none; padding: 10px 28px;
    border-radius: 8px; font-size: 1rem; cursor: pointer; transition: 0.2s;
  }
  #overlay button:hover { transform: scale(1.05); box-shadow: 0 0 20px ${primaryColor}66; }
</style>
</head>
<body>
<h1>${title}</h1>
<canvas id="c"></canvas>
<div class="hud">Score: <span id="score">0</span> &nbsp;|&nbsp; Best: <span id="best">0</span></div>
<div id="overlay"><h2>Snake</h2><p>Use arrow keys or WASD to move</p><button onclick="startGame()">Play</button></div>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const GRID = ${gridSize};
let CELL, W, H;

function resize() {
  const s = Math.min(window.innerWidth - 40, window.innerHeight - 140, 600);
  canvas.width = canvas.height = s;
  W = H = s;
  CELL = s / GRID;
}
resize();
window.addEventListener('resize', resize);

let snake, dir, nextDir, food, score, best = 0, gameLoop, running = false;

function startGame() {
  document.getElementById('overlay').style.display = 'none';
  const mid = Math.floor(GRID / 2);
  snake = [{x: mid, y: mid}, {x: mid - 1, y: mid}, {x: mid - 2, y: mid}];
  dir = {x: 1, y: 0};
  nextDir = {x: 1, y: 0};
  score = 0;
  document.getElementById('score').textContent = '0';
  placeFood();
  running = true;
  if (gameLoop) clearInterval(gameLoop);
  gameLoop = setInterval(update, ${baseSpeed});
}

function placeFood() {
  do { food = {x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID)}; }
  while (snake.some(s => s.x === food.x && s.y === food.y));
}

function update() {
  dir = nextDir;
  const head = {x: snake[0].x + dir.x, y: snake[0].y + dir.y};
  if (head.x < 0 || head.x >= GRID || head.y < 0 || head.y >= GRID || snake.some(s => s.x === head.x && s.y === head.y)) {
    running = false;
    clearInterval(gameLoop);
    best = Math.max(best, score);
    document.getElementById('best').textContent = best;
    const ov = document.getElementById('overlay');
    ov.innerHTML = '<h2>Game Over</h2><p>Score: ' + score + '</p><button onclick="startGame()">Retry</button>';
    ov.style.display = 'block';
    return;
  }
  snake.unshift(head);
  if (head.x === food.x && head.y === food.y) {
    score++;
    document.getElementById('score').textContent = score;
    placeFood();
  } else {
    snake.pop();
  }
  draw();
}

function draw() {
  ctx.fillStyle = '${backgroundColor}';
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i <= GRID; i++) {
    ctx.strokeStyle = '${primaryColor}11';
    ctx.beginPath();
    ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, H);
    ctx.moveTo(0, i * CELL); ctx.lineTo(W, i * CELL);
    ctx.stroke();
  }

  ctx.shadowColor = '${secondaryColor}';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '${secondaryColor}';
  ctx.beginPath();
  ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL / 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  snake.forEach((seg, i) => {
    const t = 1 - i / snake.length;
    ctx.fillStyle = i === 0 ? '${primaryColor}' : '${primaryColor}' + Math.round(50 + t * 205).toString(16).padStart(2, '0');
    ctx.shadowColor = '${primaryColor}';
    ctx.shadowBlur = i === 0 ? 12 : 4;
    const pad = i === 0 ? 1 : 2;
    ctx.beginPath();
    ctx.roundRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, 4);
    ctx.fill();
  });
  ctx.shadowBlur = 0;
}

document.addEventListener('keydown', e => {
  if (!running) return;
  const map = {ArrowUp: {x:0,y:-1}, ArrowDown: {x:0,y:1}, ArrowLeft: {x:-1,y:0}, ArrowRight: {x:1,y:0},
    w: {x:0,y:-1}, s: {x:0,y:1}, a: {x:-1,y:0}, d: {x:1,y:0}};
  const nd = map[e.key];
  if (nd && (nd.x + dir.x !== 0 || nd.y + dir.y !== 0)) { nextDir = nd; e.preventDefault(); }
});

draw();
</script>
</body>
</html>`;
}
