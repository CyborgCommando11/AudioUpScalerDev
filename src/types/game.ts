export interface GameParams {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  difficulty: number;
  speed: number;
  theme: string;
  title: string;
}

export interface GameScore {
  type: string;
  label: string;
  score: number;
}

export interface GeneratedGameInfo {
  id: string;
  prompt: string;
  gameType: string;
  gameLabel: string;
  gameEmoji: string;
  gameDescription: string;
  confidence: number;
  scores?: GameScore[];
  params: GameParams;
  createdAt: string;
}

export interface GameTypeInfo {
  label: string;
  description: string;
  emoji: string;
}
