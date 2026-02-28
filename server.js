import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const app = express();
const port = Number(process.env.PORT ?? 3000);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');

const games = new Map();
const MAX_PROMPT_CHARS = 1200;
const VALID_GENRES = new Set(['arcade', 'platformer', 'puzzle', 'shooter', 'racing']);

app.use(express.json({ limit: '1mb' }));

function createGameId() {
  return crypto.randomUUID();
}

function normalizeTextInput(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function stripCodeFences(text) {
  if (typeof text !== 'string') {
    return '';
  }

  return text
    .replace(/^```(?:json|html|javascript|js)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}

function safeParseJson(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return null;
  }

  const direct = stripCodeFences(rawText);

  try {
    return JSON.parse(direct);
  } catch {
    // Fall through to regex extraction.
  }

  const jsonMatch = direct.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return null;
  }

  try {
    return JSON.parse(jsonMatch[0]);
  } catch {
    return null;
  }
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function hashStringToInt(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function pickPalette(prompt) {
  const palettes = [
    { bg: '#0f172a', panel: '#1e293b', accent: '#38bdf8', danger: '#ef4444', good: '#34d399' },
    { bg: '#111827', panel: '#1f2937', accent: '#a78bfa', danger: '#fb7185', good: '#4ade80' },
    { bg: '#0b1120', panel: '#172554', accent: '#f59e0b', danger: '#f43f5e', good: '#22c55e' },
    { bg: '#0a0a0a', panel: '#171717', accent: '#22d3ee', danger: '#f97316', good: '#84cc16' },
  ];

  return palettes[hashStringToInt(prompt) % palettes.length];
}

function ensureHtmlDocument(rawHtml, title) {
  const cleaned = stripCodeFences(rawHtml);
  if (!cleaned) {
    throw new Error('AI response was missing HTML.');
  }

  if (/<!doctype html/i.test(cleaned) || /<html[\s>]/i.test(cleaned)) {
    return cleaned;
  }

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body>
${cleaned}
  </body>
</html>`;
}

function normalizeGeneratedGame(data, prompt, genre) {
  if (!data || typeof data !== 'object') {
    throw new Error('AI response JSON was invalid.');
  }

  const title = normalizeTextInput(data.title) || `${genre.toUpperCase()} Game`;
  const description =
    normalizeTextInput(data.description) ||
    `A browser game generated from your prompt: "${prompt.slice(0, 100)}"`;
  const controls = Array.isArray(data.controls)
    ? data.controls.filter((item) => typeof item === 'string' && item.trim()).slice(0, 8)
    : [];
  const html = ensureHtmlDocument(data.html, title);

  return {
    title: title.slice(0, 120),
    description: description.slice(0, 240),
    controls: controls.length > 0 ? controls : ['Use Arrow keys or WASD to play'],
    html,
  };
}

function createFallbackGame(prompt, genre) {
  const palette = pickPalette(prompt);
  const title = `AI ${genre[0].toUpperCase()}${genre.slice(1)} Rush`;
  const description = `A fast arcade challenge inspired by: "${prompt.slice(0, 100)}"`;
  const controls = ['Move: Arrow keys / WASD', 'Boost: Space', 'Restart: R'];
  const escapedTitle = escapeHtml(title);
  const escapedDescription = escapeHtml(description);
  const themeText = JSON.stringify(prompt.slice(0, 160));

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapedTitle}</title>
    <style>
      :root {
        color-scheme: dark;
      }

      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }

      body {
        font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
        background: radial-gradient(circle at top, ${palette.panel} 0%, ${palette.bg} 70%);
        color: #e5e7eb;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 24px;
      }

      .shell {
        width: min(980px, 100%);
        border-radius: 16px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        overflow: hidden;
        background: rgba(0, 0, 0, 0.25);
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
      }

      .hud {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        padding: 16px 20px;
        background: rgba(255, 255, 255, 0.03);
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      }

      .hud h1 {
        font-size: 1.15rem;
        color: ${palette.accent};
      }

      .hud p {
        font-size: 0.85rem;
        opacity: 0.85;
      }

      .score {
        font-weight: 700;
        font-size: 1rem;
      }

      canvas {
        width: 100%;
        max-width: 980px;
        display: block;
        background: linear-gradient(180deg, rgba(255, 255, 255, 0.04), transparent);
      }

      .controls {
        padding: 14px 20px;
        font-size: 0.9rem;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        display: flex;
        gap: 20px;
        flex-wrap: wrap;
      }

      .pill {
        padding: 6px 10px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.2);
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <section class="hud">
        <div>
          <h1>${escapedTitle}</h1>
          <p>${escapedDescription}</p>
          <p id="theme"></p>
        </div>
        <div class="score">
          <div>Score: <span id="score">0</span></div>
          <div>Lives: <span id="lives">3</span></div>
          <div>Level: <span id="level">1</span></div>
        </div>
      </section>
      <canvas id="gameCanvas" width="960" height="520" aria-label="Generated game canvas"></canvas>
      <section class="controls">
        <span class="pill">Move: Arrow Keys / WASD</span>
        <span class="pill">Boost: Space</span>
        <span class="pill">Restart: R</span>
      </section>
    </main>

    <script>
      const canvas = document.getElementById('gameCanvas');
      const ctx = canvas.getContext('2d');
      const scoreEl = document.getElementById('score');
      const livesEl = document.getElementById('lives');
      const levelEl = document.getElementById('level');
      const themeEl = document.getElementById('theme');
      const theme = ${themeText};

      themeEl.textContent = 'Prompt: ' + theme;

      const state = {
        score: 0,
        lives: 3,
        level: 1,
        over: false,
        lastTick: performance.now(),
        spawnTimer: 0,
        speedBoostTimer: 0,
      };

      const player = {
        x: canvas.width / 2 - 18,
        y: canvas.height - 64,
        w: 36,
        h: 36,
        speed: 280,
        color: '${palette.accent}',
      };

      const hazards = [];
      const energyOrbs = [];
      const keys = new Set();

      const BASE_HAZARD_SPEED = 120;
      const SPAWN_BASE = 520;

      function rectsIntersect(a, b) {
        return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      }

      function spawnHazard() {
        const size = 22 + Math.random() * 34;
        const speed = BASE_HAZARD_SPEED + Math.random() * 90 + state.level * 16;
        hazards.push({
          x: Math.random() * (canvas.width - size),
          y: -size,
          w: size,
          h: size,
          speed,
          spin: (Math.random() - 0.5) * 0.05,
          angle: 0,
        });
      }

      function spawnOrb() {
        const size = 20;
        const speed = 120 + Math.random() * 60;
        energyOrbs.push({
          x: Math.random() * (canvas.width - size),
          y: -size,
          w: size,
          h: size,
          speed,
        });
      }

      function resetGame() {
        state.score = 0;
        state.lives = 3;
        state.level = 1;
        state.over = false;
        state.spawnTimer = 0;
        state.speedBoostTimer = 0;
        hazards.length = 0;
        energyOrbs.length = 0;
        player.x = canvas.width / 2 - player.w / 2;
      }

      window.addEventListener('keydown', (event) => {
        const key = event.key.toLowerCase();
        keys.add(key);
        if (key === 'r' && state.over) {
          resetGame();
        }
      });

      window.addEventListener('keyup', (event) => {
        keys.delete(event.key.toLowerCase());
      });

      function update(dt) {
        if (state.over) {
          return;
        }

        const boosting = keys.has(' ');
        const speedMultiplier = boosting && state.speedBoostTimer <= 0 ? 1.85 : 1;

        if (boosting && state.speedBoostTimer <= 0) {
          state.speedBoostTimer = 1.8;
        }

        if (state.speedBoostTimer > 0) {
          state.speedBoostTimer -= dt;
        }

        let dx = 0;
        let dy = 0;
        if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
        if (keys.has('arrowright') || keys.has('d')) dx += 1;
        if (keys.has('arrowup') || keys.has('w')) dy -= 1;
        if (keys.has('arrowdown') || keys.has('s')) dy += 1;

        if (dx !== 0 || dy !== 0) {
          const mag = Math.hypot(dx, dy) || 1;
          player.x += (dx / mag) * player.speed * speedMultiplier * dt;
          player.y += (dy / mag) * player.speed * speedMultiplier * dt;
        }

        player.x = Math.max(0, Math.min(canvas.width - player.w, player.x));
        player.y = Math.max(0, Math.min(canvas.height - player.h, player.y));

        state.spawnTimer += dt * 1000;
        const spawnRate = Math.max(180, SPAWN_BASE - state.level * 24);
        while (state.spawnTimer >= spawnRate) {
          state.spawnTimer -= spawnRate;
          spawnHazard();
          if (Math.random() < 0.22) {
            spawnOrb();
          }
        }

        for (let i = hazards.length - 1; i >= 0; i -= 1) {
          const hazard = hazards[i];
          hazard.y += hazard.speed * dt;
          hazard.angle += hazard.spin;

          if (rectsIntersect(player, hazard)) {
            hazards.splice(i, 1);
            state.lives -= 1;
            if (state.lives <= 0) {
              state.over = true;
            }
            continue;
          }

          if (hazard.y > canvas.height + 60) {
            hazards.splice(i, 1);
            state.score += 8;
          }
        }

        for (let i = energyOrbs.length - 1; i >= 0; i -= 1) {
          const orb = energyOrbs[i];
          orb.y += orb.speed * dt;

          if (rectsIntersect(player, orb)) {
            energyOrbs.splice(i, 1);
            state.score += 30;
            continue;
          }

          if (orb.y > canvas.height + 40) {
            energyOrbs.splice(i, 1);
          }
        }

        state.level = 1 + Math.floor(state.score / 180);
      }

      function drawShip() {
        ctx.fillStyle = player.color;
        ctx.fillRect(player.x, player.y, player.w, player.h);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(player.x + 8, player.y + 8, 8, 8);
      }

      function drawHazard(hazard) {
        ctx.save();
        ctx.translate(hazard.x + hazard.w / 2, hazard.y + hazard.h / 2);
        ctx.rotate(hazard.angle);
        ctx.fillStyle = '${palette.danger}';
        ctx.fillRect(-hazard.w / 2, -hazard.h / 2, hazard.w, hazard.h);
        ctx.restore();
      }

      function drawOrb(orb) {
        ctx.beginPath();
        ctx.fillStyle = '${palette.good}';
        ctx.arc(orb.x + orb.w / 2, orb.y + orb.h / 2, orb.w / 2, 0, Math.PI * 2);
        ctx.fill();
      }

      function drawBackground(time) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        for (let i = 0; i < 90; i += 1) {
          const x = (i * 97 + time * 0.03 * (1 + (i % 3))) % canvas.width;
          const y = (i * 61 + time * 0.08 * (1 + (i % 4))) % canvas.height;
          const alpha = 0.1 + (i % 5) * 0.12;
          ctx.fillStyle = 'rgba(255, 255, 255, ' + alpha + ')';
          ctx.fillRect(x, y, 2, 2);
        }
      }

      function drawOverlay() {
        if (!state.over) {
          return;
        }

        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 52px Inter, sans-serif';
        ctx.fillText('Game Over', canvas.width / 2, canvas.height / 2 - 10);
        ctx.font = '400 24px Inter, sans-serif';
        ctx.fillText('Press R to restart', canvas.width / 2, canvas.height / 2 + 34);
      }

      function render(time) {
        const dt = Math.min(0.033, (time - state.lastTick) / 1000);
        state.lastTick = time;

        update(dt);
        drawBackground(time);
        drawShip();
        for (const hazard of hazards) {
          drawHazard(hazard);
        }
        for (const orb of energyOrbs) {
          drawOrb(orb);
        }
        drawOverlay();

        scoreEl.textContent = String(state.score);
        livesEl.textContent = String(state.lives);
        levelEl.textContent = String(state.level);

        requestAnimationFrame(render);
      }

      requestAnimationFrame((time) => {
        state.lastTick = time;
        render(time);
      });
    </script>
  </body>
</html>`;

  return { title, description, controls, html };
}

async function generateGameWithOpenAI(prompt, genre) {
  const apiKey = normalizeTextInput(process.env.OPENAI_API_KEY);
  if (!apiKey) {
    return null;
  }

  const model = normalizeTextInput(process.env.OPENAI_MODEL) || 'gpt-4.1-mini';
  const baseUrl =
    normalizeTextInput(process.env.OPENAI_BASE_URL).replace(/\/$/, '') || 'https://api.openai.com/v1';

  const systemPrompt = [
    'You are an expert JavaScript game developer.',
    'Return ONLY valid JSON with this exact shape:',
    '{ "title": string, "description": string, "controls": string[], "html": string }',
    'Rules for html field:',
    '- Must be a complete standalone HTML document.',
    '- Must run directly in a browser without build tools.',
    '- Use only vanilla JavaScript and browser APIs.',
    '- Do not use external scripts or network requests.',
    '- Game should be playable with clear controls.',
  ].join('\n');

  const payload = {
    model,
    temperature: 0.85,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Create a ${genre} style browser game based on this prompt:\n${prompt}`,
      },
    ],
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`OpenAI request failed (${response.status}): ${errorBody.slice(0, 300)}`);
    }

    const json = await response.json();
    const rawContent = json?.choices?.[0]?.message?.content;
    const parsed = safeParseJson(rawContent);
    if (!parsed) {
      throw new Error('OpenAI response did not include parseable JSON.');
    }

    return normalizeGeneratedGame(parsed, prompt, genre);
  } finally {
    clearTimeout(timeout);
  }
}

function toPublicGame(game) {
  return {
    id: game.id,
    title: game.title,
    description: game.description,
    controls: game.controls,
    genre: game.genre,
    source: game.source,
    createdAt: game.createdAt,
    url: `/games/${game.id}`,
    promptPreview: game.prompt.slice(0, 120),
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'ai-web-game-studio' });
});

app.post('/api/generate-game', async (req, res) => {
  const prompt = normalizeTextInput(req.body?.prompt).slice(0, MAX_PROMPT_CHARS);
  const requestedGenre = normalizeTextInput(req.body?.genre).toLowerCase();
  const genre = VALID_GENRES.has(requestedGenre) ? requestedGenre : 'arcade';

  if (!prompt) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }

  let generated = null;
  let source = 'fallback';

  try {
    generated = await generateGameWithOpenAI(prompt, genre);
    if (generated) {
      source = 'ai';
    }
  } catch (error) {
    console.error('AI generation failed, falling back to local generator:', error);
  }

  if (!generated) {
    generated = createFallbackGame(prompt, genre);
  }

  const id = createGameId();
  const game = {
    id,
    prompt,
    genre,
    source,
    createdAt: new Date().toISOString(),
    ...generated,
  };

  games.set(id, game);
  res.status(201).json(toPublicGame(game));
});

app.get('/api/games', (_req, res) => {
  const recentGames = Array.from(games.values()).slice(-20).reverse().map(toPublicGame);
  res.json({ games: recentGames });
});

app.get('/api/games/:gameId', (req, res) => {
  const game = games.get(req.params.gameId);
  if (!game) {
    res.status(404).json({ error: 'Game not found.' });
    return;
  }

  res.json(toPublicGame(game));
});

app.get('/games/:gameId', (req, res) => {
  const game = games.get(req.params.gameId);

  if (!game) {
    res
      .status(404)
      .type('html')
      .send(
        '<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h1>Game not found</h1><p>Create a new game from the home page.</p></body></html>'
      );
    return;
  }

  res.type('html').send(game.html);
});

app.use(express.static(distDir));

app.use((req, res) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/games/')) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }

  const indexPath = path.join(distDir, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
    return;
  }

  res.type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>AI Web Game Studio</title>
    <style>
      body {
        font-family: Inter, system-ui, sans-serif;
        max-width: 760px;
        margin: 48px auto;
        padding: 0 16px;
        line-height: 1.5;
      }
      code {
        background: #f1f5f9;
        border-radius: 6px;
        padding: 2px 8px;
      }
    </style>
  </head>
  <body>
    <h1>AI Web Game Studio server is running</h1>
    <p>Build the frontend before starting the server:</p>
    <ol>
      <li><code>npm install</code></li>
      <li><code>npm run build</code></li>
      <li><code>npm start</code></li>
    </ol>
  </body>
</html>`);
});

app.listen(port, () => {
  console.log(`AI Web Game Studio listening on http://localhost:${port}`);
});
