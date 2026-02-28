import { ExtractedParams } from '../ai/nlp.js';

export function generateRacingGame(params: ExtractedParams): string {
  const { primaryColor, secondaryColor, backgroundColor, difficulty, speed, title } = params;
  const obstacleRate = Math.round(60 - difficulty * 30);
  const roadSpeed = 3 + speed * 5;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - Racing</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: ${backgroundColor}; display: flex; flex-direction: column;
    align-items: center; justify-content: center; min-height: 100vh;
    font-family: 'Segoe UI', system-ui, sans-serif; color: #fff; overflow: hidden;
  }
  h1 { font-size: 1.5rem; margin-bottom: 12px; color: ${primaryColor}; }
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
<div class="hud">Score: <span id="score">0</span> &nbsp;|&nbsp; Speed: <span id="speed">0</span></div>
<div id="overlay"><h2>Racing</h2><p>Arrow keys or A/D to steer</p><button onclick="startGame()">Play</button></div>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W, H;
function resize() {
  W = Math.min(window.innerWidth - 40, 400);
  H = Math.min(window.innerHeight - 140, 700);
  canvas.width = W; canvas.height = H;
}
resize();

const ROAD_W = W * 0.6;
const ROAD_X = (W - ROAD_W) / 2;
const CAR_W = 30, CAR_H = 50;
const BASE_SPEED = ${roadSpeed.toFixed(1)};
const OBS_RATE = ${obstacleRate};

let car, obstacles, roadLines, score, gameSpeed, frame, running, animId;

function startGame() {
  document.getElementById('overlay').style.display = 'none';
  car = { x: W / 2 - CAR_W / 2, y: H - 100 };
  obstacles = [];
  roadLines = [];
  for (let i = 0; i < 10; i++) roadLines.push({ y: i * 80 });
  score = 0; gameSpeed = BASE_SPEED; frame = 0; running = true;
  document.getElementById('score').textContent = '0';
  if (animId) cancelAnimationFrame(animId);
  loop();
}

let keys = {};
document.addEventListener('keydown', e => { keys[e.key] = true; e.preventDefault(); });
document.addEventListener('keyup', e => { keys[e.key] = false; });

let touchX = null;
canvas.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; e.preventDefault(); });
canvas.addEventListener('touchmove', e => {
  const dx = e.touches[0].clientX - touchX;
  car.x = Math.max(ROAD_X + 5, Math.min(ROAD_X + ROAD_W - CAR_W - 5, car.x + dx));
  touchX = e.touches[0].clientX;
  e.preventDefault();
});

function update() {
  frame++;
  gameSpeed = BASE_SPEED + score * 0.02;
  document.getElementById('speed').textContent = Math.round(gameSpeed * 30);

  if (keys['ArrowLeft'] || keys['a']) car.x = Math.max(ROAD_X + 5, car.x - 5);
  if (keys['ArrowRight'] || keys['d']) car.x = Math.min(ROAD_X + ROAD_W - CAR_W - 5, car.x + 5);

  roadLines.forEach(l => { l.y += gameSpeed; if (l.y > H) l.y -= H + 80; });

  if (frame % OBS_RATE === 0) {
    const lanes = 3;
    const laneW = ROAD_W / lanes;
    const lane = Math.floor(Math.random() * lanes);
    const w = laneW * 0.6;
    obstacles.push({
      x: ROAD_X + lane * laneW + (laneW - w) / 2,
      y: -60, w, h: 50,
      color: ['#ef4444', '#3b82f6', '#a855f7', '#f59e0b'][Math.floor(Math.random() * 4)]
    });
  }

  obstacles = obstacles.filter(o => {
    o.y += gameSpeed;
    if (o.y > H + 60) { score++; document.getElementById('score').textContent = score; return false; }

    if (car.x + CAR_W > o.x && car.x < o.x + o.w && car.y < o.y + o.h && car.y + CAR_H > o.y) {
      running = false;
      const ov = document.getElementById('overlay');
      ov.innerHTML = '<h2>Crash!</h2><p>Score: ' + score + '</p><button onclick="startGame()">Retry</button>';
      ov.style.display = 'block';
      return false;
    }
    return true;
  });
}

function draw() {
  ctx.fillStyle = '${backgroundColor}';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#33333366';
  ctx.fillRect(ROAD_X, 0, ROAD_W, H);

  ctx.strokeStyle = '${primaryColor}44';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(ROAD_X, 0); ctx.lineTo(ROAD_X, H); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ROAD_X + ROAD_W, 0); ctx.lineTo(ROAD_X + ROAD_W, H); ctx.stroke();

  ctx.setLineDash([30, 20]);
  ctx.strokeStyle = '${primaryColor}33';
  for (const l of roadLines) {
    ctx.beginPath();
    ctx.moveTo(W / 2, l.y - 40);
    ctx.lineTo(W / 2, l.y + 40);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  for (const o of obstacles) {
    ctx.fillStyle = o.color;
    ctx.shadowColor = o.color; ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.roundRect(o.x, o.y, o.w, o.h, 6);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  ctx.fillStyle = '${primaryColor}';
  ctx.shadowColor = '${primaryColor}'; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.roundRect(car.x, car.y, CAR_W, CAR_H, 6);
  ctx.fill();

  ctx.fillStyle = '#ffffff33';
  ctx.fillRect(car.x + 4, car.y + 4, CAR_W - 8, 12);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(car.x + 4, car.y + CAR_H - 8, 8, 6);
  ctx.fillRect(car.x + CAR_W - 12, car.y + CAR_H - 8, 8, 6);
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
