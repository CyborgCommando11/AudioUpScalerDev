export interface Game {
  id: string;
  title: string;
  description: string;
  prompt: string;
  html: string;
  createdAt: string;
  style: string;
}

export type GameStyle =
  | "arcade"
  | "puzzle"
  | "action"
  | "casual"
  | "retro"
  | "strategy";

export interface GenerateRequest {
  prompt: string;
  style: GameStyle;
}
