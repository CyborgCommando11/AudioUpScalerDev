import { ExtractedParams } from '../ai/nlp.js';

export function generatePlatformerGame(params: ExtractedParams): string {
  const { primaryColor, secondaryColor, backgroundColor, difficulty, speed, title } = params;
  const gravity = 0.5 + difficulty * 0.3;
  const playerSpeed = 3 + speed * 3;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - Platformer</title>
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
<div class="hud">Coins: <span id="coins">0</span> &nbsp;|&nbsp; Level: <span id="level">1</span></div>
<div id="overlay"><h2>Platformer</h2><p>Arrow keys / WASD to move, Space to jump</p><button onclick="startGame()">Play</button></div>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W, H;
function resize() {
  W = Math.min(window.innerWidth - 40, 800);
  H = Math.min(window.innerHeight - 140, 500);
  canvas.width = W; canvas.height = H;
}
resize();

const GRAVITY = ${gravity.toFixed(2)};
const PLAYER_SPEED = ${playerSpeed.toFixed(1)};
const JUMP_FORCE = -10;

let player, platforms, coins, enemies, cameraX, score, level, running, animId;

function generateLevel(lvl) {
  platforms = [{ x: 0, y: H - 30, w: W * 3, h: 30 }];
  coins = [];
  enemies = [];
  const numPlats = 8 + lvl * 3;
  for (let i = 0; i < numPlats; i++) {
    const x = 200 + i * (120 + Math.random() * 100);
    const y = H - 80 - Math.random() * 250;
    const w = 60 + Math.random() * 100;
    platforms.push({ x, y, w, h: 14 });

    if (Math.random() > 0.4) {
      coins.push({ x: x + w / 2, y: y - 25, r: 8, collected: false });
    }
    if (Math.random() > 0.6 && lvl > 0) {
      enemies.push({ x: x, y: y - 24, w: 24, h: 24, dir: 1, speed: 1 + lvl * 0.3, minX: x, maxX: x + w - 24 });
    }
  }
  const finishX = 200 + numPlats * 170;
  platforms.push({ x: finishX, y: H - 30 - 100, w: 80, h: 14, isFinish: true });
  coins.push({ x: finishX + 40, y: H - 30 - 140, r: 12, collected: false, isGoal: true });
}

function startGame() {
  document.getElementById('overlay').style.display = 'none';
  score = 0; level = 1;
  document.getElementById('coins').textContent = '0';
  document.getElementById('level').textContent = '1';
  player = { x: 50, y: H - 80, w: 24, h: 32, vx: 0, vy: 0, grounded: false };
  cameraX = 0;
  generateLevel(level);
  running = true;
  if (animId) cancelAnimationFrame(animId);
  loop();
}

let keys = {};
document.addEventListener('keydown', e => { keys[e.key] = true; if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault(); });
document.addEventListener('keyup', e => { keys[e.key] = false; });

function update() {
  if (keys['ArrowLeft'] || keys['a']) player.vx = -PLAYER_SPEED;
  else if (keys['ArrowRight'] || keys['d']) player.vx = PLAYER_SPEED;
  else player.vx *= 0.8;

  if ((keys[' '] || keys['ArrowUp'] || keys['w']) && player.grounded) {
    player.vy = JUMP_FORCE;
    player.grounded = false;
  }

  player.vy += GRAVITY;
  player.x += player.vx;
  player.y += player.vy;
  player.grounded = false;

  for (const p of platforms) {
    if (player.x + player.w > p.x && player.x < p.x + p.w &&
        player.y + player.h > p.y && player.y + player.h < p.y + p.h + 10 && player.vy >= 0) {
      player.y = p.y - player.h;
      player.vy = 0;
      player.grounded = true;
    }
  }

  if (player.y > H + 100) {
    player.x = 50; player.y = H - 80; player.vx = 0; player.vy = 0; cameraX = 0;
  }

  for (const c of coins) {
    if (c.collected) continue;
    const dx = (player.x + player.w / 2) - c.x;
    const dy = (player.y + player.h / 2) - c.y;
    if (Math.sqrt(dx * dx + dy * dy) < c.r + 16) {
      c.collected = true;
      if (c.isGoal) {
        level++;
        document.getElementById('level').textContent = level;
        player.x = 50; player.y = H - 80; cameraX = 0;
        generateLevel(level);
        return;
      }
      score++;
      document.getElementById('coins').textContent = score;
    }
  }

  for (const e of enemies) {
    e.x += e.dir * e.speed;
    if (e.x <= e.minX || e.x >= e.maxX) e.dir *= -1;

    if (player.x + player.w > e.x && player.x < e.x + e.w &&
        player.y + player.h > e.y && player.y < e.y + e.h) {
      if (player.vy > 0 && player.y + player.h < e.y + e.h / 2) {
        e.x = -1000; player.vy = JUMP_FORCE * 0.6; score += 5;
        document.getElementById('coins').textContent = score;
      } else {
        player.x = 50; player.y = H - 80; player.vx = 0; player.vy = 0; cameraX = 0;
      }
    }
  }

  cameraX += (player.x - W / 3 - cameraX) * 0.1;
  if (cameraX < 0) cameraX = 0;
}

function draw() {
  ctx.fillStyle = '${backgroundColor}';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(-cameraX, 0);

  for (const p of platforms) {
    ctx.fillStyle = p.isFinish ? '${secondaryColor}' : '${primaryColor}44';
    ctx.strokeStyle = '${primaryColor}66';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, 4);
    ctx.fill(); ctx.stroke();
  }

  for (const c of coins) {
    if (c.collected) continue;
    ctx.fillStyle = c.isGoal ? '${secondaryColor}' : '#fbbf24';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  for (const e of enemies) {
    ctx.fillStyle = '#ef4444';
    ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 8;
    ctx.fillRect(e.x, e.y, e.w, e.h);
  }
  ctx.shadowBlur = 0;

  ctx.fillStyle = '${primaryColor}';
  ctx.shadowColor = '${primaryColor}'; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.roundRect(player.x, player.y, player.w, player.h, 4);
  ctx.fill();

  ctx.fillStyle = '#fff';
  ctx.shadowBlur = 0;
  ctx.fillRect(player.x + 6, player.y + 8, 4, 4);
  ctx.fillRect(player.x + 14, player.y + 8, 4, 4);

  ctx.restore();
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
