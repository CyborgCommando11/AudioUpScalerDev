/**
 * Advanced AI Game Generator — builds fully playable HTML5 Canvas games
 * from a GameBlueprint by composing modular mechanic systems.
 *
 * Each mechanic (shooting, collecting, platforming, etc.) is a code module
 * that gets combined based on the blueprint. The ML engine's neural network
 * tunes the parameters, and Perlin noise drives procedural content.
 */

import type { GameBlueprint } from './ml-engine';

export function generateGameCode(bp: GameBlueprint): string {
  const P = bp.colorPrimary;
  const S = bp.colorSecondary;
  const A = bp.colorAccent;
  const BG = bp.colorBg;

  return `(function(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  // ─── State ──────────────────────────────────────────────
  let score = 0, lives = ${bp.startingLives}, level = 1, gameOver = false, paused = false;
  let frameCount = 0, difficulty = 1;
  const keys = {};
  const scoreMult = ${bp.scoreMultiplier};

  // ─── Player ─────────────────────────────────────────────
  const player = {
    x: W / 2, y: ${bp.gravity > 0 ? 'H - 80' : 'H / 2'},
    w: ${bp.playerSize}, h: ${bp.playerSize},
    speed: ${bp.playerSpeed.toFixed(1)},
    vy: 0, grounded: false,
    shielded: false, shieldTimer: 0,
    speedBoost: false, speedTimer: 0,
    multishot: false, multiTimer: 0,
    magnetActive: false, magnetTimer: 0,
    invincible: false, invTimer: 0,
    trail: [],
  };

  // ─── Entity Arrays ─────────────────────────────────────
  let enemies = [];
  let bullets = [];
  let collectibles = [];
  let powerUps = [];
  let particles = [];
  let platforms = [];

  // ─── Perlin Noise (inline for portability) ─────────────
  const perm = new Uint8Array(512);
  (function seedNoise(s) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  })(${Math.floor(Math.random() * 2147483647)});

  function noise2d(x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = x*x*x*(x*(x*6-15)+10), v = y*y*y*(y*(y*6-15)+10);
    const a = perm[X]+Y, b = perm[X+1]+Y;
    const g = [[1,1],[-1,1],[1,-1],[-1,-1],[0,1],[0,-1],[1,0],[-1,0]];
    function dot(h,dx,dy){ const gr=g[perm[h]%8]; return gr[0]*dx+gr[1]*dy; }
    return 0.5+0.5*(
      (1-v)*((1-u)*dot(perm[a],x,y)+u*dot(perm[b],x-1,y))+
      v*((1-u)*dot(perm[a+1],x,y-1)+u*dot(perm[b+1],x-1,y-1))
    );
  }

${emitParticleSystem(P, S, A)}

${emitInputSystem()}

${bp.mechanics.includes('shooting') ? emitShootingSystem(bp) : ''}

${bp.mechanics.includes('collecting') ? emitCollectingSystem(bp) : ''}

${bp.mechanics.includes('platforming') ? emitPlatformingSystem(bp) : ''}

${emitEnemySystem(bp)}

${bp.hasPowerUps ? emitPowerUpSystem(bp) : ''}

${emitStarfield(BG)}

${emitHUD(bp)}

  // ─── Level Generation ──────────────────────────────────
  function generateLevel() {
    enemies = [];
    collectibles = [];
    powerUps = [];
${bp.mechanics.includes('platforming') ? `
    platforms = [];
    platforms.push({ x: 0, y: H - 40, w: 300, h: 20 });
    let px = 200, py = H - 40;
    for (let i = 0; i < 40 + level * 5; i++) {
      const gap = 70 + Math.random() * (100 - level * 3);
      const w = 70 + Math.random() * 120;
      const dy = (Math.random() - 0.4) * 70;
      px += gap;
      py = Math.max(80, Math.min(H - 60, py + dy));
      platforms.push({ x: px, y: py, w, h: 16 });
      if (Math.random() > 0.25) {
        collectibles.push({ x: px + w/2, y: py - 35, r: 7, bobOff: Math.random()*6.28, value: 10, alive: true });
      }
    }
` : `
    for (let i = 0; i < ${bp.enemyCount} + level * 2; i++) {
      spawnEnemy();
    }
    for (let i = 0; i < 5 + level; i++) {
      const nx = noise2d(i * 0.7, level * 0.3);
      collectibles.push({
        x: nx * W * 0.8 + W * 0.1,
        y: Math.random() * (H - 120) + 40,
        r: 7, bobOff: Math.random() * 6.28, value: 10, alive: true,
      });
    }
`}
  }

  // ─── Restart ───────────────────────────────────────────
  function restart() {
    score = 0; lives = ${bp.startingLives}; level = 1; gameOver = false; difficulty = 1;
    player.x = W/2; player.y = ${bp.gravity > 0 ? 'H-80' : 'H/2'};
    player.vy = 0; player.grounded = false;
    player.shielded = false; player.speedBoost = false;
    player.multishot = false; player.magnetActive = false;
    player.invincible = false; player.trail = [];
    bullets = []; particles = [];
    generateLevel();
  }

  // ─── Main Loop ─────────────────────────────────────────
  let lastTime = 0;
  function loop(time) {
    const dt = Math.min(time - lastTime, 33); lastTime = time;
    frameCount++;

    if (!gameOver && !paused) {
      updatePlayer(dt);
${bp.mechanics.includes('shooting') ? '      updateBullets();' : ''}
      updateEnemies(dt);
${bp.mechanics.includes('collecting') ? '      updateCollectibles();' : ''}
${bp.hasPowerUps ? '      updatePowerUps(dt);' : ''}
      updateParticles();

      // Difficulty ramp
      if (frameCount % 600 === 0) {
        difficulty += ${bp.difficultyRamp.toFixed(2)} * 0.1;
        if (difficulty > level + 0.8) {
          level++;
${bp.mechanics.includes('platforming') ? '' : `
          for (let i = 0; i < 2 + level; i++) spawnEnemy();
`}
        }
      }

      // Spawn enemies continuously for non-platform games
${!bp.mechanics.includes('platforming') ? `
      if (frameCount % Math.max(20, Math.round(90 - difficulty * 8)) === 0) {
        spawnEnemy();
      }
` : ''}

${bp.hasPowerUps ? `
      if (frameCount % 400 === 0 && Math.random() < 0.5 + difficulty * 0.05) {
        spawnPowerUp();
      }
` : ''}
    }

    draw();
    requestAnimationFrame(loop);
  }

  // ─── Player Update ─────────────────────────────────────
  function updatePlayer(dt) {
    const spd = player.speedBoost ? player.speed * 1.6 : player.speed;
    if (keys['ArrowLeft'] || keys['a']) player.x -= spd;
    if (keys['ArrowRight'] || keys['d']) player.x += spd;
${bp.gravity > 0 ? `
    if ((keys['ArrowUp'] || keys['w'] || keys[' ']) && player.grounded) {
      player.vy = -12;
      player.grounded = false;
      spawnParticles(player.x + player.w/2, player.y + player.h, 8, '${P}');
    }
    player.vy += ${bp.gravity.toFixed(2)};
    player.y += player.vy;
    player.grounded = false;

    for (const pl of platforms) {
      if (player.x + player.w > pl.x && player.x < pl.x + pl.w &&
          player.y + player.h > pl.y && player.y + player.h < pl.y + pl.h + 10 && player.vy >= 0) {
        player.y = pl.y - player.h;
        player.vy = 0;
        player.grounded = true;
      }
    }
    if (player.y > H + 60) { loseLife(); player.y = 0; player.vy = 0; }
` : `
    if (keys['ArrowUp'] || keys['w']) player.y -= spd;
    if (keys['ArrowDown'] || keys['s']) player.y += spd;
    player.y = Math.max(player.h/2, Math.min(H - player.h/2, player.y));
`}
    player.x = Math.max(player.w/2, Math.min(W - player.w/2, player.x));

    // Trail
    player.trail.unshift({ x: player.x, y: player.y, life: 1 });
    if (player.trail.length > 12) player.trail.pop();
    for (const t of player.trail) t.life -= 0.08;

    // Timers
    if (player.shielded) { player.shieldTimer -= 16; if (player.shieldTimer <= 0) player.shielded = false; }
    if (player.speedBoost) { player.speedTimer -= 16; if (player.speedTimer <= 0) player.speedBoost = false; }
    if (player.multishot) { player.multiTimer -= 16; if (player.multiTimer <= 0) player.multishot = false; }
    if (player.magnetActive) { player.magnetTimer -= 16; if (player.magnetTimer <= 0) player.magnetActive = false; }
    if (player.invincible) { player.invTimer -= 16; if (player.invTimer <= 0) player.invincible = false; }
  }

  function loseLife() {
    if (player.shielded || player.invincible) {
      player.shielded = false;
      player.invincible = true; player.invTimer = 1500;
      spawnParticles(player.x, player.y, 15, '${A}');
      return;
    }
    lives--;
    spawnParticles(player.x, player.y, 30, '${S}');
    player.invincible = true; player.invTimer = 2000;
    if (lives <= 0) gameOver = true;
  }

  // ─── Drawing ───────────────────────────────────────────
  function draw() {
    ctx.fillStyle = '${BG}';
    ctx.fillRect(0, 0, W, H);
    drawStars();

${bp.mechanics.includes('platforming') ? `
    ctx.save();
    ctx.translate(-cameraX, 0);
    drawPlatforms();
    drawCollectibles();
    drawEnemiesOnCanvas();
${bp.hasPowerUps ? '    drawPowerUpsOnCanvas();' : ''}
    drawPlayer();
${bp.mechanics.includes('shooting') ? '    drawBullets();' : ''}
    drawParticlesOnCanvas();
    ctx.restore();
` : `
    drawCollectibles();
    drawEnemiesOnCanvas();
${bp.hasPowerUps ? '    drawPowerUpsOnCanvas();' : ''}
    drawPlayer();
${bp.mechanics.includes('shooting') ? '    drawBullets();' : ''}
    drawParticlesOnCanvas();
`}

    drawHUD();

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '${S}';
      ctx.font = 'bold 52px Inter, sans-serif';
      ctx.fillText('GAME OVER', W/2, H/2 - 30);
      ctx.fillStyle = '#fff';
      ctx.font = '26px Inter, sans-serif';
      ctx.fillText('Score: ' + score + '  |  Level: ' + level, W/2, H/2 + 15);
      ctx.font = '16px Inter, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText('Press SPACE or ENTER to restart', W/2, H/2 + 55);
      ctx.textAlign = 'left';
    }

    if (paused && !gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.fillStyle = '${A}'; ctx.font = 'bold 40px Inter, sans-serif';
      ctx.fillText('PAUSED', W/2, H/2);
      ctx.textAlign = 'left';
    }
  }

  function drawPlayer() {
    // Trail
    for (const t of player.trail) {
      if (t.life <= 0) continue;
      ctx.globalAlpha = t.life * 0.3;
      ctx.fillStyle = '${P}';
      ctx.beginPath();
      ctx.arc(t.x, t.y, player.w * 0.4 * t.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (player.invincible && Math.floor(frameCount / 4) % 2 === 0) return;

    ctx.save();
    ctx.translate(player.x, player.y);

    // Glow
    ctx.shadowColor = '${P}';
    ctx.shadowBlur = 20;

${bp.mechanics.includes('shooting') ? `
    // Ship shape
    ctx.fillStyle = '${P}';
    ctx.beginPath();
    ctx.moveTo(0, -player.h * 0.6);
    ctx.lineTo(-player.w * 0.5, player.h * 0.4);
    ctx.lineTo(0, player.h * 0.2);
    ctx.lineTo(player.w * 0.5, player.h * 0.4);
    ctx.closePath();
    ctx.fill();
    // Cockpit
    ctx.fillStyle = '${A}';
    ctx.beginPath();
    ctx.arc(0, -player.h * 0.1, player.w * 0.15, 0, Math.PI * 2);
    ctx.fill();
` : `
    // Circle player
    ctx.fillStyle = '${P}';
    ctx.beginPath();
    ctx.arc(0, 0, player.w * 0.5, 0, Math.PI * 2);
    ctx.fill();
    // Inner
    ctx.fillStyle = '${A}';
    ctx.beginPath();
    ctx.arc(0, 0, player.w * 0.2, 0, Math.PI * 2);
    ctx.fill();
`}

    // Shield visual
    if (player.shielded) {
      ctx.strokeStyle = '${A}';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.5 + Math.sin(frameCount * 0.1) * 0.3;
      ctx.beginPath();
      ctx.arc(0, 0, player.w * 0.7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.shadowBlur = 0;
    ctx.restore();
  }

  generateLevel();
  requestAnimationFrame(loop);
})(document.getElementById('gameCanvas'));`;
}

// ─── Code Emitters ───────────────────────────────────────────────────

function emitParticleSystem(_P: string, _S: string, A: string): string {
  return `
  function spawnParticles(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x, y,
        vx: (Math.random()-0.5) * 8,
        vy: (Math.random()-0.5) * 8,
        life: 1,
        decay: 0.015 + Math.random() * 0.03,
        size: 2 + Math.random() * 5,
        color: color || '${A}',
      });
    }
  }
  function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.03;
      p.life -= p.decay;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }
  function drawParticlesOnCanvas() {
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

function emitInputSystem(): string {
  return `
  document.addEventListener('keydown', e => {
    keys[e.key] = true;
    if (e.key === 'p') paused = !paused;
    if (gameOver && (e.key === ' ' || e.key === 'Enter')) restart();
  });
  document.addEventListener('keyup', e => keys[e.key] = false);`;
}

function emitShootingSystem(bp: GameBlueprint): string {
  return `
  let lastShot = 0;
  function tryShoot() {
    if (Date.now() - lastShot < 120) return;
    lastShot = Date.now();
    if (player.multishot) {
      bullets.push({ x: player.x - 8, y: player.y - player.h * 0.5, vx: -1, vy: -9, r: 3 });
      bullets.push({ x: player.x, y: player.y - player.h * 0.5, vx: 0, vy: -9, r: 3 });
      bullets.push({ x: player.x + 8, y: player.y - player.h * 0.5, vx: 1, vy: -9, r: 3 });
    } else {
      bullets.push({ x: player.x, y: player.y - player.h * 0.5, vx: 0, vy: -9, r: 3 });
    }
    spawnParticles(player.x, player.y - player.h * 0.5, 3, '${bp.colorAccent}');
  }
  function updateBullets() {
    if (keys[' '] || keys['ArrowUp']${bp.gravity > 0 ? '' : " || keys['w']"}) tryShoot();
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx; b.y += b.vy;
      if (b.y < -10 || b.x < -10 || b.x > W + 10) { bullets.splice(i, 1); continue; }
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + b.r) {
          e.hp--;
          bullets.splice(i, 1);
          spawnParticles(e.x, e.y, 8, e.color);
          if (e.hp <= 0) {
            score += e.points * scoreMult;
            spawnParticles(e.x, e.y, 20, e.color);
            enemies.splice(j, 1);
          }
          break;
        }
      }
    }
  }
  function drawBullets() {
    for (const b of bullets) {
      ctx.fillStyle = '${bp.colorAccent}';
      ctx.shadowColor = '${bp.colorAccent}'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
  }`;
}

function emitCollectingSystem(bp: GameBlueprint): string {
  return `
  function updateCollectibles() {
    const t = Date.now() / 1000;
    for (let i = collectibles.length - 1; i >= 0; i--) {
      const c = collectibles[i];
      if (!c.alive) continue;
      const bobY = c.y + Math.sin(t * 3 + c.bobOff) * 4;

      if (player.magnetActive) {
        const dx = player.x - c.x, dy = player.y - bobY;
        const dist = Math.hypot(dx, dy);
        if (dist < 150) {
          c.x += (dx / dist) * 3;
          c.y += (dy / dist) * 3;
        }
      }

      const px = player.x, py = player.y;
      if (Math.hypot(px - c.x, py - bobY) < player.w * 0.5 + c.r) {
        c.alive = false;
        score += c.value * scoreMult;
        spawnParticles(c.x, bobY, 10, '${bp.colorAccent}');
      }
    }
    collectibles = collectibles.filter(c => c.alive);
  }
  function drawCollectibles() {
    const t = Date.now() / 1000;
    for (const c of collectibles) {
      if (!c.alive) continue;
      const bobY = c.y + Math.sin(t * 3 + c.bobOff) * 4;
      ctx.fillStyle = '${bp.colorAccent}';
      ctx.shadowColor = '${bp.colorAccent}'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(c.x, bobY, c.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath(); ctx.arc(c.x - 2, bobY - 2, c.r * 0.35, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
  }`;
}

function emitPlatformingSystem(bp: GameBlueprint): string {
  return `
  let cameraX = 0;
  function drawPlatforms() {
    for (const pl of platforms) {
      if (pl.x + pl.w < cameraX - 50 || pl.x > cameraX + W + 50) continue;
      const grad = ctx.createLinearGradient(pl.x, pl.y, pl.x, pl.y + pl.h);
      grad.addColorStop(0, '${bp.colorPrimary}');
      grad.addColorStop(1, '${bp.colorPrimary}44');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 5); ctx.fill();
    }
  }`;
}

function emitEnemySystem(bp: GameBlueprint): string {
  const aiCode: Record<string, string> = {
    random: `e.x += (Math.random()-0.5) * 2; e.y += e.speed;`,
    chase: `const dx = player.x - e.x, dy = player.y - e.y; const d = Math.hypot(dx,dy)||1; e.x += (dx/d) * e.speed; e.y += (dy/d) * e.speed;`,
    patrol: `e.x += Math.sin(frameCount * 0.02 + e.phase) * e.speed; e.y += e.speed * 0.5;`,
    swarm: `const dx = player.x - e.x, dy = player.y - e.y; const d = Math.hypot(dx,dy)||1; e.x += (dx/d) * e.speed + Math.sin(frameCount*0.05+e.phase)*1.5; e.y += (dy/d) * e.speed * 0.7;`,
    sniper: `if (frameCount % 120 < 60) { const dx = player.x - e.x; e.x += Math.sign(dx) * e.speed * 0.5; } else { e.y += e.speed; }`,
  };

  return `
  function spawnEnemy() {
    const tier = Math.min(3, Math.floor(Math.random() * (1 + difficulty * 0.5)));
    const defs = [
      { r: 12, speed: ${(bp.enemySpeed * 0.6).toFixed(1)} + difficulty*0.2, hp: 1, color: '${bp.colorSecondary}', points: 10 },
      { r: 16, speed: ${(bp.enemySpeed * 0.45).toFixed(1)} + difficulty*0.15, hp: 2, color: '#ff8800', points: 25 },
      { r: 10, speed: ${(bp.enemySpeed * 0.9).toFixed(1)} + difficulty*0.3, hp: 1, color: '${bp.colorAccent}', points: 15 },
      { r: 22, speed: ${(bp.enemySpeed * 0.3).toFixed(1)} + difficulty*0.1, hp: 4, color: '#cc44ff', points: 50 },
    ];
    const def = defs[tier];
    enemies.push({
      x: Math.random() * (W - 60) + 30,
      y: -def.r * 2,
      ...def,
      maxHp: def.hp,
      phase: Math.random() * Math.PI * 2,
      angle: 0,
    });
  }

  function updateEnemies(dt) {
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      ${aiCode[bp.enemyAI] || aiCode.chase}
      e.angle += 0.02;

      if (e.y > H + 40 || e.x < -40 || e.x > W + 40) { enemies.splice(i, 1); continue; }

      const dist = Math.hypot(player.x - e.x, player.y - e.y);
      if (dist < player.w * 0.45 + e.r) {
        loseLife();
        enemies.splice(i, 1);
      }
    }
  }

  function drawEnemiesOnCanvas() {
    for (const e of enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.angle);
      ctx.fillStyle = e.color;
      ctx.shadowColor = e.color; ctx.shadowBlur = 14;

      // Polygon shape based on tier
      const sides = e.r > 18 ? 6 : e.r > 14 ? 5 : e.r > 11 ? 4 : 3;
      ctx.beginPath();
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 - Math.PI / 2;
        if (s === 0) ctx.moveTo(Math.cos(a)*e.r, Math.sin(a)*e.r);
        else ctx.lineTo(Math.cos(a)*e.r, Math.sin(a)*e.r);
      }
      ctx.closePath();
      ctx.fill();

      // HP bar for multi-hit enemies
      if (e.maxHp > 1) {
        ctx.rotate(-e.angle);
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(-e.r, e.r + 5, e.r * 2, 3);
        ctx.fillStyle = '#0f0';
        ctx.fillRect(-e.r, e.r + 5, e.r * 2 * (e.hp / e.maxHp), 3);
      }
      ctx.shadowBlur = 0;
      ctx.restore();
    }
  }`;
}

function emitPowerUpSystem(bp: GameBlueprint): string {
  const types = bp.powerUpTypes;
  return `
  const PU_TYPES = ${JSON.stringify(types)};
  const PU_COLORS = { shield: '#44ddff', speed: '#44ff44', multishot: '#ff4444', magnet: '#ff44ff', slowmo: '#ffff44' };
  const PU_LABELS = { shield: 'SH', speed: 'SP', multishot: 'MS', magnet: 'MG', slowmo: 'SL' };

  function spawnPowerUp() {
    const type = PU_TYPES[Math.floor(Math.random() * PU_TYPES.length)];
    powerUps.push({
      x: Math.random() * (W - 60) + 30,
      y: -20,
      r: 12,
      type,
      speed: 1.2,
      bobOff: Math.random() * 6.28,
    });
  }

  function updatePowerUps(dt) {
    for (let i = powerUps.length - 1; i >= 0; i--) {
      const pu = powerUps[i];
      pu.y += pu.speed;
      if (pu.y > H + 20) { powerUps.splice(i, 1); continue; }
      if (Math.hypot(player.x - pu.x, player.y - pu.y) < player.w * 0.5 + pu.r) {
        applyPowerUp(pu.type);
        spawnParticles(pu.x, pu.y, 15, PU_COLORS[pu.type]);
        powerUps.splice(i, 1);
      }
    }
  }

  function applyPowerUp(type) {
    if (type === 'shield') { player.shielded = true; player.shieldTimer = 8000; }
    if (type === 'speed') { player.speedBoost = true; player.speedTimer = 6000; }
    if (type === 'multishot') { player.multishot = true; player.multiTimer = 7000; }
    if (type === 'magnet') { player.magnetActive = true; player.magnetTimer = 8000; }
    if (type === 'slowmo') {
      for (const e of enemies) e.speed *= 0.5;
      setTimeout(() => { for (const e of enemies) e.speed *= 2; }, 5000);
    }
  }

  function drawPowerUpsOnCanvas() {
    const t = Date.now() / 1000;
    for (const pu of powerUps) {
      const bobY = pu.y + Math.sin(t * 2 + pu.bobOff) * 3;
      ctx.fillStyle = PU_COLORS[pu.type] || '#fff';
      ctx.shadowColor = PU_COLORS[pu.type]; ctx.shadowBlur = 15;
      ctx.beginPath();
      ctx.arc(pu.x, bobY, pu.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#000';
      ctx.font = 'bold 9px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(PU_LABELS[pu.type], pu.x, bobY + 3);
      ctx.textAlign = 'left';
    }
  }`;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function emitStarfield(_bg: string): string {
  return `
  const stars = Array.from({ length: 80 }, () => ({
    x: Math.random() * W, y: Math.random() * H,
    s: Math.random() * 2 + 0.5, speed: Math.random() * 0.5 + 0.2,
  }));
  function drawStars() {
    for (const s of stars) {
      s.y += s.speed;
      if (s.y > H) { s.y = 0; s.x = Math.random() * W; }
      ctx.fillStyle = 'rgba(255,255,255,' + (s.s / 3) + ')';
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
  }`;
}

function emitHUD(bp: GameBlueprint): string {
  const activeEffects = `
    const effects = [];
    if (player.shielded) effects.push({ label: 'SHIELD', color: '#44ddff' });
    if (player.speedBoost) effects.push({ label: 'SPEED', color: '#44ff44' });
    if (player.multishot) effects.push({ label: 'MULTI', color: '#ff4444' });
    if (player.magnetActive) effects.push({ label: 'MAGNET', color: '#ff44ff' });
    for (let i = 0; i < effects.length; i++) {
      ctx.fillStyle = effects[i].color;
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.fillText(effects[i].label, 15 + i * 65, 75);
    }`;

  const mechanics = bp.mechanics.map(m => m.charAt(0).toUpperCase() + m.slice(1)).join(' + ');

  return `
  function drawHUD() {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText('Score: ' + score, 15, 28);
    ctx.fillText('Level: ' + level, 15, 52);

    // Lives
    for (let i = 0; i < lives; i++) {
      ctx.fillStyle = '${bp.colorSecondary}';
      ctx.beginPath();
      ctx.arc(W - 25 - i * 28, 25, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    ${bp.hasPowerUps ? activeEffects : ''}

    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.font = '11px Inter, sans-serif';
    ctx.fillText('${mechanics} | P = Pause', 15, H - 12);

    // Mechanics badges
    ctx.fillStyle = '${bp.colorPrimary}22';
    const badgeText = 'AI: ${bp.enemyAI.toUpperCase()} | Diff: ' + difficulty.toFixed(1);
    ctx.font = '10px Inter, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillText(badgeText, W - ctx.measureText(badgeText).width - 15, H - 12);
  }`;
}
