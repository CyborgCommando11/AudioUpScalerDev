# AI Game Factory

An ML/AI-powered web application that generates playable JavaScript games from text descriptions. Describe the game you want, and the AI builds it for you in seconds.

## Features

- **AI Game Generation** — Describe any game concept and get a fully playable HTML5 Canvas game
- **Multiple Game Styles** — Arcade, Action, Puzzle, Casual, Retro, Strategy
- **Instant Play** — Games run directly in the browser with no installation
- **Game Gallery** — Browse and replay all your previously generated games
- **Code Export** — View and copy the generated HTML source code
- **Fullscreen Mode** — Play games in fullscreen for an immersive experience

## Tech Stack

- **Frontend**: React + TypeScript + Tailwind CSS + Vite
- **Backend**: Express.js + Node.js
- **AI**: OpenAI GPT-4o (with intelligent fallback game templates)

## Getting Started

### Prerequisites

- Node.js 18+
- npm

### Installation

```bash
npm install
```

### Running in Development

```bash
npm run dev
```

This starts both the Express API server (port 3001) and the Vite dev server (port 5173).

### Running in Production

```bash
npm run build
npm start
```

The server will serve both the API and the built frontend on port 3001.

### Environment Variables

| Variable | Description | Required |
|---|---|---|
| `OPENAI_API_KEY` | Your OpenAI API key for AI game generation | Optional (fallback templates are used without it) |
| `PORT` | Server port (default: 3001) | Optional |

## How It Works

1. **Describe** your dream game in natural language
2. **Choose** a game style (arcade, puzzle, action, etc.)
3. **Generate** — the AI creates a complete, self-contained HTML5 game
4. **Play** — the game runs instantly in a sandboxed iframe
5. **Share** — open the game in a new tab or copy the source code

Without an OpenAI API key, the app uses built-in game templates (Snake, Space Shooter, Platformer, Pong, Breakout, Flappy Bird) that are matched to your description.
