const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'shall', 'can', 'need', 'dare', 'ought',
  'used', 'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from',
  'as', 'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'between', 'out', 'off', 'over', 'under', 'again', 'further', 'then',
  'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all', 'both',
  'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor',
  'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just',
  'because', 'but', 'and', 'or', 'if', 'while', 'about', 'up', 'that',
  'this', 'it', 'i', 'me', 'my', 'we', 'our', 'you', 'your', 'make',
  'want', 'like', 'game', 'create', 'build', 'generate', 'please',
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 1 && !STOP_WORDS.has(t));
}

export function ngrams(tokens: string[], n: number): string[] {
  const result: string[] = [];
  for (let i = 0; i <= tokens.length - n; i++) {
    result.push(tokens.slice(i, i + n).join(' '));
  }
  return result;
}

export function termFrequency(tokens: string[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const token of tokens) {
    freq.set(token, (freq.get(token) || 0) + 1);
  }
  const max = Math.max(...freq.values(), 1);
  for (const [key, val] of freq) {
    freq.set(key, val / max);
  }
  return freq;
}

export function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  const allKeys = new Set([...a.keys(), ...b.keys()]);

  for (const key of allKeys) {
    const va = a.get(key) || 0;
    const vb = b.get(key) || 0;
    dotProduct += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dotProduct / denom;
}

export function extractKeywords(text: string): string[] {
  const tokens = tokenize(text);
  const bigrams = ngrams(tokens, 2);
  return [...tokens, ...bigrams];
}

const COLOR_PATTERNS: Record<string, string> = {
  red: '#ef4444', blue: '#3b82f6', green: '#22c55e', yellow: '#eab308',
  purple: '#a855f7', pink: '#ec4899', orange: '#f97316', cyan: '#06b6d4',
  white: '#ffffff', black: '#000000', dark: '#1e293b', neon: '#39ff14',
  retro: '#f59e0b', space: '#1e1b4b', ocean: '#0369a1', forest: '#166534',
  fire: '#dc2626', ice: '#67e8f9', gold: '#fbbf24', silver: '#94a3b8',
};

const DIFFICULTY_KEYWORDS: Record<string, number> = {
  easy: 0.3, simple: 0.3, beginner: 0.2, casual: 0.3, chill: 0.3, relaxing: 0.25,
  medium: 0.5, normal: 0.5, moderate: 0.5, balanced: 0.5, standard: 0.5,
  hard: 0.8, difficult: 0.8, challenging: 0.8, tough: 0.75, intense: 0.8,
  extreme: 1.0, impossible: 1.0, insane: 0.95, brutal: 0.9, hardcore: 0.9,
};

const SPEED_KEYWORDS: Record<string, number> = {
  slow: 0.4, gentle: 0.3, lazy: 0.3, crawl: 0.2,
  fast: 0.8, quick: 0.75, rapid: 0.8, speedy: 0.85, turbo: 0.9,
  lightning: 1.0, hyper: 0.95, blazing: 0.9,
};

const THEME_KEYWORDS: Record<string, string> = {
  space: 'space', galaxy: 'space', alien: 'space', cosmic: 'space', star: 'space',
  ocean: 'ocean', sea: 'ocean', underwater: 'ocean', fish: 'ocean', marine: 'ocean',
  forest: 'nature', jungle: 'nature', tree: 'nature', nature: 'nature', garden: 'nature',
  medieval: 'medieval', knight: 'medieval', castle: 'medieval', dragon: 'medieval', sword: 'medieval',
  zombie: 'horror', horror: 'horror', ghost: 'horror', scary: 'horror', dark: 'horror',
  neon: 'neon', cyberpunk: 'neon', cyber: 'neon', synthwave: 'neon', retro: 'retro',
  pixel: 'retro', classic: 'retro', arcade: 'retro', '8-bit': 'retro', '8bit': 'retro',
  candy: 'candy', sweet: 'candy', colorful: 'candy', rainbow: 'candy',
  winter: 'winter', snow: 'winter', ice: 'winter', frozen: 'winter', christmas: 'winter',
};

export interface ExtractedParams {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  difficulty: number;
  speed: number;
  theme: string;
  title: string;
}

export function extractGameParams(text: string): ExtractedParams {
  const lower = text.toLowerCase();
  const tokens = tokenize(text);

  let primaryColor = '#3b82f6';
  let secondaryColor = '#22c55e';
  let backgroundColor = '#0f172a';
  const foundColors: string[] = [];

  for (const [keyword, hex] of Object.entries(COLOR_PATTERNS)) {
    if (lower.includes(keyword)) {
      foundColors.push(hex);
    }
  }
  if (foundColors.length >= 1) primaryColor = foundColors[0];
  if (foundColors.length >= 2) secondaryColor = foundColors[1];
  if (foundColors.length >= 3) backgroundColor = foundColors[2];

  let difficulty = 0.5;
  for (const token of tokens) {
    if (DIFFICULTY_KEYWORDS[token] !== undefined) {
      difficulty = DIFFICULTY_KEYWORDS[token];
      break;
    }
  }

  let speed = 0.6;
  for (const token of tokens) {
    if (SPEED_KEYWORDS[token] !== undefined) {
      speed = SPEED_KEYWORDS[token];
      break;
    }
  }

  let theme = 'default';
  for (const token of tokens) {
    if (THEME_KEYWORDS[token]) {
      theme = THEME_KEYWORDS[token];
      break;
    }
  }

  const themeColors: Record<string, { bg: string; primary: string; secondary: string }> = {
    space: { bg: '#0c0a1e', primary: '#818cf8', secondary: '#c084fc' },
    ocean: { bg: '#0c2d48', primary: '#22d3ee', secondary: '#2dd4bf' },
    nature: { bg: '#14332a', primary: '#4ade80', secondary: '#a3e635' },
    medieval: { bg: '#292524', primary: '#d97706', secondary: '#dc2626' },
    horror: { bg: '#0a0a0a', primary: '#dc2626', secondary: '#7c3aed' },
    neon: { bg: '#0a0a1a', primary: '#39ff14', secondary: '#ff00ff' },
    retro: { bg: '#1a1a2e', primary: '#f59e0b', secondary: '#ef4444' },
    candy: { bg: '#fdf2f8', primary: '#ec4899', secondary: '#8b5cf6' },
    winter: { bg: '#0f172a', primary: '#67e8f9', secondary: '#e0f2fe' },
  };

  if (theme !== 'default' && foundColors.length === 0 && themeColors[theme]) {
    const tc = themeColors[theme];
    backgroundColor = tc.bg;
    primaryColor = tc.primary;
    secondaryColor = tc.secondary;
  }

  const titleWords = text.replace(/[^a-zA-Z0-9\s]/g, '').split(/\s+/).slice(0, 4);
  const title = titleWords.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');

  return { primaryColor, secondaryColor, backgroundColor, difficulty, speed, theme, title };
}
