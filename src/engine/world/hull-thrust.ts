/** @central The light dust that a flying hull throws: what the simulation says of a hull that lifts (`HullThrust`), the numbers of the dust (`HULL_DUST`), and the shape of the hull as the air meets it. `hullShell` gives points all over the outside of the hull and `hullField` the distance to it, both read from the same curves the boat is built from, so another hull needs only another shape. The field takes the open hull as if it had a lid, so no dust falls into the boat. */
import type { Vec3 } from '../math/vec3.ts';
import { insideAt, keelAt, ROWBOAT, sectionPoint, sheerAt } from './rowboat.ts';

export interface HullThrust {
  readonly boat: number;
  readonly lift: number;
  readonly sheds: number;
  readonly surface: number;
}

export const HULL_DUST = {
  most: 12000,
  perSecond: { lift: 2300, stroke: 900 },
  lives: [2.4, 5],
  size: [0.006, 0.017],
  halo: 5,
  leastPixels: 1.1,
  thrown: 1.3,
  follows: 5.5,
  sinks: 0.22,
  wanders: 0.35,
  bounces: 0.35,
  room: 0.02,
  stroke: { from: 0.5, full: 2.2, reach: 0.34 },
  jet: { pushes: 45, reach: 1.1 },
  fluid: { grid: [32, 36, 48], least: [-2.6, -4.6, -3.9], most: [2.6, 1.16, 3.9], stepsPerSecond: 30, pressurePasses: 14, flowLastsSeconds: 1.7, whirl: 0.6, fastest: 6 },
  field: { grid: [24, 24, 48], least: [-1.2, -0.7, -2.4], most: [1.2, 1.1, 2.7], reach: 1 },
  waves: { speed: 3.4, perSecond: 1.1, strength: 0.85, sharp: 6, mostShare: 0.8 },
  shift: { speed: 5, reddens: 0.45 },
  light: { own: 1.5, ofAround: 1.6, keepsTint: 0.85, twinkles: 0.35 },
  picks: { across: 4, down: 2, taps: 8, follows: 1.6, lightest: 3 },
  seenWithin: 160,
} as const;

const STATIONS = 32;
const RIBS = 10;
const steps = (count: number): number[] => Array.from({ length: count + 1 }, (_, step) => step / count);
const alongHull = (share: number): number => ROWBOAT.stern + (ROWBOAT.bow - ROWBOAT.stern) * share;
const bothSides = ([x, y, z]: Vec3): readonly Vec3[] => [[x, y, z], [-x, y, z]];

export function hullShell(): readonly Vec3[] {
  return steps(STATIONS).flatMap((share) => steps(RIBS).flatMap((up) => bothSides([...sectionPoint(alongHull(share), up), alongHull(share)])));
}

function closedHull(): readonly Vec3[] {
  const lid = steps(STATIONS).flatMap((share) => steps(RIBS).flatMap((out) => bothSides([sectionPoint(alongHull(share), 1)[0] * out, sheerAt(alongHull(share)), alongHull(share)])));
  const transom = steps(RIBS).flatMap((up) => steps(RIBS).flatMap((out) => bothSides([sectionPoint(ROWBOAT.stern, up)[0] * out, sectionPoint(ROWBOAT.stern, up)[1], ROWBOAT.stern])));
  return [...hullShell(), ...lid, ...transom];
}

function isInHull([x, y, z]: Vec3): boolean {
  return z > ROWBOAT.stern && z < ROWBOAT.bow && y > keelAt(z) && y < sheerAt(z) && Math.abs(x) < insideAt(z, y) + ROWBOAT.plank;
}

export function hullField(): Float32Array {
  const { grid, least, most } = HULL_DUST.field;
  const shell = Float32Array.from(closedHull().filter(([x]) => x >= 0).flat());
  const field = new Float32Array(grid[0] * grid[1] * grid[2]);
  const middleOf = (cell: number, axis: 0 | 1 | 2): number => least[axis] + ((cell + 0.5) * (most[axis] - least[axis])) / grid[axis];
  for (let at = 0; at < field.length; at++) {
    const across = at % grid[0];
    if (across >= grid[0] / 2) {
      field[at] = field[at - 2 * across + grid[0] - 1]!;
      continue;
    }
    const x = middleOf(across, 0);
    const y = middleOf(Math.floor(at / grid[0]) % grid[1], 1);
    const z = middleOf(Math.floor(at / (grid[0] * grid[1])), 2);
    let nearest = Infinity;
    for (let point = 0; point < shell.length; point += 3) nearest = Math.min(nearest, (Math.abs(x) - shell[point]!) ** 2 + (y - shell[point + 1]!) ** 2 + (z - shell[point + 2]!) ** 2);
    field[at] = Math.sqrt(nearest) * (isInHull([x, y, z]) ? -1 : 1);
  }
  return field;
}
