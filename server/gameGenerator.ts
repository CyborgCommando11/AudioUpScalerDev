import OpenAI from "openai";
import { v4 as uuidv4 } from "uuid";
import type { StoredGame } from "./gameStore.js";
import { getFallbackGame } from "./fallbackGames.js";

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

const SYSTEM_PROMPT = `You are an expert JavaScript game developer. You create complete, self-contained HTML5 games that run entirely in a single HTML file.

RULES:
- Output ONLY the complete HTML file. No markdown, no explanation, no code fences.
- The game must be a single, self-contained HTML document with inline CSS and JavaScript.
- Use an HTML5 Canvas element for rendering.
- Include a proper game loop using requestAnimationFrame.
- Add keyboard and/or mouse controls as appropriate.
- Include a score system, start screen, and game over screen.
- Make the game visually appealing with colors, gradients, and smooth animations.
- The canvas should be responsive and centered on the page.
- Include a title bar at the top showing the game name and score.
- Add clear instructions on how to play (shown on the start screen).
- The game must be fun and playable!
- Use modern JavaScript (ES6+).
- Do NOT use any external libraries or CDN links.
- The HTML page should have a dark background (#0f172a) and the game should look polished.
- Include proper error handling so the game doesn't crash.`;

export async function generateGame(
  prompt: string,
  style: string = "arcade"
): Promise<StoredGame> {
  if (!openai) {
    console.log("No OpenAI API key found, using fallback game generation.");
    return getFallbackGame(prompt, style);
  }

  const userPrompt = `Create a ${style}-style web game based on this description: "${prompt}"

Make it fun, polished, and complete. The game should be immediately playable when the HTML is loaded.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    max_tokens: 16000,
    temperature: 0.8,
  });

  let html = response.choices[0]?.message?.content || "";

  html = html.replace(/^```html?\n?/i, "").replace(/\n?```$/i, "");

  if (!html.includes("<html") && !html.includes("<!DOCTYPE")) {
    html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Game</title></head><body>${html}</body></html>`;
  }

  const titleMatch = html.match(/<title>(.*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1] : extractTitle(prompt);

  return {
    id: uuidv4(),
    title,
    description: prompt,
    prompt,
    html,
    createdAt: new Date().toISOString(),
    style,
  };
}

function extractTitle(prompt: string): string {
  const words = prompt.split(" ").slice(0, 5);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
