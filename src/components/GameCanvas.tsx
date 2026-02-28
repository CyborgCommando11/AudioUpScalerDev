import React, { useRef, useEffect, useState, useCallback } from 'react';
import { GameConfig, GameState, GameEngine } from '../types/game';
import { createGame } from '../games';
import { Play, Pause, RotateCcw, Brain, Trophy, Heart, Gauge } from 'lucide-react';

interface GameCanvasProps {
  config: GameConfig;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ config }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [gameState, setGameState] = useState<GameState>({
    score: 0, level: 1, lives: 3,
    isRunning: false, isPaused: false, isGameOver: false, fps: 0,
  });

  useEffect(() => {
    if (!canvasRef.current) return;

    const engine = createGame(config.type);
    engineRef.current = engine;
    engine.init(canvasRef.current, config);
    engine.onStateChange(setGameState);

    const ctx = canvasRef.current.getContext('2d')!;
    ctx.fillStyle = config.colors.background;
    ctx.fillRect(0, 0, config.canvasWidth, config.canvasHeight);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Press Play to Start', config.canvasWidth / 2, config.canvasHeight / 2);

    return () => {
      engine.destroy();
    };
  }, [config]);

  const handleStart = useCallback(() => {
    engineRef.current?.start();
  }, []);

  const handlePause = useCallback(() => {
    if (gameState.isPaused) {
      engineRef.current?.resume();
    } else {
      engineRef.current?.pause();
    }
  }, [gameState.isPaused]);

  const handleReset = useCallback(() => {
    engineRef.current?.reset();
    setGameState(engineRef.current?.getState() || gameState);
  }, [gameState]);

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
        <div className="flex items-center gap-2 bg-gray-900/50 px-4 py-2 rounded-xl border border-white/5">
          <Trophy className="w-4 h-4 text-yellow-400" />
          <span className="text-gray-400">Score</span>
          <span className="text-white font-bold tabular-nums">{gameState.score}</span>
        </div>
        {gameState.aiScore !== undefined && (
          <div className="flex items-center gap-2 bg-gray-900/50 px-4 py-2 rounded-xl border border-white/5">
            <Brain className="w-4 h-4 text-violet-400" />
            <span className="text-gray-400">AI</span>
            <span className="text-violet-300 font-bold tabular-nums">{gameState.aiScore}</span>
          </div>
        )}
        <div className="flex items-center gap-2 bg-gray-900/50 px-4 py-2 rounded-xl border border-white/5">
          <Heart className="w-4 h-4 text-red-400" />
          <span className="text-gray-400">Lives</span>
          <span className="text-white font-bold">{gameState.lives}</span>
        </div>
        <div className="flex items-center gap-2 bg-gray-900/50 px-4 py-2 rounded-xl border border-white/5">
          <Gauge className="w-4 h-4 text-cyan-400" />
          <span className="text-gray-400">Level</span>
          <span className="text-white font-bold">{gameState.level}</span>
        </div>
      </div>

      <div className="relative group">
        <canvas
          ref={canvasRef}
          width={config.canvasWidth}
          height={config.canvasHeight}
          className="rounded-2xl border border-white/10 shadow-2xl shadow-black/50 max-w-full"
          style={{ maxHeight: '70vh', objectFit: 'contain' }}
        />

        {gameState.isGameOver && (
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center gap-4">
            <h2 className="text-4xl font-black text-white">Game Over</h2>
            <p className="text-xl text-gray-300">
              Score: <span className="text-yellow-400 font-bold">{gameState.score}</span>
            </p>
            {gameState.aiScore !== undefined && (
              <p className="text-lg text-gray-400">
                AI Score: <span className="text-violet-400 font-bold">{gameState.aiScore}</span>
              </p>
            )}
            <button
              onClick={handleReset}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 text-white font-semibold hover:scale-105 transition-transform"
            >
              <RotateCcw className="w-5 h-5" />
              Play Again
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        {!gameState.isRunning && !gameState.isGameOver ? (
          <button
            onClick={handleStart}
            className="flex items-center gap-2 px-8 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold hover:scale-105 transition-transform shadow-lg shadow-green-500/20"
          >
            <Play className="w-5 h-5" />
            Start Game
          </button>
        ) : gameState.isRunning && !gameState.isGameOver ? (
          <>
            <button
              onClick={handlePause}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-white/10 text-white font-semibold hover:bg-white/20 transition-colors"
            >
              {gameState.isPaused ? (
                <>
                  <Play className="w-5 h-5" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="w-5 h-5" />
                  Pause
                </>
              )}
            </button>
            <button
              onClick={handleReset}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-white/5 text-gray-400 font-semibold hover:bg-white/10 hover:text-white transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
          </>
        ) : null}
      </div>

      <div className="text-center text-gray-500 text-xs max-w-md">
        {config.type === 'snake' && 'Arrow keys or WASD to move. Compete against the AI snake!'}
        {config.type === 'pong' && 'Arrow Up/Down or W/S to move your paddle. Beat the neural network!'}
        {config.type === 'space-invaders' && 'Arrow keys or A/D to move, Space to shoot. Destroy the AI swarm!'}
        {config.type === 'breakout' && 'Mouse or Arrow keys to move paddle. AI assists on lower difficulties!'}
      </div>
    </div>
  );
};
