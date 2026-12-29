/** @central Packs clusters of crystals for the graphics card. A crystal is one row: where it stands, which habit it took and what it is made of. The habits themselves, their planes and corners, are shared by all fields and never repeated, so a thousand crystals weigh as much as a small picture. A cluster knows the ball that holds it, measured from its own crystals. */
import { add, distanceBetween, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { type CrystalCluster, type Crystal } from '../../world/crystal/crystal-cluster.ts';
import { CRYSTAL_HABIT, FACES_PER_HABIT, type Habit, habitFrom } from '../../world/crystal/crystal-habit.ts';
import { cauchyOf, CRYSTAL_MATTERS, CRYSTAL_SORTS } from '../../world/crystal/crystal-matter.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';

export const ROW_FLOATS = 5 * 4;

export interface CrystalRun {
  readonly middle: Vec3;
  readonly reach: number;
  readonly first: number;
  readonly count: number;
}

export interface CrystalField {
  readonly rows: Float32Array<ArrayBuffer>;
  readonly runs: readonly CrystalRun[];
}

export interface CrystalShapes {
  readonly planes: Float32Array<ArrayBuffer>;
  readonly corners: Float32Array<ArrayBuffer>;
  readonly cornersEach: number;
}

const girthOf = ({ tall, girth }: Crystal): number => Math.min(girth, tall / CRYSTAL_HABIT.shortest);
const tipOf = ({ foot, toward, tall }: Crystal): Vec3 => add(foot, scale(normalize(toward), tall));

function ballOfCluster(crystals: readonly Crystal[]): Pick<CrystalRun, 'middle' | 'reach'> {
  const ends = crystals.flatMap((crystal) => [crystal.foot, tipOf(crystal)]);
  const middle = [0, 1, 2].map((axis) => (Math.min(...ends.map((end) => end[axis]!)) + Math.max(...ends.map((end) => end[axis]!))) / 2) as unknown as Vec3;
  return { middle, reach: Math.max(...ends.map((end) => distanceBetween(end, middle))) + Math.max(...crystals.map(girthOf)) * 1.2 };
}

export function crystalField(clusters: readonly CrystalCluster[]): CrystalField {
  const dice = diceOf(CRYSTAL_HABIT.seed, 2);
  const rows = new Float32Array(Math.max(1, clusters.reduce((sum, { crystals }) => sum + crystals.length, 0)) * ROW_FLOATS);
  let first = 0;
  const runs = clusters.map(({ crystals, sort, room, light }): CrystalRun => {
    const { middle, reach } = ballOfCluster(crystals);
    crystals.forEach((crystal, index) => rows.set([
      ...crystal.foot, girthOf(crystal),
      ...normalize(crystal.toward), crystal.tall,
      ...middle, reach,
      Math.floor(dice() * CRYSTAL_HABIT.habits), CRYSTAL_SORTS.indexOf(sort), dice() * 2 * Math.PI, room,
      ...light, dice(),
    ], (first + index) * ROW_FLOATS));
    const run = { middle, reach, first, count: crystals.length };
    first += crystals.length;
    return run;
  });
  return { rows, runs };
}

export function crystalHabits(): readonly Habit[] {
  const dice = diceOf(CRYSTAL_HABIT.seed, 1);
  return Array.from({ length: CRYSTAL_HABIT.habits }, () => habitFrom(dice));
}

export function crystalShapes(): CrystalShapes {
  const habits = crystalHabits();
  const cornersEach = Math.max(...habits.map(({ corners }) => corners.length));
  const planes = new Float32Array(habits.length * FACES_PER_HABIT * 4);
  const corners = new Float32Array(habits.length * cornersEach * 4);
  habits.forEach((habit, which) => {
    habit.faces.forEach(({ normal, away }, face) => planes.set([...normal, away], (which * FACES_PER_HABIT + face) * 4));
    habit.corners.forEach(({ at, rides, face }, corner) => corners.set([...at, face + (rides ? FACES_PER_HABIT : 0)], (which * cornersEach + corner) * 4));
  });
  return { planes, corners, cornersEach };
}

export const crystalMatters = (): Float32Array<ArrayBuffer> => new Float32Array(CRYSTAL_SORTS.flatMap((sort) => {
  const { takes, milk, film: { index, thick } } = CRYSTAL_MATTERS[sort];
  const { rests, spreads } = cauchyOf(CRYSTAL_MATTERS[sort]);
  return [rests, spreads, index, milk, ...takes, 0, ...thick, 0, 0];
}));
