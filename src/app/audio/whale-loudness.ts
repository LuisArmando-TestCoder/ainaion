import { distanceBetween, type Vec3 } from '../../engine/math/index.ts';

export const WHALE_LOUDNESS = {
  fullMetres: 80,
  silentMetres: 520,
  farthestTone: 700,
  nearestTone: 5000,
  farthestEcho: 0.75,
  nearestEcho: 0.22,
  knee: 0.26,
  ceiling: 0.32,
} as const;

export interface HeardWhale {
  readonly at: Vec3;
  readonly heardFrom?: Vec3;
  readonly lengthMetres: number;
}

export interface WhaleHearing {
  readonly loudness: number;
  readonly dry: number;
  readonly wet: number;
  readonly toneHertz: number;
}

const smoothstep = (from: number, to: number, value: number): number => {
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

export function metresFromBody(whale: HeardWhale, ears: Vec3): number {
  return Math.max(0, distanceBetween(whale.at, ears) - whale.lengthMetres / 2);
}

export function whaleLoudness(metres: number): number {
  return 1 - smoothstep(WHALE_LOUDNESS.fullMetres, WHALE_LOUDNESS.silentMetres, metres);
}

export function hearWhales(whales: readonly HeardWhale[], ears: Vec3): readonly WhaleHearing[] {
  const alone = whales.map((whale) => whaleLoudness(metresFromBody(whale, ears)));
  const together = Math.sqrt(alone.reduce((sum, loudness) => sum + loudness * loudness, 0));
  const { farthestEcho, nearestEcho, farthestTone, nearestTone } = WHALE_LOUDNESS;
  return alone.map((near) => {
    const loudness = near / Math.max(1, together);
    const echo = farthestEcho + (nearestEcho - farthestEcho) * near;
    return { loudness, dry: loudness * (1 - echo), wet: loudness * echo, toneHertz: farthestTone * (nearestTone / farthestTone) ** near };
  });
}

export function underCeiling(sample: number): number {
  const { knee, ceiling } = WHALE_LOUDNESS;
  const size = Math.abs(sample);
  if (size <= knee) return sample;
  const room = ceiling - knee;
  return Math.sign(sample) * (knee + room * Math.tanh((size - knee) / room));
}

export function ceilingCurve(points: number): Float32Array<ArrayBuffer> {
  return Float32Array.from({ length: points }, (_, index) => underCeiling((2 * index) / (points - 1) - 1));
}
