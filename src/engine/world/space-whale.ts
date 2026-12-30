/** @central Space whales: shining giants that swim slow rings around the planet, above the clouds and below the moon. WHALES lists each one's ring and size; a living whale of whale-herd.ts brings its own way of swimming in `swims`; `whaleAt` gives where it is, which way it heads and which way its back points. The body is a model read by whale-rig.ts and swum by whale-swim.ts, one whale long to a unit with its nose towards +z. */
import type { Throe } from '../math/throe.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { FIRST_HOME, SKY_FRAME } from './sky.ts';

export const SPACE_WHALE = {
  risesMetres: 8,
  wandersRadians: 0.09,
  banks: 0.35,
  pulseSeconds: 13,
  starsPerLength: 46,
  starShare: 0.5,
  starLight: 5,
  shineFrom: 0.02,
  shineFull: 0.3,
  shine: 4.5,
  ownLight: 0.34,
} as const;

export const WHALE_SURFACE = {
  pleats: { middle: [0, 0.008], radius: 0.1, reaches: [1.2, 1.75], ragged: 0.5, from: [-0.24, -0.06], until: [0.44, 0.485] },
  pleatShine: 0.42,
  webShine: 0.5,
  webEnds: [0.003, 0.016],
  shinesWhere: [0.36, 0.62],
  rimWide: 0.005,
  rimCrumbs: 0.22,
  rimShine: 0.9,
  heart: { from: [0.004, 0.013], ragged: 0.007, pale: [0.42, 0.4, 0.66], share: 0.6, below: [-0.15, 0.35] },
} as const;

export const NEBULA = {
  steps: 26,
  lightSteps: 3,
  density: 26,
  glow: 2.7,
  starGlow: 0.0042,
  sunScatter: 0.5,
  forward: 0.55,
  saturnShine: 0.16,
  holeShine: 0.5,
  drift: 0.012,
  stirredGlow: 0.4,
  stirredGas: 0.5,
  least: [-0.48, -0.5, -1.24],
  most: [0.48, 0.46, 0.68],
} as const;

export interface EmbeddedStar {
  readonly at: Vec3;
  readonly bright: number;
  readonly warm: number;
}

export const NEBULA_STARS: readonly EmbeddedStar[] = [
  { at: [0.02, 0.1, -0.3], bright: 1, warm: 1 },
  { at: [-0.05, 0.2, -0.02], bright: 0.4, warm: 0.6 },
  { at: [0.06, 0.13, 0.2], bright: 0.3, warm: 0.2 },
  { at: [-0.04, 0.04, -0.72], bright: 0.4, warm: 0.9 },
];

export const TWILIGHT_SHINE = {
  wakes: [-0.32, -0.06],
  sleeps: [0.36, 0.6],
  glow: 9,
  clears: 0.72,
  bands: 1.05,
  bendsLight: 0.4,
  neon: 2.5,
  tint: [1, 0.78, 1.15],
  sparks: 80,
  sparkLives: [4, 9],
  sparkLight: 24,
  sparkCore: 0.0014,
  smallest: 0.25,
  spikeLength: 0.03,
  spikeThin: 0.0003,
  ringRadius: 0.013,
  ringThin: 0.0011,
  ringShare: 0.03,
  dispersion: 0.24,
} as const;

export interface NebulaSpark {
  readonly at: Vec3;
  readonly size: number;
  readonly hue: number;
}

const GOLDEN = 0.618034;
const shareOf = (index: number, stride: number): number => (index * stride) % 1;

export function sparkAt(born: number): NebulaSpark {
  const back = shareOf(born + 0.5, GOLDEN);
  const around = 2 * Math.PI * shareOf(born, 0.754878);
  const out = Math.sqrt(shareOf(born + 0.5, 0.569840)) * (1 - 0.45 * back);
  return {
    at: [0.15 * out * Math.cos(around), 0.13 - 0.1 * back + 0.13 * out * Math.sin(around), 0.22 - 1.24 * back],
    size: TWILIGHT_SHINE.smallest + (1 - TWILIGHT_SHINE.smallest) * shareOf(born, 0.324718) ** 3,
    hue: shareOf(born, 0.41),
  };
}

export interface LitSpark extends NebulaSpark {
  readonly glow: number;
}

export function litSparks(seconds: number): readonly LitSpark[] {
  const [shortest, longest] = TWILIGHT_SHINE.sparkLives;
  return Array.from({ length: TWILIGHT_SHINE.sparks }, (_, index) => {
    const lives = seconds / (shortest + (longest - shortest) * shareOf(index, 0.569840)) + shareOf(index, GOLDEN);
    const life = Math.floor(lives);
    return { ...sparkAt(index + TWILIGHT_SHINE.sparks * life), glow: Math.sin(Math.PI * (lives - life)) ** 2 };
  });
}

export const SPARK_FLOATS = 8;

export function packSparks(seconds: number, out: Float32Array): void {
  litSparks(seconds).forEach(({ at, size, hue, glow }, index) => out.set([...at, size, hue, glow], index * SPARK_FLOATS));
}

export interface Whale {
  readonly lengthMetres: number;
  readonly altitude: number;
  readonly lapSeconds: number;
  readonly startsAt: number;
  readonly courseDegrees: number;
  readonly aside: number;
  readonly tint: number;
  readonly swims?: (seconds: number) => Vec3;
  readonly throe?: () => Throe | null;
}

export const WHALES: readonly Whale[] = [
  { lengthMetres: 150, altitude: 559, lapSeconds: 780, startsAt: 0.02, courseDegrees: 20, aside: 0.12, tint: 0 },
  { lengthMetres: 52, altitude: 604, lapSeconds: 780, startsAt: -0.012, courseDegrees: 20, aside: 0.2, tint: 0.25 },
  { lengthMetres: 120, altitude: 637, lapSeconds: 960, startsAt: 0.42, courseDegrees: 112, aside: -0.18, tint: 0.6 },
  { lengthMetres: 84, altitude: 700, lapSeconds: 870, startsAt: 0.7, courseDegrees: 66, aside: 0.05, tint: 1 },
];

export const WHALE_FLOATS = 16;

export interface WhalePose {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly back: Vec3;
}

const TAU = 2 * Math.PI;
const sideOfHome = normalize(cross(SKY_FRAME.axis, FIRST_HOME));
const aheadOfHome = cross(FIRST_HOME, sideOfHome);

export function ringPace(whale: Whale): number {
  return (TAU * whale.altitude) / whale.lapSeconds;
}

function ringPlace(whale: Whale, seconds: number): Vec3 {
  const course = (whale.courseDegrees * Math.PI) / 180;
  const onward = add(scale(sideOfHome, Math.cos(course)), scale(aheadOfHome, Math.sin(course)));
  const across = cross(FIRST_HOME, onward);
  const lap = TAU * (whale.startsAt + seconds / whale.lapSeconds);
  const aside = whale.aside + SPACE_WHALE.wandersRadians * Math.sin(3 * lap + whale.tint * 5);
  const direction = normalize(add(add(scale(FIRST_HOME, Math.cos(lap)), scale(onward, Math.sin(lap))), scale(across, aside)));
  return scale(direction, whale.altitude + SPACE_WHALE.risesMetres * Math.sin(4 * lap + whale.tint * 9));
}

export function whalePlace(whale: Whale, seconds: number): Vec3 {
  return whale.swims ? whale.swims(seconds) : ringPlace(whale, seconds);
}

export function whaleAt(whale: Whale, seconds: number): WhalePose {
  const [before, at, after] = [whalePlace(whale, seconds - 1), whalePlace(whale, seconds), whalePlace(whale, seconds + 1)];
  const heading = normalize(sub(after, before));
  const turning = sub(sub(after, at), sub(at, before));
  const up = normalize(at);
  const side = normalize(cross(up, heading));
  const back = add(cross(heading, side), scale(side, SPACE_WHALE.banks * Math.max(-1, Math.min(1, dot(turning, side) * 20))));
  return { at, heading, back: normalize(sub(back, scale(heading, dot(back, heading)))) };
}

export function farthestFirst(whales: readonly Whale[], seconds: number, eye: Vec3): readonly number[] {
  const away = whales.map((whale) => distanceBetween(whaleAt(whale, seconds).at, eye));
  return whales.map((_, index) => index).sort((a, b) => away[b]! - away[a]!);
}

export function packWhale(whales: readonly Whale[], index: number, seconds: number, target: Float32Array, slot: number): void {
  const whale = whales[index]!;
  const { at, heading, back } = whaleAt(whale, seconds);
  target.set([...at, whale.lengthMetres, ...heading, index * 0.37, ...back, whale.tint, index, 0, 0, 0], slot * WHALE_FLOATS);
}
