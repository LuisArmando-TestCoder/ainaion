import { TERRAIN } from './terrain-params.ts';

const GRADIENTS = [
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0,
  1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1,
  0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
  1, 1, 0, -1, 1, 0, 0, -1, 1, 0, -1, -1,
] as const;

export function hash3(ix: number, iy: number, iz: number, seed: number): number {
  let h = (Math.imul(ix, 0x8da6b343) ^ Math.imul(iy, 0xd8163841) ^ Math.imul(iz, 0xcb1ab31f) ^ Math.imul(seed, 0x165667b1)) >>> 0;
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

function corner(cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, seed: number): number {
  const k = (hash3(cx, cy, cz, seed) & 15) * 3;
  return GRADIENTS[k]! * dx + GRADIENTS[k + 1]! * dy + GRADIENTS[k + 2]! * dz;
}

export function gradientNoise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const u = fade(fx);
  const v = fade(fy);
  const w = fade(fz);
  const x00 = mix(corner(ix, iy, iz, fx, fy, fz, seed), corner(ix + 1, iy, iz, fx - 1, fy, fz, seed), u);
  const x10 = mix(corner(ix, iy + 1, iz, fx, fy - 1, fz, seed), corner(ix + 1, iy + 1, iz, fx - 1, fy - 1, fz, seed), u);
  const x01 = mix(corner(ix, iy, iz + 1, fx, fy, fz - 1, seed), corner(ix + 1, iy, iz + 1, fx - 1, fy, fz - 1, seed), u);
  const x11 = mix(corner(ix, iy + 1, iz + 1, fx, fy - 1, fz - 1, seed), corner(ix + 1, iy + 1, iz + 1, fx - 1, fy - 1, fz - 1, seed), u);
  return mix(mix(x00, x10, v), mix(x01, x11, v), w);
}

export function fbm3(x: number, y: number, z: number, seed: number, octaves: number): number {
  let sum = 0;
  let amplitude = 1;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave++) {
    sum += amplitude * gradientNoise3(x * frequency, y * frequency, z * frequency, seed + octave);
    amplitude *= 0.5;
    frequency *= 2;
  }
  return sum;
}

function ridge(x: number, y: number, z: number, seed: number): number {
  const crest = Math.max(1 - Math.abs(gradientNoise3(x, y, z, seed)) * TERRAIN.ridgeSharpness, 0);
  return crest ** TERRAIN.ridgeExponent;
}

export function surfaceHeight(x: number, y: number, z: number, seed: number): number {
  const t = TERRAIN;
  const wf = t.warpFrequency;
  const px = x + t.warpAmplitude * gradientNoise3(x * wf + 5.2, y * wf + 1.3, z * wf + 7.7, seed);
  const py = y + t.warpAmplitude * gradientNoise3(x * wf + 1.7, y * wf + 9.2, z * wf + 3.1, seed + 1);
  const pz = z + t.warpAmplitude * gradientNoise3(x * wf + 8.3, y * wf + 2.8, z * wf + 4.4, seed + 2);
  const along = (px * t.windX + py * t.windY + pz * t.windZ) * t.duneFrequency * (1 - 1 / t.duneStretch);
  const qx = (px * t.duneFrequency) / t.duneStretch + t.windX * along;
  const qy = (py * t.duneFrequency) / t.duneStretch + t.windY * along;
  const qz = (pz * t.duneFrequency) / t.duneStretch + t.windZ * along;
  const dunes = ridge(qx, qy, qz, seed + 3) + t.duneDetailWeight * ridge(qx * 2.1 + 3.1, qy * 2.1 - 1.7, qz * 2.1 + 0.4, seed + 4);
  const swells = fbm3(x * t.swellFrequency, y * t.swellFrequency, z * t.swellFrequency, seed + 5, t.swellOctaves);
  return t.baseHeight + t.duneAmplitude * dunes + t.swellAmplitude * swells;
}
