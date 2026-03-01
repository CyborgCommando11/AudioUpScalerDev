# GameForge AI — ML-Powered Web Game Platform

A web application that hosts AI-powered JavaScript games and lets users generate new games using machine learning. Built with React, TypeScript, and real neural network implementations.

## Features

- **AI Game Generator** — Describe any game in plain text and the AI generates a fully playable JavaScript canvas game using NLP keyword extraction, template composition, and procedural generation
- **Neural Network AI** — A from-scratch feedforward neural network with backpropagation training powers the Snake AI opponent
- **Genetic Algorithm** — Evolution-based optimization for training game AI populations
- **Procedural Content Generation** — Levels, enemies, and game parameters are algorithmically generated for infinite replayability
- **Predictive AI Opponents** — Pong AI uses trajectory prediction and ball physics simulation
- **4 Pre-Built AI Games** — Snake AI, Pong AI, Space Blaster, AI Platformer

## Games

| Game | AI Feature |
|------|-----------|
| Snake AI | Neural network pathfinding with toggle between human/AI control |
| Pong AI | Predictive ball trajectory calculation with adaptive difficulty |
| Space Blaster | Procedurally generated enemy waves with progressive difficulty |
| AI Platformer | Procedurally generated levels with algorithmic coin placement |

## Quick Start

```bash
# Install dependencies
npm install

# Development mode (hot reload)
npm run dev

# Production build + Express server
npm run build
npm start
```

The development server runs on `http://localhost:5173`.
The production server runs on `http://localhost:3000`.

## Architecture

```
src/
├── ai/
│   ├── neural-network.ts   # Neural network + genetic algorithm implementations
│   └── game-generator.ts   # AI text-to-game generation engine
├── pages/
│   ├── HomePage.tsx         # Landing page
│   ├── GamesPage.tsx        # Browse AI games
│   ├── GeneratorPage.tsx    # AI game generator
│   └── PlayPage.tsx         # Game player with 4 built-in games
├── components/
│   └── Layout.tsx           # Navigation and layout
└── types/
    └── game.ts              # TypeScript type definitions
```

## Tech Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, Vite
- **ML/AI**: Custom neural network, genetic algorithms, procedural generation
- **Server**: Express.js (production), Vite dev server (development)
- **Rendering**: HTML5 Canvas with particle effects and glow shaders
