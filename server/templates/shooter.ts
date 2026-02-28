import { ExtractedParams } from '../ai/nlp.js';

export function generateShooterGame(params: ExtractedParams): string {
  const { primaryColor, secondaryColor, backgroundColor, difficulty, speed, title } = params;
  const enemyRate = Math.round(90 - difficulty * 60);
  const bulletSpeed = 6 + speed * 4;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - Space Shooter</title>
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
<div class="hud">Score: <span id="score">0</span> &nbsp;|&nbsp; Wave: <span id="wave">1</span></div>
<div id="overlay"><h2>Space Shooter</h2><p>Arrow keys to move, Space to shoot</p><button onclick="startGame()">Play</button></div>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W, H;
function resize() {
  W = Math.min(window.innerWidth - 40, 600);
  H = Math.min(window.innerHeight - 140, 700);
  canvas.width = W; canvas.height = H;
}
resize();

const BULLET_SPEED = ${bulletSpeed.toFixed(1)};
const ENEMY_RATE = ${enemyRate};

let player, bullets, enemies, particles, stars, score, wave, frame, running, animId;

function initStars() {
  stars = [];
  for (let i = 0; i < 100; i++) {
    stars.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 2 + 0.5, speed: Math.random() * 1.5 + 0.5 });
  }
}

function startGame() {
  document.getElementById('overlay').style.display = 'none';
  player = { x: W / 2, y: H - 60, w: 30, h: 30 };
  bullets = []; enemies = []; particles = []; score = 0; wave = 1; frame = 0;
  document.getElementById('score').textContent = '0';
  document.getElementById('wave').textContent = '1';
  initStars();
  running = true;
  if (animId) cancelAnimationFrame(animId);
  loop();
}

let keys = {};
document.addEventListener('keydown', e => { keys[e.key] = true; if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault(); });
document.addEventListener('keyup', e => { keys[e.key] = false; });

function spawnParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 3 + 1;
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 30 + Math.random() * 20, color });
  }
}

function update() {
  frame++;

  if (keys['ArrowLeft'] || keys['a']) player.x = Math.max(0, player.x - 5);
  if (keys['ArrowRight'] || keys['d']) player.x = Math.min(W - player.w, player.x + 5);
  if (keys['ArrowUp'] || keys['w']) player.y = Math.max(0, player.y - 4);
  if (keys['ArrowDown'] || keys['s']) player.y = Math.min(H - player.h, player.y + 4);
  if (keys[' '] && frame % 8 === 0) {
    bullets.push({ x: player.x + player.w / 2 - 2, y: player.y, w: 4, h: 12 });
  }

  bullets = bullets.filter(b => { b.y -= BULLET_SPEED; return b.y > -20; });

  const rate = Math.max(15, ENEMY_RATE - wave * 5);
  if (frame % rate === 0) {
    const size = 20 + Math.random() * 20;
    enemies.push({ x: Math.random() * (W - size), y: -size, w: size, h: size, vy: 1 + Math.random() * 2 + wave * 0.2, hp: 1 + Math.floor(wave / 3) });
  }

  enemies = enemies.filter(e => {
    e.y += e.vy;
    if (e.y > H + 40) return false;

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      if (b.x + b.w > e.x && b.x < e.x + e.w && b.y < e.y + e.h && b.y + b.h > e.y) {
        bullets.splice(i, 1);
        e.hp--;
        if (e.hp <= 0) {
          score += 10;
          document.getElementById('score').textContent = score;
          spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '${secondaryColor}', 12);
          if (score > 0 && score % 100 === 0) {
            wave++;
            document.getElementById('wave').textContent = wave;
          }
          return false;
        }
      }
    }

    if (player.x + player.w > e.x && player.x < e.x + e.w && player.y < e.y + e.h && player.y + player.h > e.y) {
      running = false;
      spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '${primaryColor}', 20);
      const ov = document.getElementById('overlay');
      ov.innerHTML = '<h2>Game Over</h2><p>Score: ' + score + ' | Wave: ' + wave + '</p><button onclick="startGame()">Retry</button>';
      ov.style.display = 'block';
      return false;
    }
    return true;
  });

  particles = particles.filter(p => { p.x += p.vx; p.y += p.vy; p.life--; return p.life > 0; });

  for (const s of stars) { s.y += s.speed; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } }
}

function draw() {
  ctx.fillStyle = '${backgroundColor}';
  ctx.fillRect(0, 0, W, H);

  for (const s of stars) {
    ctx.fillStyle = 'rgba(255,255,255,' + (s.s / 3) + ')';
    ctx.fillRect(s.x, s.y, s.s, s.s);
  }

  ctx.fillStyle = '${primaryColor}';
  ctx.shadowColor = '${primaryColor}'; ctx.shadowBlur = 15;
  ctx.beginPath();
  ctx.moveTo(player.x + player.w / 2, player.y);
  ctx.lineTo(player.x, player.y + player.h);
  ctx.lineTo(player.x + player.w, player.y + player.h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '${primaryColor}88';
  ctx.beginPath();
  ctx.moveTo(player.x + player.w / 2, player.y + player.h);
  ctx.lineTo(player.x + player.w / 2 - 6, player.y + player.h + 10 + Math.random() * 5);
  ctx.lineTo(player.x + player.w / 2 + 6, player.y + player.h + 10 + Math.random() * 5);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#fbbf24';
  ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 6;
  for (const b of bullets) { ctx.fillRect(b.x, b.y, b.w, b.h); }
  ctx.shadowBlur = 0;

  for (const e of enemies) {
    ctx.fillStyle = '${secondaryColor}';
    ctx.shadowColor = '${secondaryColor}'; ctx.shadowBlur = 8;
    ctx.fillRect(e.x, e.y, e.w, e.h);
  }
  ctx.shadowBlur = 0;

  for (const p of particles) {
    const alpha = p.life / 50;
    ctx.fillStyle = p.color + Math.round(alpha * 255).toString(16).padStart(2, '0');
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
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
