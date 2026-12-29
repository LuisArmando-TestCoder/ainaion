/** @central Fits a posture to the ground it stands on without tipping the body over. `fitted` is told how a posture looks for any `Give` (how much higher, how much farther ahead, how much deeper and how far aside the trunk bends) and which joints must touch, and finds the smallest give with which all of them do and nothing is buried, setting out from the give of ground nearly like it and never straying far from that. It knows no landing, no slope and no planet: the ground is any height under any spot, and the joints are named by whoever asks. */
import { CONTACT_RADIUS, JOINTS, type BodyPose, type Joint } from './anatomy.ts';

export const GROUND_FIT = {
  steps: 8,
  probe: 0.01,
  damping: 0.004,
  touchesAt: 0.005,
  buriedWeighs: 1.6,
  strays: 0.3,
  most: { higher: 0.35, ahead: 0.18, bent: 0.5, aside: 0.35 },
  dislikes: { higher: 0.02, ahead: 0.08, bent: 0.05, aside: 0.08 },
} as const;

export interface Give {
  readonly higher: number;
  readonly ahead: number;
  readonly bent: number;
  readonly aside: number;
}

export type HeightUnder = (x: number, z: number) => number;

export const NO_GIVE: Give = { higher: 0, ahead: 0, bent: 0, aside: 0 };

const PARTS = Object.keys(NO_GIVE) as readonly (keyof Give)[];
const giveOf = (values: readonly number[]): Give => Object.fromEntries(PARTS.map((part, index) => [part, values[index]!])) as unknown as Give;
const clamped = (value: number, most: number, middle = 0): number => Math.max(middle - most, Math.min(middle + most, value));

export const mixedGive = (gives: readonly (readonly [Give, number])[]): Give => giveOf(PARTS.map((part) => gives.reduce((sum, [give, share]) => sum + give[part] * share, 0)));

export const clearanceOver = (pose: BodyPose, joint: Joint, ground: HeightUnder): number => pose[joint][1] - CONTACT_RADIUS[joint] - ground(pose[joint][0], pose[joint][2]);

function solved(matrix: readonly (readonly number[])[], right: readonly number[]): readonly number[] {
  const rows = matrix.map((row, index) => [...row, right[index]!]);
  rows.forEach((pivot, at) => {
    rows.forEach((row, index) => {
      if (index === at) return;
      const share = row[at]! / pivot[at]!;
      row.forEach((_, column) => (row[column]! -= share * pivot[column]!));
    });
  });
  return rows.map((row, index) => row.at(-1)! / row[index]!);
}

export function fitted(shapedWith: (give: Give) => BodyPose, touching: readonly Joint[], ground: HeightUnder, from: Give = NO_GIVE): Give {
  const { steps, probe, damping, touchesAt, buriedWeighs, strays, most, dislikes } = GROUND_FIT;
  const missesOf = (values: readonly number[]): readonly number[] => {
    const pose = shapedWith(giveOf(values));
    const over = (joint: Joint): number => clearanceOver(pose, joint, ground);
    return [...JOINTS.map((joint) => (touching.includes(joint) ? over(joint) - touchesAt : buriedWeighs * Math.min(0, over(joint)))), ...PARTS.map((part, index) => dislikes[part] * values[index]!)];
  };
  const costOf = (misses: readonly number[]): number => misses.reduce((sum, miss) => sum + miss * miss, 0);
  let values: readonly number[] = PARTS.map((part) => from[part]);
  let misses = missesOf(values);
  for (let step = 0; step < steps; step++) {
    const slopes = PARTS.map((_, part) => missesOf(values.map((value, index) => value + (index === part ? probe : 0))).map((miss, index) => (miss - misses[index]!) / probe));
    const squares = slopes.map((one, row) => slopes.map((other, column) => one.reduce((sum, value, index) => sum + value * other[index]!, 0) + (row === column ? damping : 0)));
    const change = solved(squares, slopes.map((slope) => -slope.reduce((sum, value, index) => sum + value * misses[index]!, 0)));
    const next = [1, 0.4]
      .map((share) => values.map((value, index) => clamped(clamped(value + share * change[index]!, strays, from[PARTS[index]!]), most[PARTS[index]!])))
      .map((tried) => ({ tried, missed: missesOf(tried) }))
      .reduce((one, other) => (costOf(other.missed) < costOf(one.missed) ? other : one));
    if (costOf(next.missed) >= costOf(misses)) return giveOf(values);
    [values, misses] = [next.tried, next.missed];
  }
  return giveOf(values);
}
