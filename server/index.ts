import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { generateGame } from "./gameGenerator.js";
import { gameStore } from "./gameStore.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

if (process.env.NODE_ENV === "production") {
  app.use(express.static(path.join(__dirname, "..", "dist")));
}

app.post("/api/generate", async (req, res) => {
  const { prompt, style } = req.body;

  if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
    return res.status(400).json({ error: "A game description is required." });
  }

  try {
    const game = await generateGame(prompt.trim(), style);
    gameStore.save(game);
    res.json(game);
  } catch (err: any) {
    console.error("Game generation failed:", err);
    res.status(500).json({ error: err.message || "Game generation failed." });
  }
});

app.get("/api/games", (_req, res) => {
  res.json(gameStore.list());
});

app.get("/api/games/:id", (req, res) => {
  const game = gameStore.get(req.params.id);
  if (!game) return res.status(404).json({ error: "Game not found" });
  res.json(game);
});

app.delete("/api/games/:id", (req, res) => {
  gameStore.remove(req.params.id);
  res.json({ success: true });
});

app.get("/play/:id", (req, res) => {
  const game = gameStore.get(req.params.id);
  if (!game) return res.status(404).send("Game not found");
  res.setHeader("Content-Type", "text/html");
  res.send(game.html);
});

if (process.env.NODE_ENV === "production") {
  app.get("*", (_req, res) => {
    res.sendFile(path.join(__dirname, "..", "dist", "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`AI Game Generator server running on http://localhost:${PORT}`);
});
