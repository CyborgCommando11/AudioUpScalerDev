# NeuralPlay - AI-Powered Web Game Platform

A full-stack web application that uses machine learning to build and power browser-based JavaScript games. Features TensorFlow.js neural networks for AI opponents that learn and adapt to your play style in real-time.

## Features

- **AI Game Builder** — ML-powered game configuration generator that creates balanced, fun games from high-level preferences
- **Neural Network Opponents** — TensorFlow.js neural networks that learn during gameplay and adapt strategies
- **4 Game Types** — Snake, Pong, Space Invaders, and Breakout with AI enhancements
- **Adaptive Difficulty** — AI opponents adjust in real-time based on player behavior
- **Express Server** — Node.js/Express backend with REST API for game storage
- **Modern UI** — React + TypeScript + Tailwind CSS with dark theme

## Tech Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, Vite
- **AI/ML**: TensorFlow.js (runs entirely in the browser)
- **Server**: Node.js, Express
- **Games**: HTML5 Canvas with custom game engine

## Getting Started

### Development

```bash
npm install
npm run dev
```

Opens at `http://localhost:5173`

### Production

```bash
npm run build
npm run server
```

Serves the built app at `http://localhost:3000`

### One Command

```bash
npm start
```

Builds and starts the production server.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/games` | List all saved games |
| POST | `/api/games` | Save a new game config |
| GET | `/api/games/:id` | Get a specific game |
| DELETE | `/api/games/:id` | Delete a game |

## Game Types

### Neural Snake
Classic snake with an AI competitor. The neural network learns optimal pathfinding and competes for food.

### AI Pong
Face a neural network opponent that tracks ball trajectories and adapts to your paddle positioning.

### Galactic Invaders
Space invaders with AI-controlled swarm behavior. Invaders use neural networks for coordinated movement and targeting.

### Quantum Breakout
Breakout with AI-assisted paddle control on lower difficulties. The neural network predicts ball trajectories.

## How the AI Works

Each game integrates TensorFlow.js neural networks:

1. **Training**: Networks are pre-trained with game design heuristics
2. **Inference**: Real-time predictions for AI actions at 60fps
3. **Online Learning**: Networks continue learning from gameplay interactions
4. **Adaptation**: Difficulty adjusts based on accumulated training data

The AI Game Builder uses a separate neural network trained on game design principles to generate balanced configurations from user preferences.
