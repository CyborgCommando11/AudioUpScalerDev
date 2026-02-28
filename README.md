# AI Game Generator

An ML-powered web application that generates playable JavaScript games from natural language descriptions.

## How It Works

1. **Describe** your game in plain English (e.g., "A neon space shooter with fast enemies")
2. **ML Pipeline** analyzes your description:
   - NLP tokenization and preprocessing
   - TF-IDF vectorization
   - Neural network classifier scores 8 game types
   - Parameter extraction (colors, theme, difficulty, speed)
3. **Generator** builds a complete, playable HTML5/Canvas game
4. **Play** instantly in the browser

## Game Types

- Snake, Pong, Breakout, Platformer, Space Shooter, Memory Match, Flappy Bird, Racing

## Tech Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, Vite
- **Backend**: Express.js, Node.js
- **AI/ML**: Custom NLP pipeline, TF-IDF, cosine similarity, neural network classifier

## Running

```bash
npm install
npm run dev        # Development (client + server)
npm run build      # Build frontend
npm start          # Production server
```

The dev server runs on `http://localhost:5173` with API proxy to `http://localhost:3001`.
