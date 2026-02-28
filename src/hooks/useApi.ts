const BASE =
  import.meta.env.MODE === "development" ? "http://localhost:3001" : "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

import type { Game, GenerateRequest } from "../types/game";

export const api = {
  generate(data: GenerateRequest): Promise<Game> {
    return request("/api/generate", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  listGames(): Promise<Game[]> {
    return request("/api/games");
  },

  getGame(id: string): Promise<Game> {
    return request(`/api/games/${id}`);
  },

  deleteGame(id: string): Promise<void> {
    return request(`/api/games/${id}`, { method: "DELETE" });
  },

  playUrl(id: string): string {
    return `${BASE}/play/${id}`;
  },
};
