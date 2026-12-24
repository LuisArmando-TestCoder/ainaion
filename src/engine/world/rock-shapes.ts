/** @central The shape of every rock, as one table of rings around an upright axis: how far out and how high the stone reaches at each ring and bearing. The mesh is drawn from this table and the being stands on this table, so what is seen is what is solid. Mesas, buttes and spires rise in cliffs with slopes of rubble between them, pillars and bluffs of the meadow stand straight up with narrow shelves and uneven heads, a temple rock has a stairway cut round it (stair-rock.ts), meteors and boulders are lumps with sides broken off. ROCK_KINDS holds the size of each kind and CLIFFS how the tall ones are layered. */
import { hurried, type Patient } from '../math/patience.ts';
import type { Vec3 } from '../math/vec3.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';
import { CARVED_STAIR, STAIR_RINGS, stairRockSweep } from './stair-rock.ts';
import { FULL_TURN } from './turns.ts';

export const ROCK_KINDS = {
  mesa: { reach: 19, tall: 25, rings: 44, segments: 96, sinks: 0.8 },
  butte: { reach: 12.5, tall: 34, rings: 44, segments: 72, sinks: 0.8 },
  spire: { reach: 6, tall: 24, rings: 40, segments: 40, sinks: 0.6 },
  pillar: { reach: 6.4, tall: 36, rings: 54, segments: 48, sinks: 1.1 },
  meteor: { reach: 1, tall: 1, rings: 18, segments: 28, sinks: 0 },
  boulder: { reach: 1, tall: 1, rings: 18, segments: 28, sinks: 0 },
  bluff: { reach: 8.2, tall: 34, rings: 50, segments: 64, sinks: 1.1 },
  temple: { reach: 17.4, tall: CARVED_STAIR.tall, rings: STAIR_RINGS, segments: 144, sinks: 0.9 },
} as const;

export type RockKind = keyof typeof ROCK_KINDS;
export const ROCK_NAMES = Object.keys(ROCK_KINDS) as readonly RockKind[];
export const ROCK_VARIANTS = 3;

interface Band {
  readonly rises: number;
  readonly from: number;
  readonly to: number;
}

export const CLIFFS: Readonly<Record<'mesa' | 'butte' | 'spire' | 'pillar' | 'bluff', readonly Band[]>> = {
  mesa: [
    { rises: 0.2, from: 1, to: 0.86 },
    { rises: 0.17, from: 0.84, to: 0.83 },
    { rises: 0.07, from: 0.83, to: 0.77 },
    { rises: 0.24, from: 0.75, to: 0.735 },
    { rises: 0.05, from: 0.73, to: 0.67 },
    { rises: 0.17, from: 0.66, to: 0.65 },
    { rises: 0.07, from: 0.69, to: 0.68 },
    { rises: 0.03, from: 0.67, to: 0.55 },
  ],
  butte: [
    { rises: 0.26, from: 1, to: 0.66 },
    { rises: 0.08, from: 0.62, to: 0.6 },
    { rises: 0.06, from: 0.59, to: 0.52 },
    { rises: 0.38, from: 0.48, to: 0.44 },
    { rises: 0.05, from: 0.43, to: 0.4 },
    { rises: 0.12, from: 0.37, to: 0.36 },
    { rises: 0.03, from: 0.41, to: 0.4 },
    { rises: 0.02, from: 0.38, to: 0.28 },
  ],
  spire: [
    { rises: 0.13, from: 1, to: 0.6 },
    { rises: 0.17, from: 0.5, to: 0.42 },
    { rises: 0.05, from: 0.47, to: 0.46 },
    { rises: 0.2, from: 0.38, to: 0.31 },
    { rises: 0.05, from: 0.39, to: 0.37 },
    { rises: 0.2, from: 0.28, to: 0.22 },
    { rises: 0.12, from: 0.36, to: 0.33 },
    { rises: 0.08, from: 0.26, to: 0.1 },
  ],
  pillar: [
    { rises: 0.05, from: 1, to: 0.86 },
    { rises: 0.17, from: 0.8, to: 0.74 },
    { rises: 0.02, from: 0.76, to: 0.68 },
    { rises: 0.21, from: 0.66, to: 0.63 },
    { rises: 0.015, from: 0.68, to: 0.6 },
    { rises: 0.2, from: 0.58, to: 0.57 },
    { rises: 0.02, from: 0.62, to: 0.55 },
    { rises: 0.17, from: 0.54, to: 0.51 },
    { rises: 0.03, from: 0.56, to: 0.46 },
    { rises: 0.085, from: 0.48, to: 0.45 },
    { rises: 0.03, from: 0.43, to: 0.3 },
  ],
  bluff: [
    { rises: 0.06, from: 1, to: 0.9 },
    { rises: 0.24, from: 0.86, to: 0.83 },
    { rises: 0.02, from: 0.85, to: 0.76 },
    { rises: 0.26, from: 0.75, to: 0.72 },
    { rises: 0.02, from: 0.75, to: 0.66 },
    { rises: 0.21, from: 0.64, to: 0.61 },
    { rises: 0.03, from: 0.62, to: 0.46 },
    { rises: 0.12, from: 0.45, to: 0.41 },
    { rises: 0.04, from: 0.39, to: 0.26 },
  ],
};

export const OUTLINES = {
  mesa: { lobes: 1.1, deep: 0.36, buttresses: 4.2, buttressDeep: 0.16, flutes: 9, fluteDeep: 0.04, leans: 0, turns: 0.15, ragged: 0, uneven: 0, unevenAcross: 1 },
  butte: { lobes: 0.8, deep: 0.2, buttresses: 3.4, buttressDeep: 0.12, flutes: 10, fluteDeep: 0.035, leans: 0.02, turns: 0.15, ragged: 0, uneven: 0, unevenAcross: 1 },
  spire: { lobes: 0.7, deep: 0.18, buttresses: 2.2, buttressDeep: 0.1, flutes: 6, fluteDeep: 0.04, leans: 0.1, turns: 0.7, ragged: 0, uneven: 0, unevenAcross: 1 },
  pillar: { lobes: 0.9, deep: 0.26, buttresses: 2.4, buttressDeep: 0.2, flutes: 6, fluteDeep: 0.09, leans: 0.05, turns: 0.12, ragged: 0.05, uneven: 0.12, unevenAcross: 1.2 },
  bluff: { lobes: 1.2, deep: 0.34, buttresses: 3.2, buttressDeep: 0.3, flutes: 8, fluteDeep: 0.08, leans: 0.04, turns: 0.1, ragged: 0.045, uneven: 0.42, unevenAcross: 2.1 },
} as const;

export const LUMPS = {
  meteor: { flat: 0.78, swells: 0.3, dents: 0.13, dentsAcross: 3.1, broken: 6, keeps: 0.8 },
  boulder: { flat: 0.72, swells: 0.24, dents: 0.05, dentsAcross: 4.5, broken: 13, keeps: 0.74 },
  lowestTurn: 0.17,
} as const;

export interface RockModel {
  readonly kind: RockKind;
  readonly variant: number;
  readonly rings: number;
  readonly segments: number;
  readonly out: Float32Array;
  readonly rise: Float32Array;
  readonly widest: number;
  readonly top: number;
}

const SHAPE_SALT = 210;
const unitOf = (hash: number): number => (hash >>> 8) / 0x1000000;
const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

type Point = readonly [out: number, rise: number];
type Sweep = (ringShare: number, angle: number) => Point;

function levelsOf(bands: readonly Band[], count: number): readonly Point[] {
  const corners: Point[] = [];
  let risen = 0;
  for (const band of bands) {
    corners.push([band.from, risen], [band.to, risen + band.rises]);
    risen += band.rises;
  }
  const between = corners.slice(1).map(([out, rise], index) => Math.hypot(out - corners[index]![0], rise - corners[index]![1]));
  const spare = count - corners.length;
  const whole = between.reduce((sum, length) => sum + length, 0);
  const extra = between.map((length) => Math.floor((spare * length) / whole));
  return corners.flatMap((corner, index): readonly Point[] => {
    const next = corners[index + 1];
    if (!next) return [corner];
    const steps = extra[index]! + 1;
    return Array.from({ length: steps }, (_, step): Point => [mix(corner[0], next[0], step / steps), mix(corner[1], next[1], step / steps)]);
  });
}

function cliffSweep(kind: keyof typeof OUTLINES, salt: number): { readonly sweep: Sweep; readonly rings: number } {
  const look = OUTLINES[kind];
  const { reach, tall, rings } = ROCK_KINDS[kind];
  const levels = levelsOf(CLIFFS[kind], rings - 1);
  const around = (angle: number, across: number, up: number, layer: number): number => 0.5 + 0.5 * gradientNoise3(Math.cos(angle) * across, up, Math.sin(angle) * across, salt + layer) * 1.6;
  const leanToward = unitOf(hash3(salt, 1, 0, SHAPE_SALT)) * FULL_TURN;
  const sweep: Sweep = (ringShare, angle) => {
    const index = Math.round(ringShare * levels.length);
    if (index >= levels.length) return [0, tall * levels.at(-1)![1] + 0.4];
    const [width, height] = levels[index]!;
    const twisted = angle + look.turns * height;
    const lobes = around(twisted, look.lobes, height * look.turns, 0);
    const buttresses = Math.abs(around(twisted, look.buttresses, height * 0.8, 1) * 2 - 1);
    const flutes = around(angle, look.flutes, height * 1.5, 2);
    const ragged = look.ragged * (gradientNoise3(Math.cos(angle) * 5, height * 11, Math.sin(angle) * 5, salt + 3) - 0.3);
    const kept = 1 - look.deep * lobes - look.buttressDeep * (1 - buttresses) * smoothstep(0, 0.2, height) - look.fluteDeep * flutes;
    const lean = look.leans * height * Math.cos(angle - leanToward) * smoothstep(1, 0.3, width);
    const crown = 1 - look.uneven * around(angle, look.unevenAcross, 3, 4) * smoothstep(0.45, 1, height) * smoothstep(0.05, 0.3, width);
    return [reach * Math.max(0.01, width * Math.min(1, kept) + (ragged + lean) * width), tall * (height * crown + ragged * 0.35 * smoothstep(0, 0.2, height))];
  };
  return { sweep, rings: levels.length + 1 };
}

function lumpSweep(kind: 'meteor' | 'boulder', salt: number): { readonly sweep: Sweep; readonly rings: number } {
  const look = LUMPS[kind];
  const sides = Array.from({ length: look.broken }, (_, index): Vec3 => {
    const [turn, height] = [unitOf(hash3(salt, index, 0, SHAPE_SALT + 1)) * FULL_TURN, unitOf(hash3(salt, index, 1, SHAPE_SALT + 1)) * 1.7 - 0.7];
    const flat = Math.sqrt(1 - height * height);
    return [Math.cos(turn) * flat, height, Math.sin(turn) * flat];
  });
  const radiusToward = ([x, y, z]: Vec3): number => {
    const swell = 1 - look.swells * (0.5 + gradientNoise3(x * 1.3, y * 1.3, z * 1.3, salt));
    const dent = Math.max(0, gradientNoise3(x * look.dentsAcross, y * look.dentsAcross, z * look.dentsAcross, salt + 1)) * look.dents * 2;
    const broken = Math.min(...sides.map((side) => look.keeps / Math.max(1e-3, side[0] * x + side[1] * y + side[2] * z)).filter((reach) => reach > 0), Infinity);
    return Math.min(swell, broken) - dent;
  };
  const sweep: Sweep = (ringShare, angle) => {
    const climb = Math.PI * mix(LUMPS.lowestTurn, 1, ringShare) - Math.PI / 2;
    const flat = ringShare >= 1 ? 0 : Math.cos(climb);
    const direction: Vec3 = [Math.cos(angle) * flat, Math.sin(climb), Math.sin(angle) * flat];
    const reach = radiusToward(direction);
    return [flat * reach, direction[1] * reach * look.flat];
  };
  return { sweep, rings: ROCK_KINDS[kind].rings };
}

function sweepOf(kind: RockKind, salt: number): { readonly sweep: Sweep; readonly rings: number } {
  if (kind === 'temple') return stairRockSweep(salt);
  return kind === 'meteor' || kind === 'boulder' ? lumpSweep(kind, salt) : cliffSweep(kind, salt);
}

export function rockModel(kind: RockKind, variant: number, seed: number): RockModel {
  const salt = hash3(ROCK_NAMES.indexOf(kind), variant, 0, seed + SHAPE_SALT) & 0xfffff;
  const { sweep, rings } = sweepOf(kind, salt);
  const { segments } = ROCK_KINDS[kind];
  const [out, rise] = [new Float32Array(rings * segments), new Float32Array(rings * segments)];
  for (let ring = 0; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const [reached, risen] = sweep(ring / (rings - 1), (segment / segments) * FULL_TURN);
      out[ring * segments + segment] = reached;
      rise[ring * segments + segment] = risen;
    }
  }
  return { kind, variant, rings, segments, out, rise, widest: Math.max(...out), top: Math.max(...rise) };
}

export const rockModels = (seed: number): readonly RockModel[] => hurried(rockModelsPatiently(seed));

export function* rockModelsPatiently(seed: number): Patient<readonly RockModel[]> {
  const models: RockModel[] = [];
  for (const kind of ROCK_NAMES) {
    for (let variant = 0; variant < ROCK_VARIANTS; variant++) {
      models.push(rockModel(kind, variant, seed));
      yield;
    }
  }
  return models;
}

export const NO_ROCK = -Infinity;

export function rockTopAt({ rings, segments, out, rise, widest }: RockModel, ahead: number, aside: number, spreads = 0): number {
  const foot = Math.sqrt(ahead * ahead + aside * aside);
  if (foot >= widest) return NO_ROCK;
  const turn = ((Math.atan2(aside, ahead) / FULL_TURN + 1) % 1) * segments;
  const [first, share] = [Math.floor(turn) % segments, turn - Math.floor(turn)];
  const second = (first + 1) % segments;
  const read = (table: Float32Array, ring: number): number => mix(table[ring * segments + first]!, table[ring * segments + second]!, share);
  for (let ring = rings - 2; ring >= 0; ring--) {
    const [reached, risen] = [read(out, ring), read(rise, ring)];
    const away = foot * (1 + risen * spreads);
    if (reached < away) continue;
    const inner = read(out, ring + 1);
    return mix(read(rise, ring + 1), risen, reached === inner ? 0 : Math.max(0, away - inner) / (reached - inner));
  }
  return NO_ROCK;
}
