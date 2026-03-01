/**
 * AI Game Generator — analyzes text descriptions and procedurally
 * generates playable JavaScript canvas games using template composition,
 * keyword extraction, and parameter inference.
 */

interface GameTemplate {
  name: string;
  keywords: string[];
  generate: (params: GameParams) => string;
}

interface GameParams {
  title: string;
  colors: { primary: string; secondary: string; accent: string; bg: string };
  speed: number;
  difficulty: number;
  entityCount: number;
  hasParticles: boolean;
  hasPowerUps: boolean;
  theme: string;
}

function extractKeywords(description: string): string[] {
  return description.toLowerCase().split(/[\s,.:;!?]+/).filter(w => w.length > 2);
}

function inferParams(description: string): GameParams {
  const lower = description.toLowerCase();
  const fast = /fast|quick|speed|rapid/.test(lower);
  const hard = /hard|difficult|challenge|extreme/.test(lower);
  const colorMap: Record<string, { primary: string; secondary: string; accent: string; bg: string }> = {
    space: { primary: '#00ffcc', secondary: '#ff00ff', accent: '#ffff00', bg: '#0a0a2e' },
    ocean: { primary: '#00bfff', secondary: '#00ff88', accent: '#ffffff', bg: '#001830' },
    fire: { primary: '#ff4400', secondary: '#ffaa00', accent: '#ffffff', bg: '#1a0500' },
    forest: { primary: '#22cc44', secondary: '#88ff44', accent: '#ffdd00', bg: '#0a1a00' },
    neon: { primary: '#ff00ff', secondary: '#00ffff', accent: '#ffff00', bg: '#0a0020' },
    default: { primary: '#4fc3f7', secondary: '#ff6b6b', accent: '#ffd93d', bg: '#0f0f23' },
  };

  let theme = 'default';
  for (const key of Object.keys(colorMap)) {
    if (lower.includes(key)) { theme = key; break; }
  }

  return {
    title: description.slice(0, 60),
    colors: colorMap[theme],
    speed: fast ? 1.5 : 1,
    difficulty: hard ? 2 : 1,
    entityCount: hard ? 8 : 5,
    hasParticles: true,
    hasPowerUps: !/simple|basic|minimal/.test(lower),
    theme,
  };
}

const templates: GameTemplate[] = [
  {
    name: 'snake',
    keywords: ['snake', 'worm', 'grow', 'eat', 'food', 'tail'],
    generate: (p) => generateSnakeGame(p),
  },
  {
    name: 'shooter',
    keywords: ['shoot', 'space', 'invader', 'alien', 'bullet', 'laser', 'ship', 'spacecraft', 'attack', 'destroy', 'gun', 'fire'],
    generate: (p) => generateShooterGame(p),
  },
  {
    name: 'pong',
    keywords: ['pong', 'paddle', 'ball', 'bounce', 'tennis', 'ping'],
    generate: (p) => generatePongGame(p),
  },
  {
    name: 'platformer',
    keywords: ['jump', 'platform', 'run', 'collect', 'coin', 'mario', 'side'],
    generate: (p) => generatePlatformerGame(p),
  },
  {
    name: 'dodge',
    keywords: ['dodge', 'avoid', 'obstacle', 'survive', 'evade', 'escape'],
    generate: (p) => generateDodgeGame(p),
  },
];

function matchTemplate(keywords: string[]): GameTemplate {
  let best = templates[0];
  let bestScore = 0;
  for (const t of templates) {
    const score = keywords.reduce((s, kw) => s + (t.keywords.some(tk => kw.includes(tk) || tk.includes(kw)) ? 1 : 0), 0);
    if (score > bestScore) { bestScore = score; best = t; }
  }
  if (bestScore === 0) {
    return templates[Math.floor(Math.random() * templates.length)];
  }
  return best;
}

export function generateGame(description: string): { title: string; code: string; type: string } {
  const keywords = extractKeywords(description);
  const params = inferParams(description);
  const template = matchTemplate(keywords);
  const code = template.generate(params);
  return {
    title: params.title,
    code,
    type: template.name,
  };
}

function particleSystem(colors: GameParams['colors']): string {
  return `
  const particles = [];
  function spawnParticles(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6,
        life: 1,
        decay: 0.02 + Math.random() * 0.03,
        size: 2 + Math.random() * 4,
        color: color || '${colors.accent}',
      });
    }
  }
  function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy;
      p.life -= p.decay;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }
  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }`;
}

function generateSnakeGame(p: GameParams): string {
  return `(function(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const GRID = 20;
  const COLS = Math.floor(W / GRID), ROWS = Math.floor(H / GRID);
  let snake = [{ x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) }];
  let dir = { x: 1, y: 0 };
  let nextDir = { x: 1, y: 0 };
  let food = spawnFood();
  let score = 0;
  let gameOver = false;
  let speed = 100 / ${p.speed};
  let lastMove = 0;
  let aiMode = false;
  ${particleSystem(p.colors)}

  function spawnFood() {
    let pos;
    do {
      pos = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
    } while (snake.some(s => s.x === pos.x && s.y === pos.y));
    return pos;
  }

  function aiDecide() {
    const head = snake[0];
    const dx = food.x - head.x;
    const dy = food.y - head.y;
    const possible = [
      { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }
    ].filter(d => !(d.x === -dir.x && d.y === -dir.y));

    const safe = possible.filter(d => {
      const nx = head.x + d.x, ny = head.y + d.y;
      return nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && !snake.some(s => s.x === nx && s.y === ny);
    });

    if (safe.length === 0) return;
    safe.sort((a, b) => {
      const da = Math.abs(head.x + a.x - food.x) + Math.abs(head.y + a.y - food.y);
      const db = Math.abs(head.x + b.x - food.x) + Math.abs(head.y + b.y - food.y);
      return da - db;
    });
    nextDir = safe[0];
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'a') { aiMode = !aiMode; return; }
    if (gameOver && e.key === ' ') { snake = [{ x: Math.floor(COLS/2), y: Math.floor(ROWS/2) }]; dir = {x:1,y:0}; nextDir = {x:1,y:0}; food = spawnFood(); score = 0; gameOver = false; return; }
    const map = { ArrowUp: {x:0,y:-1}, ArrowDown: {x:0,y:1}, ArrowLeft: {x:-1,y:0}, ArrowRight: {x:1,y:0} };
    const d = map[e.key];
    if (d && !(d.x === -dir.x && d.y === -dir.y)) nextDir = d;
  });

  function update(time) {
    if (gameOver) return;
    if (time - lastMove < speed) return;
    lastMove = time;

    if (aiMode) aiDecide();
    dir = nextDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

    if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS || snake.some(s => s.x === head.x && s.y === head.y)) {
      gameOver = true;
      spawnParticles(head.x * GRID + GRID/2, head.y * GRID + GRID/2, 30, '${p.colors.secondary}');
      return;
    }

    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      score += 10;
      spawnParticles(food.x * GRID + GRID/2, food.y * GRID + GRID/2, 15, '${p.colors.accent}');
      food = spawnFood();
      if (speed > 40) speed -= 2;
    } else {
      snake.pop();
    }
  }

  function draw() {
    ctx.fillStyle = '${p.colors.bg}';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) ctx.strokeRect(x*GRID, y*GRID, GRID, GRID);

    for (let i = 0; i < snake.length; i++) {
      const t = i / snake.length;
      ctx.fillStyle = i === 0 ? '${p.colors.primary}' : 'rgba(79,195,247,' + (1 - t * 0.6) + ')';
      ctx.shadowColor = '${p.colors.primary}';
      ctx.shadowBlur = i === 0 ? 15 : 5;
      ctx.beginPath();
      ctx.roundRect(snake[i].x*GRID+1, snake[i].y*GRID+1, GRID-2, GRID-2, 4);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    ctx.fillStyle = '${p.colors.secondary}';
    ctx.shadowColor = '${p.colors.secondary}';
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(food.x*GRID+GRID/2, food.y*GRID+GRID/2, GRID/2-2, 0, Math.PI*2);
    ctx.fill();
    ctx.shadowBlur = 0;

    drawParticles();
    updateParticles();

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText('Score: ' + score, 15, 30);
    if (aiMode) {
      ctx.fillStyle = '${p.colors.accent}';
      ctx.fillText('AI MODE', W - 100, 30);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Press A to toggle AI | Arrow keys to move', 15, H - 15);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '${p.colors.secondary}';
      ctx.font = 'bold 48px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', W/2, H/2 - 20);
      ctx.fillStyle = '#fff';
      ctx.font = '24px Inter, sans-serif';
      ctx.fillText('Score: ' + score, W/2, H/2 + 20);
      ctx.font = '16px Inter, sans-serif';
      ctx.fillText('Press SPACE to restart', W/2, H/2 + 55);
      ctx.textAlign = 'left';
    }
  }

  function loop(time) {
    update(time);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})(document.getElementById('gameCanvas'));`;
}

function generateShooterGame(p: GameParams): string {
  return `(function(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  let player = { x: W/2, y: H - 60, w: 40, h: 30, speed: 5 * ${p.speed} };
  let bullets = [];
  let enemies = [];
  let stars = Array.from({length: 100}, () => ({x: Math.random()*W, y: Math.random()*H, s: Math.random()*2+0.5, speed: Math.random()*1+0.3}));
  let score = 0;
  let gameOver = false;
  let spawnTimer = 0;
  let level = 1;
  let keys = {};
  ${particleSystem(p.colors)}

  document.addEventListener('keydown', e => { keys[e.key] = true; if (gameOver && e.key === ' ') restart(); });
  document.addEventListener('keyup', e => keys[e.key] = false);

  function restart() {
    player.x = W/2; bullets = []; enemies = []; score = 0; gameOver = false; level = 1;
  }

  function spawnEnemy() {
    const types = [
      { w: 30, h: 30, speed: 1.5 + level*0.3, hp: 1, color: '${p.colors.secondary}', points: 10 },
      { w: 40, h: 40, speed: 1 + level*0.2, hp: 2, color: '#ff8800', points: 25 },
      { w: 25, h: 25, speed: 3 + level*0.3, hp: 1, color: '${p.colors.accent}', points: 15 },
    ];
    const type = types[Math.floor(Math.random() * Math.min(types.length, level))];
    enemies.push({ x: Math.random()*(W-type.w), y: -type.h, ...type, maxHp: type.hp });
  }

  function update(dt) {
    if (gameOver) return;
    if (keys['ArrowLeft'] || keys['a']) player.x -= player.speed;
    if (keys['ArrowRight'] || keys['d']) player.x += player.speed;
    if (keys[' '] || keys['ArrowUp']) {
      if (!keys._lastShot || Date.now() - keys._lastShot > 150) {
        bullets.push({ x: player.x, y: player.y - 15, speed: 8 });
        keys._lastShot = Date.now();
      }
    }
    player.x = Math.max(20, Math.min(W-20, player.x));

    bullets.forEach(b => b.y -= b.speed);
    bullets = bullets.filter(b => b.y > -10);

    spawnTimer += dt;
    if (spawnTimer > Math.max(300, 1200 - level * 100)) { spawnEnemy(); spawnTimer = 0; }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.y += e.speed;
      if (e.y > H) { enemies.splice(i, 1); continue; }

      let destroyed = false;
      for (let j = bullets.length - 1; j >= 0; j--) {
        const b = bullets[j];
        if (b.x > e.x - e.w/2 && b.x < e.x + e.w/2 && b.y > e.y - e.h/2 && b.y < e.y + e.h/2) {
          e.hp--;
          bullets.splice(j, 1);
          spawnParticles(b.x, b.y, 8, e.color);
          if (e.hp <= 0) {
            score += e.points;
            spawnParticles(e.x, e.y, 20, e.color);
            enemies.splice(i, 1);
            if (score > level * 100) level++;
            destroyed = true;
          }
          break;
        }
      }

      if (!destroyed && Math.abs(e.x - player.x) < (e.w + player.w)/2 && Math.abs(e.y - player.y) < (e.h + player.h)/2) {
        gameOver = true;
        spawnParticles(player.x, player.y, 40, '${p.colors.primary}');
      }
    }

    stars.forEach(s => { s.y += s.speed; if (s.y > H) { s.y = 0; s.x = Math.random()*W; } });
    updateParticles();
  }

  function draw() {
    ctx.fillStyle = '${p.colors.bg}';
    ctx.fillRect(0, 0, W, H);

    stars.forEach(s => { ctx.fillStyle = 'rgba(255,255,255,'+(s.s/3)+')'; ctx.fillRect(s.x, s.y, s.s, s.s); });

    if (!gameOver) {
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.fillStyle = '${p.colors.primary}';
      ctx.shadowColor = '${p.colors.primary}';
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.moveTo(0, -20); ctx.lineTo(-18, 15); ctx.lineTo(0, 8); ctx.lineTo(18, 15);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    bullets.forEach(b => {
      ctx.fillStyle = '${p.colors.accent}';
      ctx.shadowColor = '${p.colors.accent}';
      ctx.shadowBlur = 10;
      ctx.fillRect(b.x-2, b.y-6, 4, 12);
    });
    ctx.shadowBlur = 0;

    enemies.forEach(e => {
      ctx.fillStyle = e.color;
      ctx.shadowColor = e.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.w/2, 0, Math.PI*2);
      ctx.fill();
      if (e.maxHp > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(e.x - e.w/2, e.y + e.h/2 + 4, e.w, 3);
        ctx.fillStyle = '#0f0';
        ctx.fillRect(e.x - e.w/2, e.y + e.h/2 + 4, e.w * (e.hp/e.maxHp), 3);
      }
    });
    ctx.shadowBlur = 0;

    drawParticles();

    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText('Score: ' + score, 15, 30);
    ctx.fillText('Level: ' + level, 15, 55);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Arrow keys / WASD to move | SPACE to shoot', 15, H-15);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0,0,W,H);
      ctx.fillStyle = '${p.colors.secondary}'; ctx.font = 'bold 48px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', W/2, H/2-20);
      ctx.fillStyle = '#fff'; ctx.font = '24px Inter, sans-serif';
      ctx.fillText('Score: ' + score + ' | Level: ' + level, W/2, H/2+20);
      ctx.font = '16px Inter, sans-serif'; ctx.fillText('Press SPACE to restart', W/2, H/2+55);
      ctx.textAlign = 'left';
    }
  }

  let last = 0;
  function loop(time) {
    const dt = time - last; last = time;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})(document.getElementById('gameCanvas'));`;
}

function generatePongGame(p: GameParams): string {
  return `(function(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const PADDLE_W = 12, PADDLE_H = 90;
  let playerY = H/2, aiY = H/2;
  let ball = { x: W/2, y: H/2, vx: 4*${p.speed}, vy: 3*${p.speed}, r: 8 };
  let playerScore = 0, aiScore = 0;
  let gameOver = false;
  let keys = {};
  let aiSpeed = 3.5 * ${p.difficulty};
  let aiPredictY = H/2;
  let rallyCount = 0;
  ${particleSystem(p.colors)}

  document.addEventListener('keydown', e => { keys[e.key] = true; if (gameOver && e.key === ' ') restart(); });
  document.addEventListener('keyup', e => keys[e.key] = false);

  function restart() {
    playerScore = 0; aiScore = 0; gameOver = false; resetBall();
  }

  function resetBall() {
    ball.x = W/2; ball.y = H/2;
    ball.vx = (Math.random()>0.5?1:-1)*4*${p.speed};
    ball.vy = (Math.random()-0.5)*6*${p.speed};
    rallyCount = 0;
  }

  function aiThink() {
    if (ball.vx > 0) {
      const timeToReach = (W - 30 - ball.x) / ball.vx;
      aiPredictY = ball.y + ball.vy * timeToReach;
      while (aiPredictY < 0 || aiPredictY > H) {
        if (aiPredictY < 0) aiPredictY = -aiPredictY;
        if (aiPredictY > H) aiPredictY = 2*H - aiPredictY;
      }
      aiPredictY += (Math.random()-0.5) * (40 / ${p.difficulty});
    }
    const diff = aiPredictY - aiY;
    if (Math.abs(diff) > 5) aiY += Math.sign(diff) * Math.min(aiSpeed, Math.abs(diff));
  }

  function update() {
    if (gameOver) return;
    if (keys['ArrowUp'] || keys['w']) playerY -= 6;
    if (keys['ArrowDown'] || keys['s']) playerY += 6;
    playerY = Math.max(PADDLE_H/2, Math.min(H-PADDLE_H/2, playerY));
    aiY = Math.max(PADDLE_H/2, Math.min(H-PADDLE_H/2, aiY));

    aiThink();

    ball.x += ball.vx; ball.y += ball.vy;
    if (ball.y - ball.r < 0 || ball.y + ball.r > H) {
      ball.vy *= -1;
      spawnParticles(ball.x, ball.y < H/2 ? 0 : H, 5, '${p.colors.accent}');
    }

    if (ball.x - ball.r < 30 && Math.abs(ball.y - playerY) < PADDLE_H/2 + ball.r) {
      ball.vx = Math.abs(ball.vx) * 1.05;
      ball.vy += (ball.y - playerY) * 0.15;
      ball.x = 30 + ball.r;
      rallyCount++;
      spawnParticles(ball.x, ball.y, 10, '${p.colors.primary}');
    }
    if (ball.x + ball.r > W - 30 && Math.abs(ball.y - aiY) < PADDLE_H/2 + ball.r) {
      ball.vx = -Math.abs(ball.vx) * 1.05;
      ball.vy += (ball.y - aiY) * 0.15;
      ball.x = W - 30 - ball.r;
      rallyCount++;
      spawnParticles(ball.x, ball.y, 10, '${p.colors.secondary}');
    }

    if (ball.x < 0) { aiScore++; spawnParticles(0, ball.y, 20, '${p.colors.secondary}'); resetBall(); }
    if (ball.x > W) { playerScore++; spawnParticles(W, ball.y, 20, '${p.colors.primary}'); resetBall(); }
    if (playerScore >= 11 || aiScore >= 11) gameOver = true;
    updateParticles();
  }

  function draw() {
    ctx.fillStyle = '${p.colors.bg}'; ctx.fillRect(0,0,W,H);
    ctx.setLineDash([8,8]); ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W/2,0); ctx.lineTo(W/2,H); ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '${p.colors.primary}'; ctx.shadowColor = '${p.colors.primary}'; ctx.shadowBlur = 15;
    ctx.beginPath(); ctx.roundRect(20, playerY-PADDLE_H/2, PADDLE_W, PADDLE_H, 6); ctx.fill();

    ctx.fillStyle = '${p.colors.secondary}'; ctx.shadowColor = '${p.colors.secondary}';
    ctx.beginPath(); ctx.roundRect(W-20-PADDLE_W, aiY-PADDLE_H/2, PADDLE_W, PADDLE_H, 6); ctx.fill();

    ctx.fillStyle = '#fff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI*2); ctx.fill();
    ctx.shadowBlur = 0;

    drawParticles();

    ctx.fillStyle = '#fff'; ctx.font = 'bold 48px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(playerScore + '', W/4, 60);
    ctx.fillText(aiScore + '', 3*W/4, 60);
    ctx.font = '14px Inter, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('Rally: ' + rallyCount, W/2, 30);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Arrow Up/Down or W/S to move', 15, H-15);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0,0,W,H);
      ctx.textAlign = 'center';
      ctx.fillStyle = playerScore>aiScore?'${p.colors.primary}':'${p.colors.secondary}';
      ctx.font = 'bold 48px Inter, sans-serif';
      ctx.fillText(playerScore>aiScore?'YOU WIN!':'AI WINS!', W/2, H/2-20);
      ctx.fillStyle = '#fff'; ctx.font = '24px Inter, sans-serif';
      ctx.fillText(playerScore + ' - ' + aiScore, W/2, H/2+20);
      ctx.font = '16px Inter, sans-serif'; ctx.fillText('Press SPACE to restart', W/2, H/2+55);
      ctx.textAlign = 'left';
    }
  }

  function loop() { update(); draw(); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
})(document.getElementById('gameCanvas'));`;
}

function generatePlatformerGame(p: GameParams): string {
  return `(function(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const GRAVITY = 0.5, JUMP = -12, SPEED = 4 * ${p.speed};
  let player = { x: 60, y: H-100, w: 28, h: 36, vy: 0, grounded: false };
  let camera = { x: 0 };
  let score = 0, gameOver = false, keys = {};
  ${particleSystem(p.colors)}

  const platforms = [];
  const coins = [];
  function generateLevel() {
    platforms.length = 0; coins.length = 0;
    platforms.push({ x: 0, y: H-40, w: 300, h: 40 });
    let lastX = 200, lastY = H-40;
    for (let i = 0; i < 60; i++) {
      const gap = 80 + Math.random()*100;
      const w = 80 + Math.random()*120;
      const dy = (Math.random()-0.4)*80;
      lastX += gap;
      lastY = Math.max(100, Math.min(H-80, lastY + dy));
      platforms.push({ x: lastX, y: lastY, w, h: 18 });
      if (Math.random() > 0.3) {
        coins.push({ x: lastX + w/2, y: lastY - 40, collected: false, bobOffset: Math.random()*Math.PI*2 });
      }
    }
  }
  generateLevel();

  document.addEventListener('keydown', e => { keys[e.key] = true; if (gameOver && e.key === ' ') restart(); });
  document.addEventListener('keyup', e => keys[e.key] = false);

  function restart() {
    player = { x: 60, y: H-100, w: 28, h: 36, vy: 0, grounded: false };
    camera.x = 0; score = 0; gameOver = false; generateLevel();
  }

  function update() {
    if (gameOver) return;
    if (keys['ArrowLeft'] || keys['a']) player.x -= SPEED;
    if (keys['ArrowRight'] || keys['d']) player.x += SPEED;
    if ((keys['ArrowUp'] || keys['w'] || keys[' ']) && player.grounded) {
      player.vy = JUMP;
      player.grounded = false;
      spawnParticles(player.x + player.w/2, player.y + player.h, 8, '${p.colors.primary}');
    }

    player.vy += GRAVITY;
    player.y += player.vy;
    player.grounded = false;

    for (const plat of platforms) {
      if (player.x + player.w > plat.x && player.x < plat.x + plat.w &&
          player.y + player.h > plat.y && player.y + player.h < plat.y + plat.h + 12 && player.vy >= 0) {
        player.y = plat.y - player.h;
        player.vy = 0;
        player.grounded = true;
      }
    }

    for (const coin of coins) {
      if (!coin.collected && Math.abs(player.x + player.w/2 - coin.x) < 20 && Math.abs(player.y + player.h/2 - coin.y) < 20) {
        coin.collected = true;
        score += 10;
        spawnParticles(coin.x, coin.y, 12, '${p.colors.accent}');
      }
    }

    if (player.y > H + 100) {
      gameOver = true;
      spawnParticles(player.x, H, 30, '${p.colors.secondary}');
    }

    camera.x += (player.x - W/3 - camera.x) * 0.1;
    updateParticles();
  }

  function draw() {
    ctx.fillStyle = '${p.colors.bg}'; ctx.fillRect(0,0,W,H);
    ctx.save();
    ctx.translate(-camera.x, 0);

    for (const plat of platforms) {
      if (plat.x + plat.w < camera.x - 50 || plat.x > camera.x + W + 50) continue;
      const grad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.h);
      grad.addColorStop(0, '${p.colors.primary}');
      grad.addColorStop(1, 'rgba(79,195,247,0.3)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 4); ctx.fill();
    }

    const time = Date.now() / 1000;
    for (const coin of coins) {
      if (coin.collected) continue;
      if (coin.x < camera.x - 50 || coin.x > camera.x + W + 50) continue;
      const bobY = coin.y + Math.sin(time * 3 + coin.bobOffset) * 5;
      ctx.fillStyle = '${p.colors.accent}';
      ctx.shadowColor = '${p.colors.accent}'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(coin.x, bobY, 8, 0, Math.PI*2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    if (!gameOver) {
      ctx.fillStyle = '${p.colors.primary}';
      ctx.shadowColor = '${p.colors.primary}'; ctx.shadowBlur = 15;
      ctx.beginPath(); ctx.roundRect(player.x, player.y, player.w, player.h, 6); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(player.x+7, player.y+8, 5, 5);
      ctx.fillRect(player.x+16, player.y+8, 5, 5);
      ctx.shadowBlur = 0;
    }

    drawParticles();
    ctx.restore();

    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText('Coins: ' + score/10, 15, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Arrow keys / WASD to move | Up/W/Space to jump', 15, H-15);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0,0,W,H);
      ctx.fillStyle = '${p.colors.secondary}'; ctx.font = 'bold 48px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('FELL!', W/2, H/2-20);
      ctx.fillStyle = '#fff'; ctx.font = '24px Inter, sans-serif';
      ctx.fillText('Coins: ' + score/10, W/2, H/2+20);
      ctx.font = '16px Inter, sans-serif'; ctx.fillText('Press SPACE to restart', W/2, H/2+55);
      ctx.textAlign = 'left';
    }
  }

  function loop() { update(); draw(); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
})(document.getElementById('gameCanvas'));`;
}

function generateDodgeGame(p: GameParams): string {
  return `(function(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  let player = { x: W/2, y: H-60, r: 15, speed: 5 * ${p.speed} };
  let obstacles = [];
  let score = 0, gameOver = false, keys = {}, spawnTimer = 0, difficulty = 1;
  ${particleSystem(p.colors)}

  document.addEventListener('keydown', e => { keys[e.key] = true; if (gameOver && e.key === ' ') restart(); });
  document.addEventListener('keyup', e => keys[e.key] = false);

  function restart() {
    player.x = W/2; player.y = H-60; obstacles = []; score = 0; gameOver = false; difficulty = 1;
  }

  function update(dt) {
    if (gameOver) return;
    if (keys['ArrowLeft'] || keys['a']) player.x -= player.speed;
    if (keys['ArrowRight'] || keys['d']) player.x += player.speed;
    if (keys['ArrowUp'] || keys['w']) player.y -= player.speed;
    if (keys['ArrowDown'] || keys['s']) player.y += player.speed;
    player.x = Math.max(player.r, Math.min(W-player.r, player.x));
    player.y = Math.max(player.r, Math.min(H-player.r, player.y));

    spawnTimer += dt;
    if (spawnTimer > Math.max(200, 800 - difficulty*50)) {
      const size = 10 + Math.random()*25;
      obstacles.push({
        x: Math.random()*(W-size*2)+size,
        y: -size,
        r: size,
        speed: 2 + Math.random()*2 + difficulty*0.3,
        color: ['${p.colors.secondary}','${p.colors.accent}','#ff6600','#cc00ff'][Math.floor(Math.random()*4)],
        angle: 0,
        spin: (Math.random()-0.5)*0.1,
      });
      spawnTimer = 0;
    }

    for (let i = obstacles.length-1; i >= 0; i--) {
      const o = obstacles[i];
      o.y += o.speed;
      o.angle += o.spin;
      if (o.y > H + o.r) { obstacles.splice(i, 1); score++; continue; }
      const dx = o.x - player.x, dy = o.y - player.y;
      if (Math.sqrt(dx*dx+dy*dy) < o.r + player.r - 4) {
        gameOver = true;
        spawnParticles(player.x, player.y, 40, '${p.colors.primary}');
      }
    }

    difficulty = 1 + Math.floor(score / 15);
    updateParticles();
  }

  function draw() {
    ctx.fillStyle = '${p.colors.bg}'; ctx.fillRect(0,0,W,H);

    if (!gameOver) {
      ctx.fillStyle = '${p.colors.primary}'; ctx.shadowColor = '${p.colors.primary}'; ctx.shadowBlur = 20;
      ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(player.x, player.y, player.r*0.5, 0, Math.PI*2); ctx.fill();
    }

    for (const o of obstacles) {
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(o.angle);
      ctx.fillStyle = o.color; ctx.shadowColor = o.color; ctx.shadowBlur = 10;
      ctx.beginPath();
      const sides = Math.floor(o.r / 8) + 3;
      for (let s = 0; s < sides; s++) {
        const a = (s/sides)*Math.PI*2 - Math.PI/2;
        if (s===0) ctx.moveTo(Math.cos(a)*o.r, Math.sin(a)*o.r);
        else ctx.lineTo(Math.cos(a)*o.r, Math.sin(a)*o.r);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.shadowBlur = 0;

    drawParticles();

    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText('Score: ' + score + '  Level: ' + difficulty, 15, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Arrow keys / WASD to dodge', 15, H-15);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0,0,W,H);
      ctx.fillStyle = '${p.colors.secondary}'; ctx.font = 'bold 48px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', W/2, H/2-20);
      ctx.fillStyle = '#fff'; ctx.font = '24px Inter, sans-serif';
      ctx.fillText('Score: ' + score, W/2, H/2+20);
      ctx.font = '16px Inter, sans-serif'; ctx.fillText('Press SPACE to restart', W/2, H/2+55);
      ctx.textAlign = 'left';
    }
  }

  let last = 0;
  function loop(time) {
    const dt = time - last; last = time;
    update(dt); draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})(document.getElementById('gameCanvas'));`;
}
