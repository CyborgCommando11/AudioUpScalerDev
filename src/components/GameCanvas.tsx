import { useEffect, useRef } from 'react';
import { type GameGenome } from '../ai/genome';
import { type GameInstance } from '../engine/types';
import { createGame } from '../engine/factory';

interface GameCanvasProps {
  genome: GameGenome;
  width?: number;
  height?: number;
  onScoreChange?: (score: number) => void;
  onGameOver?: (score: number) => void;
}

export function GameCanvas({ genome, width = 800, height = 500, onScoreChange, onGameOver }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameInstance | null>(null);
  const animFrameRef = useRef<number>(0);
  const scoreRef = useRef(0);
  const gameOverFiredRef = useRef(false);
  const onScoreChangeRef = useRef(onScoreChange);
  const onGameOverRef = useRef(onGameOver);

  onScoreChangeRef.current = onScoreChange;
  onGameOverRef.current = onGameOver;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = width;
    canvas.height = height;

    const game = createGame(canvas, genome);
    gameRef.current = game;
    scoreRef.current = 0;
    gameOverFiredRef.current = false;
    game.init();

    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = Math.min((time - lastTime) / 16.67, 3);
      lastTime = time;

      game.update(dt);
      game.render();

      const newScore = game.getScore();
      if (newScore !== scoreRef.current) {
        scoreRef.current = newScore;
        onScoreChangeRef.current?.(newScore);
      }

      if (game.isGameOver() && !gameOverFiredRef.current) {
        gameOverFiredRef.current = true;
        onGameOverRef.current?.(game.getScore());
      }

      if (!game.isGameOver()) {
        gameOverFiredRef.current = false;
      }

      animFrameRef.current = requestAnimationFrame(loop);
    };

    animFrameRef.current = requestAnimationFrame(loop);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      game.handleKeyDown(e.key);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      game.handleKeyUp(e.key);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      game.destroy();
    };
  }, [genome, width, height]);

  return (
    <div className="relative inline-block">
      <canvas
        ref={canvasRef}
        className="rounded-xl shadow-2xl border border-purple-500/20"
        style={{ imageRendering: 'auto' }}
      />
      <div className="absolute bottom-3 right-3 bg-black/50 backdrop-blur-sm rounded-lg px-3 py-1.5 text-xs text-slate-300 border border-slate-700/50">
        Arrow keys / WASD to play &middot; R to restart
      </div>
    </div>
  );
}
