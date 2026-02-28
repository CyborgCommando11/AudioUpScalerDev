# GameForge AI - Web Game AI Platform

AI-powered game generation platform that uses genetic algorithms and neural networks to evolve unique, playable JavaScript games in your browser.

## Features

- **AI Game Generation** - Neural network scoring evaluates game configurations for balance, fun, and visual appeal
- **Genetic Algorithm Evolution** - Populations of game "genomes" compete, breed, and mutate to produce optimized games
- **4 Game Types** - Platformer, Space Shooter, Snake, and Breakout with infinite AI-generated variations
- **14-Gene Genome System** - Each game is defined by 14 parameters (speed, gravity, difficulty, colors, etc.)
- **Real-Time Evolution Lab** - Watch the genetic algorithm evolve populations step by step
- **Instant Play** - All games run in-browser on HTML5 Canvas

## Quick Start

```bash
npm install
npm run dev
```

Visit `http://localhost:5173` to open the app.

## Production Server

```bash
npm run build
npm run server
```

The Express server serves the built app at `http://localhost:3000`.

## How It Works

1. **Game DNA**: Each game has a genome with 14 genes controlling speed, gravity, difficulty, enemy count, colors, particle effects, and more
2. **Neural Network Scoring**: A 3-layer neural network with game-design heuristics baked into its weights evaluates each genome's potential fun factor
3. **Genetic Algorithm**: Tournament selection, uniform crossover with blending, Gaussian mutation, and elitism evolve populations toward better games
4. **Canvas Rendering**: Games are rendered in real-time on HTML5 Canvas with particle effects and smooth animations

## Architecture

```
src/
  ai/           - AI engine (genome, neural scorer, genetic algorithm, generator)
  engine/       - Game engines (platformer, shooter, snake, breakout)
  components/   - React components (Navbar, GameCanvas, GameCard)
  pages/        - Page components (Home, Generator, Play, Gallery, Lab)
  hooks/        - Custom hooks (useRouter)
server.js       - Express production server
```

## Tech Stack

- **Frontend**: React, TypeScript, Tailwind CSS, Vite
- **Games**: HTML5 Canvas, requestAnimationFrame game loop
- **AI/ML**: Custom genetic algorithm, feed-forward neural network
- **Server**: Express.js (production)
