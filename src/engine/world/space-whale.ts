/** @central Space whales: shining giants that swim slow rings around the planet, above the clouds and below the moon. WHALES lists each one's path and size; `whaleAt` gives where it is, which way it heads and which way its back points. SPACE_WHALE_PARTS is the stand-in body, built from lofts one whale long with its nose towards +z; a modelled whale in the same frame can take its place without touching the paths or the light. */
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { along, type Loft, type Ring } from './loft.ts';
import { FIRST_HOME, SKY_FRAME } from './sky.ts';

export const SPACE_WHALE = {
  strokeSeconds: 9,
  tailSweep: 0.17,
  bendsPerLength: 5.2,
  finSweep: 0.32,
  risesMetres: 8,
  wandersRadians: 0.09,
  banks: 0.35,
  pulseSeconds: 13,
  starsPerLength: 46,
  starShare: 0.5,
  starLight: 9,
} as const;

export const NEBULA = {
  steps: 26,
  lightSteps: 3,
  density: 26,
  glow: 3.7,
  starGlow: 0.0042,
  sunScatter: 0.5,
  forward: 0.55,
  saturnShine: 0.16,
  holeShine: 0.5,
  drift: 0.012,
  least: [-0.4, -0.26, -1.26],
  most: [0.4, 0.46, 0.66],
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

export interface Whale {
  readonly lengthMetres: number;
  readonly altitude: number;
  readonly lapSeconds: number;
  readonly startsAt: number;
  readonly courseDegrees: number;
  readonly aside: number;
  readonly tint: number;
}

export const WHALES: readonly Whale[] = [
  { lengthMetres: 150, altitude: 570, lapSeconds: 780, startsAt: 0.02, courseDegrees: 20, aside: 0.12, tint: 0 },
  { lengthMetres: 52, altitude: 604, lapSeconds: 780, startsAt: -0.012, courseDegrees: 20, aside: 0.2, tint: 0.25 },
  { lengthMetres: 120, altitude: 650, lapSeconds: 960, startsAt: 0.42, courseDegrees: 112, aside: -0.18, tint: 0.6 },
  { lengthMetres: 84, altitude: 700, lapSeconds: 870, startsAt: 0.7, courseDegrees: 66, aside: 0.05, tint: 1 },
];

export const WHALE_FLOATS = 12;

export interface WhalePose {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly back: Vec3;
}

const TAU = 2 * Math.PI;
const sideOfHome = normalize(cross(SKY_FRAME.axis, FIRST_HOME));
const aheadOfHome = cross(FIRST_HOME, sideOfHome);

function placeOf(whale: Whale, seconds: number): Vec3 {
  const course = (whale.courseDegrees * Math.PI) / 180;
  const onward = add(scale(sideOfHome, Math.cos(course)), scale(aheadOfHome, Math.sin(course)));
  const across = cross(FIRST_HOME, onward);
  const lap = TAU * (whale.startsAt + seconds / whale.lapSeconds);
  const aside = whale.aside + SPACE_WHALE.wandersRadians * Math.sin(3 * lap + whale.tint * 5);
  const direction = normalize(add(add(scale(FIRST_HOME, Math.cos(lap)), scale(onward, Math.sin(lap))), scale(across, aside)));
  return scale(direction, whale.altitude + SPACE_WHALE.risesMetres * Math.sin(4 * lap + whale.tint * 9));
}

export function whaleAt(whale: Whale, seconds: number): WhalePose {
  const [before, at, after] = [placeOf(whale, seconds - 1), placeOf(whale, seconds), placeOf(whale, seconds + 1)];
  const heading = normalize(sub(after, before));
  const turning = sub(sub(after, at), sub(at, before));
  const up = normalize(at);
  const side = normalize(cross(up, heading));
  const back = add(cross(heading, side), scale(side, SPACE_WHALE.banks * Math.max(-1, Math.min(1, dot(turning, side) * 20))));
  return { at, heading, back: normalize(sub(back, scale(heading, dot(back, heading)))) };
}

export function packWhales(seconds: number, eye: Vec3, target: Float32Array): number {
  const shown = WHALES.map((whale, index) => ({ whale, index, pose: whaleAt(whale, seconds) })).sort((a, b) => distanceBetween(b.pose.at, eye) - distanceBetween(a.pose.at, eye));
  shown.forEach(({ whale, index, pose: { at, heading, back } }, slot) => {
    target.set([...at, whale.lengthMetres, ...heading, index * 0.37, ...back, whale.tint], slot * WHALE_FLOATS);
  });
  return WHALES.length;
}

export const WHALE_LIMBS = ['body', 'fin', 'fluke', 'ridge'] as const;
export type WhaleLimb = (typeof WHALE_LIMBS)[number];

export interface WhalePart {
  readonly limb: WhaleLimb;
  readonly shape: Loft;
}

type Girth = readonly [z: number, wide: number, tall: number, height: number];

const GIRTHS: readonly Girth[] = [
  [0.5, 0.012, 0.008, -0.012],
  [0.485, 0.036, 0.022, -0.012],
  [0.44, 0.062, 0.044, -0.01],
  [0.36, 0.084, 0.072, -0.006],
  [0.22, 0.1, 0.098, 0],
  [0.06, 0.104, 0.108, 0.002],
  [-0.1, 0.088, 0.096, 0.004],
  [-0.24, 0.06, 0.07, 0.008],
  [-0.36, 0.032, 0.045, 0.008],
  [-0.45, 0.014, 0.024, 0.004],
  [-0.49, 0.006, 0.01, 0],
];
const RINGS_BETWEEN = 4;
const BODY_SIDES = 28;

function eased(points: readonly Girth[], index: number, share: number): Girth {
  const [a, b, c, d] = [-1, 0, 1, 2].map((step) => points[Math.max(0, Math.min(points.length - 1, index + step))]!) as [Girth, Girth, Girth, Girth];
  const at = (axis: 0 | 1 | 2 | 3): number => {
    const [p, q, r, s] = [a[axis], b[axis], c[axis], d[axis]];
    return q + 0.5 * share * (r - p + share * (2 * p - 5 * q + 4 * r - s + share * (3 * (q - r) + s - p)));
  };
  return [at(0), at(1), at(2), at(3)];
}

function bodyLoft(): Loft {
  const girths = GIRTHS.slice(0, -1).flatMap((_, index) => Array.from({ length: RINGS_BETWEEN }, (_, step) => eased(GIRTHS, index, step / RINGS_BETWEEN)));
  const rings = [...girths, GIRTHS[GIRTHS.length - 1]!].map(([z, wide, tall, height]): Ring => ({ at: [0, height, z], wide: [wide, 0, 0], tall: [0, tall, 0] }));
  const shut = (ring: Ring): Ring => ({ ...ring, wide: [0, 0, 0], tall: [0, 0, 0] });
  return { rings: [shut(rings[0]!), ...rings, shut(rings[rings.length - 1]!)], sides: BODY_SIDES };
}

type Blade = readonly [x: number, y: number, z: number, wide: number, thick: number];
const blade = (side: 1 | -1, stations: readonly Blade[]): Loft => along(stations.map(([x, y, z, wide, tall]) => ({ at: [x * side, y, z] as const, wide, tall })), 14);

const FIN: readonly Blade[] = [[0.07, -0.045, 0.2, 0.03, 0.014], [0.12, -0.06, 0.18, 0.04, 0.011], [0.18, -0.078, 0.13, 0.036, 0.008], [0.24, -0.092, 0.06, 0.026, 0.006], [0.285, -0.1, -0.015, 0.01, 0.003]];
const FLUKE: readonly Blade[] = [[0, 0.004, -0.465, 0.034, 0.009], [0.045, 0.004, -0.475, 0.04, 0.008], [0.1, 0.004, -0.5, 0.032, 0.006], [0.15, 0.004, -0.535, 0.018, 0.004], [0.18, 0.004, -0.565, 0.005, 0.002]];

export const SPACE_WHALE_PARTS: readonly WhalePart[] = [
  { limb: 'body', shape: bodyLoft() },
  ...([1, -1] as const).flatMap((side): readonly WhalePart[] => [{ limb: 'fin', shape: blade(side, FIN) }, { limb: 'fluke', shape: blade(side, FLUKE) }]),
  { limb: 'ridge', shape: along([[0.082, -0.1, 0.04], [0.108, -0.122, 0.024], [0.126, -0.152, 0.005]].map(([y, z, wide]) => ({ at: [0, y!, z!] as const, wide: wide!, tall: 0.006 })), 10, [1, 0, 0]) },
];
