import { TERRAIN } from './terrain-params.ts';

const D = Math.SQRT1_2;
const GRADIENTS = [1, 0, -1, 0, 0, 1, 0, -1, D, D, -D, D, D, -D, -D, -D] as const;

export function hash2(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 0x8da6b343) ^ Math.imul(iy, 0xd8163841) ^ Math.imul(seed, 0xcb1ab31f)) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function corner(cx: number, cy: number, dx: number, dy: number, seed: number): number {
  const k = (hash2(cx, cy, seed) & 7) * 2;
  return GRADIENTS[k]! * dx + GRADIENTS[k + 1]! * dy;
}

export function gradientNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const a = corner(ix, iy, fx, fy, seed);
  const b = corner(ix + 1, iy, fx - 1, fy, seed);
  const c = corner(ix, iy + 1, fx, fy - 1, seed);
  const d = corner(ix + 1, iy + 1, fx - 1, fy - 1, seed);
  const u = fade(fx);
  return mix(mix(a, b, u), mix(c, d, u), fade(fy));
}

export function fbm(x: number, y: number, seed: number, octaves: number): number {
  let sum = 0;
  let amplitude = 1;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave++) {
    sum += amplitude * gradientNoise(x * frequency, y * frequency, seed + octave);
    amplitude *= 0.5;
    frequency *= 2;
  }
  return sum;
}

function ridge(x: number, y: number, seed: number): number {
  const crest = Math.max(1 - Math.abs(gradientNoise(x, y, seed)) * TERRAIN.ridgeSharpness, 0);
  return crest ** TERRAIN.ridgeExponent;
}

export function height(x: number, z: number, seed: number): number {
  const t = TERRAIN;
  const wx = x + t.warpAmplitude * gradientNoise(x * t.warpFrequency + 5.2, z * t.warpFrequency + 1.3, seed);
  const wz = z + t.warpAmplitude * gradientNoise(x * t.warpFrequency + 1.7, z * t.warpFrequency + 9.2, seed + 1);
  const along = (wx * t.windX + wz * t.windZ) * t.duneFrequency;
  const across = ((wz * t.windX - wx * t.windZ) * t.duneFrequency) / t.duneStretch;
  const dunes = ridge(along, across, seed + 2) + t.duneDetailWeight * ridge(along * 2.1 + 3.1, across * 2.1 - 1.7, seed + 3);
  const swells = fbm(x * t.swellFrequency, z * t.swellFrequency, seed + 4, t.swellOctaves);
  return t.duneAmplitude * dunes + t.swellAmplitude * swells;
}
