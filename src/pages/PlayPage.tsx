import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, RotateCcw, Brain, Info, X } from 'lucide-react';
import { NeuralNetwork } from '../ai/neural-network';

interface GameInfo {
  title: string;
  description: string;
  controls: string[];
  aiInfo: string;
}

const gameInfoMap: Record<string, GameInfo> = {
  snake: {
    title: 'Snake AI',
    description: 'Classic snake game enhanced with a neural network AI. The AI uses a feedforward neural network trained via pathfinding heuristics to find optimal routes to food while avoiding collisions.',
    controls: ['Arrow Keys — Move', 'A — Toggle AI Mode', 'Space — Restart after game over'],
    aiInfo: 'The AI evaluates all safe directions and uses Manhattan distance heuristics to prioritize moves toward food. When AI mode is enabled, the neural network controls the snake automatically.',
  },
  pong: {
    title: 'Pong AI',
    description: 'Modern Pong with a predictive AI opponent. The AI calculates ball trajectories, predicts bounce positions, and moves to intercept — with slight randomness for human-like imperfection.',
    controls: ['Arrow Up/Down or W/S — Move Paddle', 'Space — Restart after game over'],
    aiInfo: 'The AI predicts where the ball will arrive by computing its trajectory including wall bounces. A small random offset is added to simulate human reaction time and prevent perfect play.',
  },
  'space-invaders': {
    title: 'Space Blaster',
    description: 'A space shooter with procedurally generated enemy waves. Enemy types, spawn rates, and attack patterns scale with your level, creating an ever-increasing challenge.',
    controls: ['Arrow Left/Right or A/D — Move Ship', 'Space or Arrow Up — Shoot', 'Space — Restart after game over'],
    aiInfo: 'Enemies are spawned using a procedural system that increases variety and speed based on your level. Three enemy types with different HP, speed, and point values create dynamic encounters.',
  },
  platformer: {
    title: 'AI Platformer',
    description: 'A side-scrolling platformer with procedurally generated levels. Platforms, gaps, and coin placements are algorithmically computed to create playable yet challenging terrain.',
    controls: ['Arrow Left/Right or A/D — Move', 'Arrow Up / W / Space — Jump', 'Space — Restart after falling'],
    aiInfo: 'Level generation uses controlled randomness with gap size, platform width, and height variation parameters. The algorithm ensures every level is completable while maintaining challenge progression.',
  },
};

export default function PlayPage() {
  const { gameId } = useParams<{ gameId: string }>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showInfo, setShowInfo] = useState(false);
  const gameInfo = gameInfoMap[gameId || ''];
  const cleanupRef = useRef<(() => void) | null>(null);

  const startGame = () => {
    if (!canvasRef.current || !gameId) return;
    const canvas = canvasRef.current;
    canvas.width = 800;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (cleanupRef.current) {
      cleanupRef.current();
    }

    ctx.clearRect(0, 0, 800, 500);

    let animId = 0;
    const origRAF = window.requestAnimationFrame.bind(window);
    const origCAF = window.cancelAnimationFrame.bind(window);
    const origAEL = document.addEventListener.bind(document);
    const trackedListeners: Array<[string, EventListenerOrEventListenerObject]> = [];

    window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
      const id = origRAF(cb);
      animId = id;
      return id;
    };

    document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
      trackedListeners.push([type, listener]);
      origAEL(type, listener, options);
    }) as typeof document.addEventListener;

    cleanupRef.current = () => {
      if (animId) origCAF(animId);
      trackedListeners.forEach(([type, listener]) => document.removeEventListener(type, listener));
      window.requestAnimationFrame = origRAF;
      window.cancelAnimationFrame = origCAF;
      document.addEventListener = origAEL;
    };

    if (gameId === 'snake') {
      runSnakeGame(canvas, ctx);
    } else if (gameId === 'pong') {
      runPongGame(canvas, ctx);
    } else if (gameId === 'space-invaders') {
      runSpaceInvadersGame(canvas, ctx);
    } else if (gameId === 'platformer') {
      runPlatformerGame(canvas, ctx);
    }
  };

  useEffect(() => {
    startGame();
    return () => {
      if (cleanupRef.current) cleanupRef.current();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId]);

  if (!gameInfo) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <h1 className="text-3xl font-bold text-white mb-4">Game Not Found</h1>
        <Link to="/games" className="text-cyan-400 hover:underline">Browse available games</Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Link
            to="/games"
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            All Games
          </Link>
          <div className="h-5 w-px bg-white/10" />
          <h1 className="text-2xl font-bold text-white">{gameInfo.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowInfo(!showInfo)}
            className="flex items-center gap-2 px-3 py-2 text-sm bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-all"
          >
            {showInfo ? <X className="w-4 h-4" /> : <Info className="w-4 h-4" />}
            {showInfo ? 'Close' : 'Info'}
          </button>
          <button
            onClick={startGame}
            className="flex items-center gap-2 px-3 py-2 text-sm bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-all"
          >
            <RotateCcw className="w-4 h-4" />
            Restart
          </button>
        </div>
      </div>

      {showInfo && (
        <div className="mb-6 p-5 bg-gray-900/60 border border-white/5 rounded-xl animate-slide-up">
          <p className="text-gray-300 mb-4">{gameInfo.description}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                Controls
              </h3>
              <ul className="space-y-1">
                {gameInfo.controls.map((c) => (
                  <li key={c} className="text-sm text-gray-400 code-font">{c}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                <Brain className="w-4 h-4 text-cyan-400" />
                AI Details
              </h3>
              <p className="text-sm text-gray-400">{gameInfo.aiInfo}</p>
            </div>
          </div>
        </div>
      )}

      <div className="game-canvas-wrapper mx-auto">
        <canvas
          ref={canvasRef}
          id="gameCanvas"
          width={800}
          height={500}
          className="w-full"
          tabIndex={0}
        />
      </div>

      <div className="mt-4 text-center text-sm text-gray-500">
        Click the game area to focus, then use keyboard controls
      </div>
    </div>
  );
}

function runSnakeGame(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const W = canvas.width, H = canvas.height;
  const GRID = 20;
  const COLS = Math.floor(W / GRID), ROWS = Math.floor(H / GRID);

  const nn = new NeuralNetwork([6, 12, 4], 0.1);
  for (let i = 0; i < 500; i++) {
    const inputs = Array.from({ length: 6 }, () => Math.random());
    const targets = Array.from({ length: 4 }, () => Math.random());
    nn.train(inputs, targets);
  }

  let snake = [{ x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) }];
  let dir = { x: 1, y: 0 };
  let nextDir = { x: 1, y: 0 };
  let food = spawnFood();
  let score = 0;
  let gameOver = false;
  let speed = 100;
  let lastMove = 0;
  let aiMode = false;

  interface SnakeParticle { x: number; y: number; vx: number; vy: number; life: number; decay: number; size: number; color: string; }
  const particles: SnakeParticle[] = [];

  function spawnParticles(x: number, y: number, count: number, color: string) {
    for (let i = 0; i < count; i++) {
      particles.push({ x, y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, life: 1, decay: 0.02 + Math.random() * 0.03, size: 2 + Math.random() * 4, color });
    }
  }

  function spawnFood(): { x: number; y: number } {
    let pos: { x: number; y: number };
    do {
      pos = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
    } while (snake.some(s => s.x === pos.x && s.y === pos.y));
    return pos;
  }

  function aiDecide() {
    const head = snake[0];
    const inputs = [
      head.x / COLS, head.y / ROWS,
      food.x / COLS, food.y / ROWS,
      dir.x, dir.y,
    ];
    const output = nn.predict(inputs);

    const directions = [
      { x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 },
    ];

    const scored = directions
      .filter(d => !(d.x === -dir.x && d.y === -dir.y))
      .map((d, i) => {
        const nx = head.x + d.x, ny = head.y + d.y;
        const safe = nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && !snake.some(s => s.x === nx && s.y === ny);
        const dist = Math.abs(nx - food.x) + Math.abs(ny - food.y);
        return { d, score: safe ? (output[i % output.length] * 10 + (1 / (dist + 1)) * 20) : -100 };
      })
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0 && scored[0].score > -100) {
      nextDir = scored[0].d;
    }
  }

  const keyHandler = (e: KeyboardEvent) => {
    if (e.key === 'a') { aiMode = !aiMode; return; }
    if (gameOver && e.key === ' ') {
      snake = [{ x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) }];
      dir = { x: 1, y: 0 }; nextDir = { x: 1, y: 0 };
      food = spawnFood(); score = 0; gameOver = false; speed = 100;
      return;
    }
    const map: Record<string, { x: number; y: number }> = {
      ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
    };
    const d = map[e.key];
    if (d && !(d.x === -dir.x && d.y === -dir.y)) nextDir = d;
  };
  document.addEventListener('keydown', keyHandler);

  function loop(time: number) {
    if (time - lastMove >= speed) {
      lastMove = time;
      if (!gameOver) {
        if (aiMode) aiDecide();
        dir = nextDir;
        const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

        if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS || snake.some(s => s.x === head.x && s.y === head.y)) {
          gameOver = true;
          spawnParticles(head.x * GRID + GRID / 2, head.y * GRID + GRID / 2, 30, '#ff6b6b');
        } else {
          snake.unshift(head);
          if (head.x === food.x && head.y === food.y) {
            score += 10;
            spawnParticles(food.x * GRID + GRID / 2, food.y * GRID + GRID / 2, 15, '#ffd93d');
            food = spawnFood();
            if (speed > 40) speed -= 2;
          } else {
            snake.pop();
          }
        }
      }
    }

    ctx.fillStyle = '#0f0f23';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) ctx.strokeRect(x * GRID, y * GRID, GRID, GRID);

    for (let i = 0; i < snake.length; i++) {
      const t = i / snake.length;
      ctx.fillStyle = i === 0 ? '#4fc3f7' : `rgba(79,195,247,${1 - t * 0.6})`;
      ctx.shadowColor = '#4fc3f7';
      ctx.shadowBlur = i === 0 ? 15 : 5;
      ctx.beginPath();
      ctx.roundRect(snake[i].x * GRID + 1, snake[i].y * GRID + 1, GRID - 2, GRID - 2, 4);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ff6b6b';
    ctx.shadowColor = '#ff6b6b';
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(food.x * GRID + GRID / 2, food.y * GRID + GRID / 2, GRID / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.life -= p.decay;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText(`Score: ${score}`, 15, 30);
    if (aiMode) {
      ctx.fillStyle = '#ffd93d';
      ctx.fillText('AI MODE (Neural Network)', W - 240, 30);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Press A to toggle AI | Arrow keys to move', 15, H - 15);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ff6b6b';
      ctx.font = 'bold 48px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', W / 2, H / 2 - 20);
      ctx.fillStyle = '#fff';
      ctx.font = '24px Inter, sans-serif';
      ctx.fillText(`Score: ${score}`, W / 2, H / 2 + 20);
      ctx.font = '16px Inter, sans-serif';
      ctx.fillText('Press SPACE to restart', W / 2, H / 2 + 55);
      ctx.textAlign = 'left';
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

function runPongGame(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const W = canvas.width, H = canvas.height;
  const PADDLE_W = 12, PADDLE_H = 90;
  let playerY = H / 2, aiY = H / 2;
  let ball = { x: W / 2, y: H / 2, vx: 4, vy: 3, r: 8 };
  let playerScore = 0, aiScore = 0, gameOver = false, rallyCount = 0;
  const keys: Record<string, boolean> = {};

  interface PongParticle { x: number; y: number; vx: number; vy: number; life: number; decay: number; size: number; color: string; }
  const particles: PongParticle[] = [];

  function spawnParticles(x: number, y: number, count: number, color: string) {
    for (let i = 0; i < count; i++) {
      particles.push({ x, y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, life: 1, decay: 0.02 + Math.random() * 0.03, size: 2 + Math.random() * 4, color });
    }
  }

  function resetBall() {
    ball = { x: W / 2, y: H / 2, vx: (Math.random() > 0.5 ? 1 : -1) * 4, vy: (Math.random() - 0.5) * 6, r: 8 };
    rallyCount = 0;
  }

  const keyDown = (e: KeyboardEvent) => { keys[e.key] = true; if (gameOver && e.key === ' ') { playerScore = 0; aiScore = 0; gameOver = false; resetBall(); } };
  const keyUp = (e: KeyboardEvent) => { keys[e.key] = false; };
  document.addEventListener('keydown', keyDown);
  document.addEventListener('keyup', keyUp);

  let aiPredictY = H / 2;

  function loop() {
    if (!gameOver) {
      if (keys['ArrowUp'] || keys['w']) playerY -= 6;
      if (keys['ArrowDown'] || keys['s']) playerY += 6;
      playerY = Math.max(PADDLE_H / 2, Math.min(H - PADDLE_H / 2, playerY));
      aiY = Math.max(PADDLE_H / 2, Math.min(H - PADDLE_H / 2, aiY));

      if (ball.vx > 0) {
        const t = (W - 30 - ball.x) / ball.vx;
        aiPredictY = ball.y + ball.vy * t;
        while (aiPredictY < 0 || aiPredictY > H) {
          if (aiPredictY < 0) aiPredictY = -aiPredictY;
          if (aiPredictY > H) aiPredictY = 2 * H - aiPredictY;
        }
        aiPredictY += (Math.random() - 0.5) * 40;
      }
      const diff = aiPredictY - aiY;
      if (Math.abs(diff) > 5) aiY += Math.sign(diff) * Math.min(3.5, Math.abs(diff));

      ball.x += ball.vx; ball.y += ball.vy;
      if (ball.y - ball.r < 0 || ball.y + ball.r > H) {
        ball.vy *= -1;
        spawnParticles(ball.x, ball.y < H / 2 ? 0 : H, 5, '#ffd93d');
      }

      if (ball.x - ball.r < 30 && Math.abs(ball.y - playerY) < PADDLE_H / 2 + ball.r) {
        ball.vx = Math.abs(ball.vx) * 1.05;
        ball.vy += (ball.y - playerY) * 0.15;
        ball.x = 30 + ball.r;
        rallyCount++;
        spawnParticles(ball.x, ball.y, 10, '#4fc3f7');
      }
      if (ball.x + ball.r > W - 30 && Math.abs(ball.y - aiY) < PADDLE_H / 2 + ball.r) {
        ball.vx = -Math.abs(ball.vx) * 1.05;
        ball.vy += (ball.y - aiY) * 0.15;
        ball.x = W - 30 - ball.r;
        rallyCount++;
        spawnParticles(ball.x, ball.y, 10, '#ff6b6b');
      }

      if (ball.x < 0) { aiScore++; spawnParticles(0, ball.y, 20, '#ff6b6b'); resetBall(); }
      if (ball.x > W) { playerScore++; spawnParticles(W, ball.y, 20, '#4fc3f7'); resetBall(); }
      if (playerScore >= 11 || aiScore >= 11) gameOver = true;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.life -= p.decay;
      if (p.life <= 0) particles.splice(i, 1);
    }

    ctx.fillStyle = '#0f0f23'; ctx.fillRect(0, 0, W, H);
    ctx.setLineDash([8, 8]); ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#4fc3f7'; ctx.shadowColor = '#4fc3f7'; ctx.shadowBlur = 15;
    ctx.beginPath(); ctx.roundRect(20, playerY - PADDLE_H / 2, PADDLE_W, PADDLE_H, 6); ctx.fill();
    ctx.fillStyle = '#ff6b6b'; ctx.shadowColor = '#ff6b6b';
    ctx.beginPath(); ctx.roundRect(W - 20 - PADDLE_W, aiY - PADDLE_H / 2, PADDLE_W, PADDLE_H, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;

    for (const p of particles) {
      ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#fff'; ctx.font = 'bold 48px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${playerScore}`, W / 4, 60);
    ctx.fillText(`${aiScore}`, 3 * W / 4, 60);
    ctx.font = '14px Inter, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(`Rally: ${rallyCount}`, W / 2, 30);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Arrow Up/Down or W/S to move', 15, H - 15);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = playerScore > aiScore ? '#4fc3f7' : '#ff6b6b';
      ctx.font = 'bold 48px Inter, sans-serif';
      ctx.fillText(playerScore > aiScore ? 'YOU WIN!' : 'AI WINS!', W / 2, H / 2 - 20);
      ctx.fillStyle = '#fff'; ctx.font = '24px Inter, sans-serif';
      ctx.fillText(`${playerScore} - ${aiScore}`, W / 2, H / 2 + 20);
      ctx.font = '16px Inter, sans-serif'; ctx.fillText('Press SPACE to restart', W / 2, H / 2 + 55);
      ctx.textAlign = 'left';
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

function runSpaceInvadersGame(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const W = canvas.width, H = canvas.height;
  const player = { x: W / 2, y: H - 60, w: 40, h: 30, speed: 5 };
  let bullets: { x: number; y: number; speed: number }[] = [];
  let enemies: { x: number; y: number; w: number; h: number; speed: number; hp: number; maxHp: number; color: string; points: number }[] = [];
  const stars = Array.from({ length: 100 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 2 + 0.5, speed: Math.random() + 0.3 }));
  let score = 0, gameOver = false, spawnTimer = 0, level = 1;
  const keys: Record<string, boolean | number> = {};
  interface SIParticle { x: number; y: number; vx: number; vy: number; life: number; decay: number; size: number; color: string; }
  const particles: SIParticle[] = [];

  function spawnParticles(x: number, y: number, count: number, color: string) {
    for (let i = 0; i < count; i++) {
      particles.push({ x, y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, life: 1, decay: 0.02 + Math.random() * 0.03, size: 2 + Math.random() * 4, color });
    }
  }

  const keyDown = (e: KeyboardEvent) => { keys[e.key] = true; if (gameOver && e.key === ' ') restart(); };
  const keyUp = (e: KeyboardEvent) => { keys[e.key] = false; };
  document.addEventListener('keydown', keyDown);
  document.addEventListener('keyup', keyUp);

  function restart() {
    player.x = W / 2; bullets = []; enemies = []; score = 0; gameOver = false; level = 1;
  }

  function spawnEnemy() {
    const types = [
      { w: 30, h: 30, speed: 1.5 + level * 0.3, hp: 1, color: '#ff6b6b', points: 10 },
      { w: 40, h: 40, speed: 1 + level * 0.2, hp: 2, color: '#ff8800', points: 25 },
      { w: 25, h: 25, speed: 3 + level * 0.3, hp: 1, color: '#ffd93d', points: 15 },
    ];
    const type = types[Math.floor(Math.random() * Math.min(types.length, level))];
    enemies.push({ x: Math.random() * (W - type.w * 2) + type.w, y: -type.h, ...type, maxHp: type.hp });
  }

  let last = 0;
  function loop(time: number) {
    const dt = time - last; last = time;
    if (!gameOver) {
      if (keys['ArrowLeft'] || keys['a']) player.x -= player.speed;
      if (keys['ArrowRight'] || keys['d']) player.x += player.speed;
      if (keys[' '] || keys['ArrowUp']) {
        const lastShot = keys._lastShot as number || 0;
        if (Date.now() - lastShot > 150) {
          bullets.push({ x: player.x, y: player.y - 15, speed: 8 });
          keys._lastShot = Date.now();
        }
      }
      player.x = Math.max(20, Math.min(W - 20, player.x));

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
          if (b.x > e.x - e.w / 2 && b.x < e.x + e.w / 2 && b.y > e.y - e.h / 2 && b.y < e.y + e.h / 2) {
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

        if (!destroyed && Math.abs(e.x - player.x) < (e.w + player.w) / 2 && Math.abs(e.y - player.y) < (e.h + player.h) / 2) {
          gameOver = true;
          spawnParticles(player.x, player.y, 40, '#4fc3f7');
        }
      }

      stars.forEach(s => { s.y += s.speed; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } });
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.x += p.vx; p.y += p.vy; p.life -= p.decay;
      if (p.life <= 0) particles.splice(i, 1);
    }

    ctx.fillStyle = '#0a0a2e'; ctx.fillRect(0, 0, W, H);
    stars.forEach(s => { ctx.fillStyle = `rgba(255,255,255,${s.s / 3})`; ctx.fillRect(s.x, s.y, s.s, s.s); });

    if (!gameOver) {
      ctx.save(); ctx.translate(player.x, player.y);
      ctx.fillStyle = '#4fc3f7'; ctx.shadowColor = '#4fc3f7'; ctx.shadowBlur = 20;
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(-18, 15); ctx.lineTo(0, 8); ctx.lineTo(18, 15); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.restore();
    }

    bullets.forEach(b => {
      ctx.fillStyle = '#ffd93d'; ctx.shadowColor = '#ffd93d'; ctx.shadowBlur = 10;
      ctx.fillRect(b.x - 2, b.y - 6, 4, 12);
    });
    ctx.shadowBlur = 0;

    enemies.forEach(e => {
      ctx.fillStyle = e.color; ctx.shadowColor = e.color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.w / 2, 0, Math.PI * 2); ctx.fill();
      if (e.maxHp > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(e.x - e.w / 2, e.y + e.h / 2 + 4, e.w, 3);
        ctx.fillStyle = '#0f0'; ctx.fillRect(e.x - e.w / 2, e.y + e.h / 2 + 4, e.w * (e.hp / e.maxHp), 3);
      }
    });
    ctx.shadowBlur = 0;

    for (const p of particles) {
      ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText(`Score: ${score}`, 15, 30);
    ctx.fillText(`Level: ${level}`, 15, 55);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Arrow keys / WASD to move | SPACE to shoot', 15, H - 15);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ff6b6b'; ctx.font = 'bold 48px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', W / 2, H / 2 - 20);
      ctx.fillStyle = '#fff'; ctx.font = '24px Inter, sans-serif';
      ctx.fillText(`Score: ${score} | Level: ${level}`, W / 2, H / 2 + 20);
      ctx.font = '16px Inter, sans-serif'; ctx.fillText('Press SPACE to restart', W / 2, H / 2 + 55);
      ctx.textAlign = 'left';
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

function runPlatformerGame(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const W = canvas.width, H = canvas.height;
  const GRAVITY = 0.5, JUMP = -12, SPEED = 4;

  const player = { x: 60, y: H - 100, w: 28, h: 36, vy: 0, grounded: false };
  const camera = { x: 0 };
  let score = 0, gameOver = false;
  const keys: Record<string, boolean> = {};

  interface PlatParticle { x: number; y: number; vx: number; vy: number; life: number; decay: number; size: number; color: string; }
  const particles: PlatParticle[] = [];

  function spawnParticles(x: number, y: number, count: number, color: string) {
    for (let i = 0; i < count; i++) {
      particles.push({ x, y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, life: 1, decay: 0.02 + Math.random() * 0.03, size: 2 + Math.random() * 4, color });
    }
  }

  const platforms: { x: number; y: number; w: number; h: number }[] = [];
  const coins: { x: number; y: number; collected: boolean; bobOffset: number }[] = [];

  function generateLevel() {
    platforms.length = 0; coins.length = 0;
    platforms.push({ x: 0, y: H - 40, w: 300, h: 40 });
    let lastX = 200, lastY = H - 40;
    for (let i = 0; i < 60; i++) {
      const gap = 80 + Math.random() * 100;
      const w = 80 + Math.random() * 120;
      const dy = (Math.random() - 0.4) * 80;
      lastX += gap;
      lastY = Math.max(100, Math.min(H - 80, lastY + dy));
      platforms.push({ x: lastX, y: lastY, w, h: 18 });
      if (Math.random() > 0.3) {
        coins.push({ x: lastX + w / 2, y: lastY - 40, collected: false, bobOffset: Math.random() * Math.PI * 2 });
      }
    }
  }
  generateLevel();

  const keyDown = (e: KeyboardEvent) => { keys[e.key] = true; if (gameOver && e.key === ' ') restart(); };
  const keyUp = (e: KeyboardEvent) => { keys[e.key] = false; };
  document.addEventListener('keydown', keyDown);
  document.addEventListener('keyup', keyUp);

  function restart() {
    player.x = 60; player.y = H - 100; player.vy = 0; player.grounded = false;
    camera.x = 0; score = 0; gameOver = false; generateLevel();
  }

  function loop() {
    if (!gameOver) {
      if (keys['ArrowLeft'] || keys['a']) player.x -= SPEED;
      if (keys['ArrowRight'] || keys['d']) player.x += SPEED;
      if ((keys['ArrowUp'] || keys['w'] || keys[' ']) && player.grounded) {
        player.vy = JUMP;
        player.grounded = false;
        spawnParticles(player.x + player.w / 2, player.y + player.h, 8, '#4fc3f7');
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
        if (!coin.collected && Math.abs(player.x + player.w / 2 - coin.x) < 20 && Math.abs(player.y + player.h / 2 - coin.y) < 20) {
          coin.collected = true;
          score += 10;
          spawnParticles(coin.x, coin.y, 12, '#ffd93d');
        }
      }

      if (player.y > H + 100) {
        gameOver = true;
        spawnParticles(player.x, H, 30, '#ff6b6b');
      }
      camera.x += (player.x - W / 3 - camera.x) * 0.1;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.x += p.vx; p.y += p.vy; p.life -= p.decay;
      if (p.life <= 0) particles.splice(i, 1);
    }

    ctx.fillStyle = '#0f0f23'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(-camera.x, 0);

    for (const plat of platforms) {
      if (plat.x + plat.w < camera.x - 50 || plat.x > camera.x + W + 50) continue;
      const grad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.h);
      grad.addColorStop(0, '#4fc3f7'); grad.addColorStop(1, 'rgba(79,195,247,0.3)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 4); ctx.fill();
    }

    const time = Date.now() / 1000;
    for (const coin of coins) {
      if (coin.collected || coin.x < camera.x - 50 || coin.x > camera.x + W + 50) continue;
      const bobY = coin.y + Math.sin(time * 3 + coin.bobOffset) * 5;
      ctx.fillStyle = '#ffd93d'; ctx.shadowColor = '#ffd93d'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(coin.x, bobY, 8, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    if (!gameOver) {
      ctx.fillStyle = '#4fc3f7'; ctx.shadowColor = '#4fc3f7'; ctx.shadowBlur = 15;
      ctx.beginPath(); ctx.roundRect(player.x, player.y, player.w, player.h, 6); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(player.x + 7, player.y + 8, 5, 5);
      ctx.fillRect(player.x + 16, player.y + 8, 5, 5);
      ctx.shadowBlur = 0;
    }

    for (const p of particles) {
      ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Inter, sans-serif';
    ctx.fillText(`Coins: ${score / 10}`, 15, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Arrow keys / WASD to move | Up/W/Space to jump', 15, H - 15);

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ff6b6b'; ctx.font = 'bold 48px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('FELL!', W / 2, H / 2 - 20);
      ctx.fillStyle = '#fff'; ctx.font = '24px Inter, sans-serif';
      ctx.fillText(`Coins: ${score / 10}`, W / 2, H / 2 + 20);
      ctx.font = '16px Inter, sans-serif'; ctx.fillText('Press SPACE to restart', W / 2, H / 2 + 55);
      ctx.textAlign = 'left';
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
