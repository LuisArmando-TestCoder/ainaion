/** @central Every mark large enough to reshape the ground itself, which one can then walk through: the print of a giant's foot and the dent of a hard landing. Each print has its own height, the measure its sole is written in, and may level the slope it lies on. A giant's print is the being's own footprint profile, laid along the pad and the toes of each foot instead of one oval, and as much larger as the giant is. Lengths are shares of the giant's height, measured from the toe bone, x across to the right and z ahead. The CPU and the GPU work a print out from these same tables. */
import { smoothstep } from '../math/smoothstep.ts';
import { cross, dot, scale, sub, type Vec3 } from '../math/vec3.ts';
import { giantGroundWgsl, giantPrintWgsl } from './giant-print.wgsl.ts';

export const GIANT_PRINT = {
  shown: 40,
  floats: 12,
  headerFloats: 20,
  groups: 3,
  reach: 0.07,
  centreBehind: 0.025,
  flatMargin: 1.25,
  depth: 0.0095,
  deepest: 0.017,
  fillSeconds: 160,
  keptSteps: 80,
  fadesOver: 0.2,
  seenWithin: 260,
  gridSide: 44,
  skirt: 0.015,
  gone: 6,
  toesMelt: 0.7,
  grassFlatAt: 0.3,
  grassKept: 0.12,
  levelWithin: 0.8,
  levelUntil: 4.5,
  churnedAt: 0.05,
} as const;

export type SolePart = readonly [fromX: number, fromZ: number, toX: number, toZ: number, fromWidth: number, toWidth: number];

const PAD = 0.0225;
const TOE_ROOT = 0.0115;
const TOE_TIP = 0.0085;
const SPUR = 0.009;
const DENT = 0.0275;
const NOWHERE: SolePart = [1, 1, 1, 1, SPUR, SPUR];

export const GIANT_SOLES: Readonly<Record<'hind left' | 'fore left' | 'hind right' | 'fore right' | 'landing', readonly SolePart[]>> = {
  'hind left': [
    [0.012, -0.037, 0.01, -0.03, PAD, PAD],
    [0.002, -0.022, -0.01, 0.019, TOE_ROOT, TOE_TIP],
    [0.018, -0.022, 0.032, 0.012, TOE_ROOT, TOE_TIP],
    [-0.004, -0.031, -0.035, -0.01, TOE_ROOT, TOE_TIP],
    [0.01, -0.035, 0.01, -0.035, PAD, PAD],
  ],
  'fore left': [
    [0.005, -0.053, 0.004, -0.046, PAD, PAD],
    [-0.008, -0.044, -0.034, -0.01, TOE_ROOT, TOE_TIP],
    [0.002, -0.035, -0.003, 0.005, TOE_ROOT, TOE_TIP],
    [0.015, -0.037, 0.035, -0.011, TOE_ROOT, TOE_TIP],
    [-0.006, -0.061, -0.022, -0.0635, SPUR, SPUR],
  ],
  'hind right': [
    [-0.004, -0.034, -0.004, -0.028, PAD, PAD],
    [-0.013, -0.02, -0.026, 0.019, TOE_ROOT, TOE_TIP],
    [0.005, -0.02, 0.017, 0.02, TOE_ROOT, TOE_TIP],
    [0.008, -0.031, 0.04, -0.005, TOE_ROOT, TOE_TIP],
    [-0.004, -0.031, -0.004, -0.031, PAD, PAD],
  ],
  'fore right': [
    [-0.013, -0.054, -0.014, -0.044, PAD, PAD],
    [-0.027, -0.034, -0.039, 0.005, TOE_ROOT, TOE_TIP],
    [-0.013, -0.032, -0.004, 0.013, TOE_ROOT, TOE_TIP],
    [-0.004, -0.03, 0.019, 0.003, TOE_ROOT, TOE_TIP],
    [0, -0.047, 0.033, -0.024, TOE_ROOT, TOE_TIP],
  ],
  landing: [[0, -0.025, 0, -0.025, DENT, DENT], NOWHERE, NOWHERE, NOWHERE, NOWHERE],
};

export type SoleName = keyof typeof GIANT_SOLES;
export const SOLE_NAMES = Object.keys(GIANT_SOLES) as readonly SoleName[];

export interface GiantPrint {
  readonly at: Vec3;
  readonly forward: Vec3;
  readonly sole: SoleName;
  readonly depth: number;
  readonly rim: number;
  readonly height: number;
  readonly levels?: readonly [across: number, ahead: number];
}

const LEAVES_SLOPE = [0, 0] as const;

function melted(one: number, other: number): number {
  const near = Math.max(0, GIANT_PRINT.toesMelt - Math.abs(one - other)) / GIANT_PRINT.toesMelt;
  return Math.max(0, Math.min(one, other) - near * near * GIANT_PRINT.toesMelt * 0.25);
}

export function soleSquared(sole: SoleName, x: number, z: number): number {
  return GIANT_SOLES[sole].map(([fromX, fromZ, toX, toZ, fromWidth, toWidth]) => {
    const [alongX, alongZ] = [toX - fromX, toZ - fromZ];
    const share = Math.max(0, Math.min(1, ((x - fromX) * alongX + (z - fromZ) * alongZ) / Math.max(alongX * alongX + alongZ * alongZ, 1e-9)));
    const width = fromWidth + (toWidth - fromWidth) * share;
    return ((x - fromX - alongX * share) ** 2 + (z - fromZ - alongZ * share) ** 2) / (width * width);
  }).reduce(melted);
}

export function nearPrint(print: GiantPrint, point: Vec3, share = 1): boolean {
  const away = sub(point, print.at);
  const lift = dot(away, print.at);
  const reach = (GIANT_PRINT.reach * share + GIANT_PRINT.centreBehind) * print.height * GIANT_PRINT.flatMargin;
  return dot(away, away) - (lift * lift) / dot(print.at, print.at) <= reach * reach;
}

export const levelledShare = (squared: number): number => 1 - smoothstep(GIANT_PRINT.levelWithin, GIANT_PRINT.levelUntil, squared);

export function pressedBy(print: GiantPrint, point: Vec3): number {
  if (!nearPrint(print, point)) return 0;
  const away = scale(sub(point, print.at), 1 / print.height);
  const ahead = dot(away, print.forward);
  const across = dot(away, cross(print.forward, scale(print.at, 1 / Math.hypot(...print.at))));
  if (across * across + (ahead + GIANT_PRINT.centreBehind) ** 2 > GIANT_PRINT.reach ** 2) return 0;
  const squared = soleSquared(print.sole, across, ahead);
  if (squared > GIANT_PRINT.gone) return 0;
  const change = -print.depth * (1 - squared) * Math.exp(-squared);
  const [levelsAcross, levelsAhead] = print.levels ?? LEAVES_SLOPE;
  const levelled = (levelsAcross * across + levelsAhead * (ahead + GIANT_PRINT.centreBehind)) * print.height * levelledShare(squared);
  return (change > 0 ? change * print.rim : change) - levelled;
}

export function pressedByAll(prints: readonly GiantPrint[], point: Vec3): number {
  const changes = prints.map((print) => pressedBy(print, point));
  return Math.min(0, ...changes) + Math.max(0, ...changes);
}

export const GIANT_PRINT_FLOATS = GIANT_PRINT.headerFloats + GIANT_PRINT.shown * GIANT_PRINT.floats;

function boundsOf(prints: readonly GiantPrint[]): readonly [number, number, number, number] {
  if (prints.length === 0) return [0, 0, 0, 0];
  const middle = [0, 1, 2].map((axis) => (Math.min(...prints.map(({ at }) => at[axis]!)) + Math.max(...prints.map(({ at }) => at[axis]!))) / 2) as unknown as Vec3;
  return [...middle, Math.max(...prints.map(({ at, height }) => Math.hypot(...sub(at, middle)) + 2 * GIANT_PRINT.reach * height))];
}

const BOUNDS_AT = 4;
const HEIGHT_AT = 9;
const ENDS_AT = BOUNDS_AT + GIANT_PRINT.groups * 4;

export function packGiantPrints(groups: readonly (readonly GiantPrint[])[], target: Float32Array): Float32Array {
  target.fill(0);
  const apart = Array.from({ length: GIANT_PRINT.groups }, (_, group) => groups.flatMap((prints, index) => (Math.min(index, GIANT_PRINT.groups - 1) === group ? prints : [])));
  const prints = apart.flat();
  if (prints.length === 0) return target;
  target.set([prints.length, 0, 0, 0, ...apart.flatMap((group) => boundsOf(group)), ...apart.map((_, group) => apart.slice(0, group + 1).flat().length)]);
  prints.forEach(({ at, forward, sole, depth, rim, height, levels = LEAVES_SLOPE }, index) => target.set([...at, depth, ...forward, SOLE_NAMES.indexOf(sole), rim, height, ...levels], GIANT_PRINT.headerFloats + index * GIANT_PRINT.floats));
  return target;
}

export const giantPrintsIn = (packed: ArrayLike<number>): number => packed[0]!;
export const giantPrintsHere = (packed: ArrayLike<number>): number => packed[ENDS_AT]!;
export const widestPrints = (packed: ArrayLike<number>): number => Math.max(...Array.from({ length: GIANT_PRINT.groups }, (_, group) => packed[BOUNDS_AT + group * 4 + 3]!));
export const printBounds = (packed: ArrayLike<number>, group: number): readonly [number, number, number, number] => [0, 1, 2, 3].map((part) => packed[BOUNDS_AT + group * 4 + part]!) as unknown as readonly [number, number, number, number];
export const giantPrintHeight = (packed: ArrayLike<number>, index: number): number => packed[GIANT_PRINT.headerFloats + index * GIANT_PRINT.floats + HEIGHT_AT]!;
export function giantPrintPlace(packed: Float32Array, index: number): Vec3 {
  const from = GIANT_PRINT.headerFloats + index * GIANT_PRINT.floats;
  return [packed[from]!, packed[from + 1]!, packed[from + 2]!];
}

export const GIANT_PRINT_WGSL = giantPrintWgsl(GIANT_PRINT, Object.values(GIANT_SOLES), SOLE_NAMES.indexOf('landing'));
export const GIANT_GROUND_WGSL = giantGroundWgsl(GIANT_PRINT);
