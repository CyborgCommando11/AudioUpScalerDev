import { v4 as uuidv4 } from 'uuid';
import { classifyGameType, ClassificationResult } from './classifier.js';
import { extractGameParams, ExtractedParams } from './nlp.js';
import { generateGame, GAME_TYPE_INFO } from '../templates/index.js';

export interface GeneratedGame {
  id: string;
  prompt: string;
  classification: ClassificationResult;
  params: ExtractedParams;
  gameType: string;
  gameLabel: string;
  gameEmoji: string;
  gameDescription: string;
  html: string;
  createdAt: string;
}

export function generateGameFromPrompt(prompt: string): GeneratedGame {
  const classification = classifyGameType(prompt);
  const params = extractGameParams(prompt);

  const info = GAME_TYPE_INFO[classification.type];

  if (!params.title || params.title.length < 3) {
    params.title = `${info.label} Game`;
  }

  const html = generateGame(classification.type, params);

  return {
    id: uuidv4(),
    prompt,
    classification,
    params,
    gameType: classification.type,
    gameLabel: info.label,
    gameEmoji: info.emoji,
    gameDescription: info.description,
    html,
    createdAt: new Date().toISOString(),
  };
}
