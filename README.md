# AI Web JS Game Studio

A full-stack web app that runs on a server and hosts AI-generated JavaScript browser games.

Users can:
- visit a web page UI,
- describe a game idea with a prompt,
- generate a game with AI through a server API,
- open/share each generated game at its own hosted URL.

---

## How it works

### Frontend (React + Vite)
- `src/App.tsx` provides the game prompt UI, generation controls, preview iframe, and generation history list.
- The UI calls server endpoints:
  - `POST /api/generate-game`
  - `GET /api/games`

### Backend (Node.js + Express)
- `server.js` serves API routes and generated game pages.
- Uses an OpenAI-compatible chat completion API when credentials are configured.
- If AI provider credentials are missing/unavailable, it uses a built-in fallback generator so the app still works.
- Stores generated games in memory (session-based storage).

### Hosted game pages
- Each generated game is available at:
  - `/games/:gameId`

---

## Quick start

### 1) Install dependencies

```bash
npm install
```

### 2) Build frontend

```bash
npm run build
```

### 3) Start server

```bash
npm start
```

Open:
- App UI: `http://localhost:3000`
- Health check: `http://localhost:3000/api/health`

---

## Optional AI model configuration

Create a `.env` file in the project root:

```bash
OPENAI_API_KEY=your_api_key_here
# Optional overrides:
# OPENAI_BASE_URL=https://api.openai.com/v1
# OPENAI_MODEL=gpt-4.1-mini
# PORT=3000
```

If `OPENAI_API_KEY` is set, the server will generate games via AI model calls.
If not set, the app uses the fallback local generator.

---

## Development notes

- Frontend dev server:
  ```bash
  npm run dev
  ```
- Backend dev server (watch mode):
  ```bash
  npm run dev:server
  ```

Vite is configured to proxy `/api` and `/games` to `http://localhost:3000`.

---

## Scripts

- `npm run dev` - Vite frontend dev server
- `npm run dev:server` - Node server with watch mode
- `npm run build` - Build frontend bundle
- `npm start` - Start Express server
- `npm run typecheck` - TypeScript check (frontend)
- `npm run lint` - ESLint
