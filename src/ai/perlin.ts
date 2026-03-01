/**
 * Perlin noise implementation for procedural content generation.
 * Used to generate terrain, enemy spawn patterns, and level layouts.
 */

const PERM = new Uint8Array(512);
const GRAD3 = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

export function seedPerlin(seed: number) {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    seed = (seed * 16807 + 0) % 2147483647;
    const j = seed % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}

seedPerlin(Date.now());

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + t * (b - a);
}

function dot3(g: number[], x: number, y: number, z: number): number {
  return g[0] * x + g[1] * y + g[2] * z;
}

export function noise3D(x: number, y: number, z: number): number {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  const Z = Math.floor(z) & 255;
  x -= Math.floor(x);
  y -= Math.floor(y);
  z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z;
  const B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  return lerp(
    lerp(lerp(dot3(GRAD3[PERM[AA] % 12], x, y, z), dot3(GRAD3[PERM[BA] % 12], x - 1, y, z), u),
      lerp(dot3(GRAD3[PERM[AB] % 12], x, y - 1, z), dot3(GRAD3[PERM[BB] % 12], x - 1, y - 1, z), u), v),
    lerp(lerp(dot3(GRAD3[PERM[AA + 1] % 12], x, y, z - 1), dot3(GRAD3[PERM[BA + 1] % 12], x - 1, y, z - 1), u),
      lerp(dot3(GRAD3[PERM[AB + 1] % 12], x, y - 1, z - 1), dot3(GRAD3[PERM[BB + 1] % 12], x - 1, y - 1, z - 1), u), v), w);
}

export function noise2D(x: number, y: number): number {
  return noise3D(x, y, 0);
}

export function octaveNoise(x: number, y: number, octaves: number, persistence = 0.5, lacunarity = 2): number {
  let total = 0, amplitude = 1, frequency = 1, maxVal = 0;
  for (let i = 0; i < octaves; i++) {
    total += noise2D(x * frequency, y * frequency) * amplitude;
    maxVal += amplitude;
    amplitude *= persistence;
    frequency *= lacunarity;
  }
  return total / maxVal;
}

export function generateTerrain(_width: number, segments: number, baseY: number, amplitude: number, seed: number): number[] {
  seedPerlin(seed);
  const heights: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const x = (i / segments) * 8;
    const h = octaveNoise(x, seed * 0.01, 4, 0.5, 2);
    heights.push(baseY + h * amplitude);
  }
  return heights;
}

export function generateSpawnPoints(
  width: number, height: number, count: number, minDist: number, seed: number
): { x: number; y: number; weight: number }[] {
  seedPerlin(seed);
  const points: { x: number; y: number; weight: number }[] = [];
  let attempts = 0;
  while (points.length < count && attempts < count * 20) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const noiseVal = (noise2D(x * 0.01, y * 0.01) + 1) / 2;
    if (noiseVal > 0.3) {
      const tooClose = points.some(p => Math.hypot(p.x - x, p.y - y) < minDist);
      if (!tooClose) {
        points.push({ x, y, weight: noiseVal });
      }
    }
    attempts++;
  }
  return points;
}
