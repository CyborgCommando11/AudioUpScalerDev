import { ExtractedParams } from '../ai/nlp.js';

export function generateBreakoutGame(params: ExtractedParams): string {
  const { primaryColor, secondaryColor, backgroundColor, difficulty, speed, title } = params;
  const rows = Math.round(3 + difficulty * 4);
  const cols = Math.round(6 + difficulty * 4);
  const ballSpeed = 3 + speed * 4;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - Breakout</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: ${backgroundColor}; display: flex; flex-direction: column;
    align-items: center; justify-content: center; min-height: 100vh;
    font-family: 'Segoe UI', system-ui, sans-serif; color: #fff; overflow: hidden;
  }
  h1 { font-size: 1.5rem; margin-bottom: 12px; color: ${primaryColor}; text-shadow: 0 0 20px ${primaryColor}44; }
  canvas { border: 2px solid ${primaryColor}44; border-radius: 8px; }
  .hud { display: flex; gap: 24px; margin-top: 12px; }
  .hud span { color: ${secondaryColor}; }
  #overlay {
    position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
    background: ${backgroundColor}ee; padding: 32px 48px; border-radius: 16px;
    text-align: center; border: 2px solid ${primaryColor}66;
  }
  #overlay h2 { font-size: 2rem; color: ${primaryColor}; margin-bottom: 8px; }
  #overlay p { color: #94a3b8; margin-bottom: 16px; }
  button {
    background: ${primaryColor}; color: #fff; border: none; padding: 10px 28px;
    border-radius: 8px; font-size: 1rem; cursor: pointer;
  }
  button:hover { transform: scale(1.05); }
</style>
</head>
<body>
<h1>${title}</h1>
<canvas id="c"></canvas>
<div class="hud">Score: <span id="score">0</span> &nbsp;|&nbsp; Lives: <span id="lives">3</span></div>
<div id="overlay"><h2>Breakout</h2><p>Move mouse or arrow keys to control paddle</p><button onclick="startGame()">Play</button></div>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W, H;
function resize() {
  W = Math.min(window.innerWidth - 40, 700);
  H = Math.min(window.innerHeight - 140, 500);
  canvas.width = W; canvas.height = H;
}
resize();

const ROWS = ${rows}, COLS = ${cols};
const BALL_R = 6, PADDLE_W = 100, PADDLE_H = 12;
const SPEED = ${ballSpeed.toFixed(1)};
const colors = ['${primaryColor}', '${secondaryColor}', '#ef4444', '#f59e0b', '#22c55e', '#a855f7', '#06b6d4'];

let bricks, paddle, ball, score, lives, running = false, animId;

function initBricks() {
  bricks = [];
  const bw = (W - 20) / COLS;
  const bh = 20;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      bricks.push({ x: 10 + c * bw, y: 40 + r * (bh + 4), w: bw - 4, h: bh, color: colors[r % colors.length], alive: true });
    }
  }
}

function startGame() {
  document.getElementById('overlay').style.display = 'none';
  score = 0; lives = 3;
  document.getElementById('score').textContent = '0';
  document.getElementById('lives').textContent = '3';
  paddle = { x: W / 2 - PADDLE_W / 2, y: H - 30 };
  ball = { x: W / 2, y: H - 50, vx: SPEED * 0.7, vy: -SPEED };
  initBricks();
  running = true;
  if (animId) cancelAnimationFrame(animId);
  loop();
}

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  paddle.x = Math.max(0, Math.min(W - PADDLE_W, e.clientX - rect.left - PADDLE_W / 2));
});

let keys = {};
document.addEventListener('keydown', e => { keys[e.key] = true; });
document.addEventListener('keyup', e => { keys[e.key] = false; });

function update() {
  if (keys['ArrowLeft'] || keys['a']) paddle.x = Math.max(0, paddle.x - 7);
  if (keys['ArrowRight'] || keys['d']) paddle.x = Math.min(W - PADDLE_W, paddle.x + 7);

  ball.x += ball.vx;
  ball.y += ball.vy;

  if (ball.x - BALL_R <= 0 || ball.x + BALL_R >= W) ball.vx *= -1;
  if (ball.y - BALL_R <= 0) ball.vy *= -1;

  if (ball.y + BALL_R >= paddle.y && ball.x >= paddle.x && ball.x <= paddle.x + PADDLE_W && ball.vy > 0) {
    ball.vy = -Math.abs(ball.vy);
    ball.vx = ((ball.x - (paddle.x + PADDLE_W / 2)) / (PADDLE_W / 2)) * SPEED;
  }

  for (const b of bricks) {
    if (!b.alive) continue;
    if (ball.x + BALL_R > b.x && ball.x - BALL_R < b.x + b.w && ball.y + BALL_R > b.y && ball.y - BALL_R < b.y + b.h) {
      b.alive = false;
      ball.vy *= -1;
      score += 10;
      document.getElementById('score').textContent = score;
    }
  }

  if (bricks.every(b => !b.alive)) {
    running = false;
    const ov = document.getElementById('overlay');
    ov.innerHTML = '<h2>You Win!</h2><p>Score: ' + score + '</p><button onclick="startGame()">Play Again</button>';
    ov.style.display = 'block';
    return;
  }

  if (ball.y > H + 20) {
    lives--;
    document.getElementById('lives').textContent = lives;
    if (lives <= 0) {
      running = false;
      const ov = document.getElementById('overlay');
      ov.innerHTML = '<h2>Game Over</h2><p>Score: ' + score + '</p><button onclick="startGame()">Retry</button>';
      ov.style.display = 'block';
    } else {
      ball = { x: W / 2, y: H - 50, vx: SPEED * 0.7, vy: -SPEED };
    }
  }
}

function draw() {
  ctx.fillStyle = '${backgroundColor}';
  ctx.fillRect(0, 0, W, H);

  for (const b of bricks) {
    if (!b.alive) continue;
    ctx.fillStyle = b.color;
    ctx.shadowColor = b.color; ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 4);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  ctx.fillStyle = '${primaryColor}';
  ctx.shadowColor = '${primaryColor}'; ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.roundRect(paddle.x, paddle.y, PADDLE_W, PADDLE_H, 6);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#fff'; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function loop() {
  if (!running) return;
  update(); draw();
  animId = requestAnimationFrame(loop);
}
</script>
</body>
</html>`;
}
