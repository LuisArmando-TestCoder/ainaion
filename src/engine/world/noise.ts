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

export type NoiseSample = readonly [value: number, dx: number, dy: number, dz: number];

function gradientAt(cx: number, cy: number, cz: number, seed: number): readonly [number, number, number] {
  const k = (hash3(cx, cy, cz, seed) & 15) * 3;
  return [GRADIENTS[k]!, GRADIENTS[k + 1]!, GRADIENTS[k + 2]!];
}

function fadeSlope(t: number): number {
  return 30 * t * t * (t - 1) * (t - 1);
}

export function gradientNoiseDerivative3(x: number, y: number, z: number, seed: number): NoiseSample {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const g = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => gradientAt(ix + (i & 1), iy + ((i >> 1) & 1), iz + ((i >> 2) & 1), seed));
  const v = g.map(([gx, gy, gz], i) => gx * (fx - (i & 1)) + gy * (fy - ((i >> 1) & 1)) + gz * (fz - ((i >> 2) & 1)));
  const [a, b, c, d, e, f, gg, h] = v as [number, number, number, number, number, number, number, number];
  const u = fade(fx);
  const w = fade(fy);
  const t = fade(fz);
  const k1 = b - a;
  const k2 = c - a;
  const k3 = e - a;
  const k4 = a - b - c + d;
  const k5 = a - c - e + gg;
  const k6 = a - b - e + f;
  const k7 = -a + b + c - d + e - f - gg + h;
  const value = a + u * k1 + w * k2 + t * k3 + u * w * k4 + w * t * k5 + t * u * k6 + u * w * t * k7;
  const slope = [fadeSlope(fx), fadeSlope(fy), fadeSlope(fz)] as const;
  const blend = (axis: 0 | 1 | 2): number => {
    const [ga, gb, gc, gd, ge, gf, gg2, gh] = g.map((vector) => vector[axis]) as [number, number, number, number, number, number, number, number];
    return ga + u * (gb - ga) + w * (gc - ga) + t * (ge - ga) + u * w * (ga - gb - gc + gd) + w * t * (ga - gc - ge + gg2) + t * u * (ga - gb - ge + gf) + u * w * t * (-ga + gb + gc - gd + ge - gf - gg2 + gh);
  };
  return [
    value,
    blend(0) + slope[0] * (k1 + w * k4 + t * k6 + w * t * k7),
    blend(1) + slope[1] * (k2 + u * k4 + t * k5 + u * t * k7),
    blend(2) + slope[2] * (k3 + w * k5 + u * k6 + u * w * k7),
  ];
}

export function erodedFbm3(x: number, y: number, z: number, seed: number, octaves: number, erosion: number): number {
  let sum = 0;
  let amplitude = 1;
  let frequency = 1;
  let gx = 0;
  let gy = 0;
  let gz = 0;
  for (let octave = 0; octave < octaves; octave++) {
    const [value, dx, dy, dz] = gradientNoiseDerivative3(x * frequency, y * frequency, z * frequency, seed + octave);
    gx += dx;
    gy += dy;
    gz += dz;
    sum += (amplitude * value) / (1 + erosion * (gx * gx + gy * gy + gz * gz));
    amplitude *= 0.5;
    frequency *= 2;
  }
  return sum;
}

export function smoothMin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

export function smoothMax(a: number, b: number, k: number): number {
  return -smoothMin(-a, -b, k);
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
  return t * t * (3 - 2 * t);
}
