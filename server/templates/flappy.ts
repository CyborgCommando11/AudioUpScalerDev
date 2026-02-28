import { ExtractedParams } from '../ai/nlp.js';

export function generateFlappyGame(params: ExtractedParams): string {
  const { primaryColor, secondaryColor, backgroundColor, difficulty, speed, title } = params;
  const gap = Math.round(180 - difficulty * 60);
  const pipeSpeed = 2 + speed * 3;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - Flappy</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: ${backgroundColor}; display: flex; flex-direction: column;
    align-items: center; justify-content: center; min-height: 100vh;
    font-family: 'Segoe UI', system-ui, sans-serif; color: #fff; overflow: hidden;
  }
  h1 { font-size: 1.5rem; margin-bottom: 12px; color: ${primaryColor}; }
  canvas { border: 2px solid ${primaryColor}44; border-radius: 8px; cursor: pointer; }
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
<div class="hud">Score: <span id="score">0</span> &nbsp;|&nbsp; Best: <span id="best">0</span></div>
<div id="overlay"><h2>Flappy</h2><p>Click or press Space to flap</p><button onclick="startGame()">Play</button></div>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W, H;
function resize() {
  W = Math.min(window.innerWidth - 40, 400);
  H = Math.min(window.innerHeight - 140, 600);
  canvas.width = W; canvas.height = H;
}
resize();

const GRAVITY = 0.4;
const FLAP = -7;
const GAP = ${gap};
const PIPE_W = 52;
const PIPE_SPEED = ${pipeSpeed.toFixed(1)};
const BIRD_R = 14;

let bird, pipes, score, best = 0, frame, running, animId;

function startGame() {
  document.getElementById('overlay').style.display = 'none';
  bird = { x: W * 0.25, y: H / 2, vy: 0, rotation: 0 };
  pipes = [];
  score = 0; frame = 0; running = true;
  document.getElementById('score').textContent = '0';
  if (animId) cancelAnimationFrame(animId);
  loop();
}

function flap() {
  if (!running) return;
  bird.vy = FLAP;
}

canvas.addEventListener('click', flap);
canvas.addEventListener('touchstart', e => { e.preventDefault(); flap(); });
document.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); flap(); } });

function update() {
  frame++;
  bird.vy += GRAVITY;
  bird.y += bird.vy;
  bird.rotation = Math.min(Math.max(bird.vy * 3, -30), 70);

  if (frame % 90 === 0) {
    const gapY = 80 + Math.random() * (H - GAP - 160);
    pipes.push({ x: W + PIPE_W, gapY, scored: false });
  }

  pipes = pipes.filter(p => {
    p.x -= PIPE_SPEED;

    if (!p.scored && p.x + PIPE_W < bird.x) {
      score++;
      document.getElementById('score').textContent = score;
      p.scored = true;
    }

    const inX = bird.x + BIRD_R > p.x && bird.x - BIRD_R < p.x + PIPE_W;
    const hitTop = bird.y - BIRD_R < p.gapY;
    const hitBot = bird.y + BIRD_R > p.gapY + GAP;

    if (inX && (hitTop || hitBot)) { die(); return false; }
    return p.x > -PIPE_W;
  });

  if (bird.y + BIRD_R > H || bird.y - BIRD_R < 0) die();
}

function die() {
  running = false;
  best = Math.max(best, score);
  document.getElementById('best').textContent = best;
  const ov = document.getElementById('overlay');
  ov.innerHTML = '<h2>Game Over</h2><p>Score: ' + score + '</p><button onclick="startGame()">Retry</button>';
  ov.style.display = 'block';
}

function draw() {
  ctx.fillStyle = '${backgroundColor}';
  ctx.fillRect(0, 0, W, H);

  for (const p of pipes) {
    const grad = ctx.createLinearGradient(p.x, 0, p.x + PIPE_W, 0);
    grad.addColorStop(0, '${secondaryColor}88');
    grad.addColorStop(1, '${secondaryColor}44');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.roundRect(p.x, 0, PIPE_W, p.gapY, [0, 0, 8, 8]);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(p.x, p.gapY + GAP, PIPE_W, H - p.gapY - GAP, [8, 8, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '${secondaryColor}';
    ctx.fillRect(p.x - 4, p.gapY - 20, PIPE_W + 8, 20);
    ctx.fillRect(p.x - 4, p.gapY + GAP, PIPE_W + 8, 20);
  }

  ctx.save();
  ctx.translate(bird.x, bird.y);
  ctx.rotate(bird.rotation * Math.PI / 180);

  ctx.fillStyle = '${primaryColor}';
  ctx.shadowColor = '${primaryColor}'; ctx.shadowBlur = 15;
  ctx.beginPath();
  ctx.ellipse(0, 0, BIRD_R + 2, BIRD_R, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(5, -3, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(6, -3, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(BIRD_R + 2, -2);
  ctx.lineTo(BIRD_R + 10, 0);
  ctx.lineTo(BIRD_R + 2, 3);
  ctx.closePath();
  ctx.fill();

  const wingY = Math.sin(frame * 0.3) * 5;
  ctx.fillStyle = '${primaryColor}cc';
  ctx.beginPath();
  ctx.ellipse(-4, wingY, 10, 5, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function loop() {
  if (!running) return;
  update(); draw();
  animId = requestAnimationFrame(loop);
}
draw();
</script>
</body>
</html>`;
}
