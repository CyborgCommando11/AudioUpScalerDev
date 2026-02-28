import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, "data", "games.json");

export interface StoredGame {
  id: string;
  title: string;
  description: string;
  prompt: string;
  html: string;
  createdAt: string;
  style: string;
}

function loadAll(): StoredGame[] {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
    }
  } catch {
    // corrupted file, start fresh
  }
  return [];
}

function persist(games: StoredGame[]) {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(games, null, 2));
}

export const gameStore = {
  list(): StoredGame[] {
    return loadAll().sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  get(id: string): StoredGame | undefined {
    return loadAll().find((g) => g.id === id);
  },

  save(game: StoredGame) {
    const games = loadAll();
    games.push(game);
    persist(games);
  },

  remove(id: string) {
    const games = loadAll().filter((g) => g.id !== id);
    persist(games);
  },
};
