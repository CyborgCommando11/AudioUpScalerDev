import { ExtractedParams } from '../ai/nlp.js';

export function generatePongGame(params: ExtractedParams): string {
  const { primaryColor, secondaryColor, backgroundColor, difficulty, speed, title } = params;
  const aiSpeed = 2 + difficulty * 6;
  const ballSpeed = 3 + speed * 5;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - Pong</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: ${backgroundColor}; display: flex; flex-direction: column;
    align-items: center; justify-content: center; min-height: 100vh;
    font-family: 'Segoe UI', system-ui, sans-serif; color: #fff; overflow: hidden;
  }
  h1 { font-size: 1.5rem; margin-bottom: 12px; color: ${primaryColor}; }
  canvas { border: 2px solid ${primaryColor}44; border-radius: 8px; box-shadow: 0 0 30px ${primaryColor}22; }
  .info { margin-top: 12px; color: #94a3b8; font-size: 0.9rem; }
  #overlay {
    position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
    background: ${backgroundColor}ee; padding: 32px 48px; border-radius: 16px;
    text-align: center; border: 2px solid ${primaryColor}66;
  }
  #overlay h2 { font-size: 2rem; color: ${primaryColor}; margin-bottom: 8px; }
  #overlay p { color: #94a3b8; margin-bottom: 16px; }
  #overlay button {
    background: ${primaryColor}; color: #fff; border: none; padding: 10px 28px;
    border-radius: 8px; font-size: 1rem; cursor: pointer; transition: 0.2s;
  }
  #overlay button:hover { transform: scale(1.05); }
</style>
</head>
<body>
<h1>${title}</h1>
<canvas id="c"></canvas>
<p class="info">Move mouse or touch to control your paddle</p>
<div id="overlay"><h2>Pong</h2><p>First to 7 wins!</p><button onclick="startGame()">Play</button></div>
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
window.addEventListener('resize', resize);

const PADDLE_W = 12, PADDLE_H = 80, BALL_R = 8;
const AI_SPEED = ${aiSpeed.toFixed(1)};
const BALL_SPEED = ${ballSpeed.toFixed(1)};

let player, ai, ball, pScore, aScore, running = false, animId;

function reset() {
  player = { x: 20, y: H / 2 - PADDLE_H / 2 };
  ai = { x: W - 20 - PADDLE_W, y: H / 2 - PADDLE_H / 2 };
  ball = { x: W / 2, y: H / 2, vx: BALL_SPEED * (Math.random() > 0.5 ? 1 : -1), vy: BALL_SPEED * (Math.random() - 0.5) * 1.5 };
}

function startGame() {
  document.getElementById('overlay').style.display = 'none';
  pScore = 0; aScore = 0; running = true;
  reset();
  if (animId) cancelAnimationFrame(animId);
  loop();
}

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  player.y = Math.max(0, Math.min(H - PADDLE_H, e.clientY - rect.top - PADDLE_H / 2));
});
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  player.y = Math.max(0, Math.min(H - PADDLE_H, e.touches[0].clientY - rect.top - PADDLE_H / 2));
}, { passive: false });

function update() {
  ball.x += ball.vx;
  ball.y += ball.vy;

  if (ball.y - BALL_R <= 0 || ball.y + BALL_R >= H) ball.vy *= -1;

  const aiCenter = ai.y + PADDLE_H / 2;
  const diff = ball.y - aiCenter;
  ai.y += Math.sign(diff) * Math.min(Math.abs(diff), AI_SPEED);
  ai.y = Math.max(0, Math.min(H - PADDLE_H, ai.y));

  if (ball.x - BALL_R <= player.x + PADDLE_W && ball.y >= player.y && ball.y <= player.y + PADDLE_H && ball.vx < 0) {
    ball.vx = Math.abs(ball.vx) * 1.05;
    ball.vy += (ball.y - (player.y + PADDLE_H / 2)) * 0.15;
  }
  if (ball.x + BALL_R >= ai.x && ball.y >= ai.y && ball.y <= ai.y + PADDLE_H && ball.vx > 0) {
    ball.vx = -Math.abs(ball.vx) * 1.05;
    ball.vy += (ball.y - (ai.y + PADDLE_H / 2)) * 0.15;
  }

  if (ball.x < 0) { aScore++; reset(); }
  if (ball.x > W) { pScore++; reset(); }

  if (pScore >= 7 || aScore >= 7) {
    running = false;
    const ov = document.getElementById('overlay');
    ov.innerHTML = '<h2>' + (pScore >= 7 ? 'You Win!' : 'You Lose!') + '</h2><p>' + pScore + ' - ' + aScore + '</p><button onclick="startGame()">Rematch</button>';
    ov.style.display = 'block';
  }
}

function draw() {
  ctx.fillStyle = '${backgroundColor}';
  ctx.fillRect(0, 0, W, H);

  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = '${primaryColor}33';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '${primaryColor}';
  ctx.shadowColor = '${primaryColor}'; ctx.shadowBlur = 12;
  ctx.fillRect(player.x, player.y, PADDLE_W, PADDLE_H);

  ctx.fillStyle = '${secondaryColor}';
  ctx.shadowColor = '${secondaryColor}';
  ctx.fillRect(ai.x, ai.y, PADDLE_W, PADDLE_H);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#fff'; ctx.shadowBlur = 15;
  ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '${primaryColor}88';
  ctx.font = 'bold 48px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(pScore, W / 4, 60);
  ctx.fillStyle = '${secondaryColor}88';
  ctx.fillText(aScore, W * 3 / 4, 60);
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
