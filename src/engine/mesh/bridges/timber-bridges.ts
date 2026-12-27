/** @central The wooden bridges as triangles: planks that lie a little askew upon two beams, then posts, sagging rails and braces, and for the widest an arch of bent beams with lanterns at both ends. They are made of the same sticks and blocks as everything else that people built (mesh/work-shapes.ts), and no two planks are alike. */
import type { Vec3 } from '../../math/vec3.ts';
import { type Bridge, deckAt } from '../../world/bridges/index.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { block, movedTo, type Paint, type Place, stick, turnedShape, WORK_PAINT, type Works } from '../work-shapes.ts';

export const PLANKS = { deep: 0.24, gap: 0.028, thick: 0.055, skews: 0.045, overhangs: 0.12, beam: 0.13, into: 0.7, posts: 1.9, post: 0.062, rail: 0.045, sags: 0.05 } as const;

export const flat: Place = (front, height, side) => [front, height, side];

const between = (from: Paint, to: Paint, share: number): Paint => from.map((value, axis) => value + (to[axis]! - value) * share) as unknown as Paint;
const aged = (share: number): Paint => between(WORK_PAINT.timber, WORK_PAINT.oldTimber, share);

export function planks(works: Works, bridge: Bridge, dice: () => number): void {
  const { long, level: { half } } = bridge;
  const step = PLANKS.deep + PLANKS.gap;
  const count = Math.round(long / step);
  Array.from({ length: count }, (_, index) => -long / 2 + ((index + 0.5) * long) / count).forEach((front) => {
    const slope = (deckAt(bridge, front + 0.05) - deckAt(bridge, front - 0.05)) / 0.1;
    const leans: Place = (x, y, z) => [front + x, deckAt(bridge, front) - PLANKS.thick + y + slope * x, z];
    const reach = half + PLANKS.overhangs * dice();
    block(works, movedTo(leans, 0, -0.012 * dice(), 0.05 * (dice() - 0.5), PLANKS.skews * (2 * dice() - 1)), { at: [0, 0, 0], half: [(PLANKS.deep / 2) * (0.88 + 0.12 * dice()), reach], tall: PLANKS.thick, touches: 'nothing' }, aged(dice()), 'wood');
  });
}

function along(bridge: Bridge, side: number, drop: number, pieces: number, each: (from: Vec3, to: Vec3, index: number) => void, beyond = 0): void {
  const reach = bridge.long / 2 + beyond;
  const at = (index: number): Vec3 => {
    const front = -reach + (2 * reach * index) / pieces;
    return [front, deckAt(bridge, Math.max(-bridge.long / 2, Math.min(bridge.long / 2, front))) + drop, side];
  };
  Array.from({ length: pieces }, (_, index) => each(at(index), at(index + 1), index));
}

export function beams(works: Works, bridge: Bridge, dice: () => number): void {
  const { long, level: { half } } = bridge;
  [-1, 1].forEach((side) => along(bridge, side * half * 0.62, -PLANKS.thick - PLANKS.beam, Math.max(2, Math.round(long / 4)), (from, to) => stick(works, from, to, PLANKS.beam, aged(0.2 * dice()), 'wood', 6), PLANKS.into));
}

export function rails(works: Works, bridge: Bridge, dice: () => number): void {
  const { long, level: { half, rail } } = bridge;
  const bays = Math.max(2, Math.round(long / PLANKS.posts));
  [-1, 1].forEach((side) => {
    const aside = side * (half + PLANKS.post);
    const posts = Array.from({ length: bays + 1 }, (_, index): { readonly foot: Vec3; readonly top: Vec3 } => {
      const front = -long / 2 + (long * index) / bays;
      const level = deckAt(bridge, front);
      return { foot: [front, level - 0.45, aside], top: [front + 0.05 * (dice() - 0.5), level + rail + 0.07, aside + side * 0.05 * dice()] };
    });
    const onPost = ({ foot, top }: (typeof posts)[number], share: number): Vec3 => [foot[0] + (top[0] - foot[0]) * share, foot[1] + (top[1] - foot[1]) * share, foot[2] + (top[2] - foot[2]) * share];
    posts.forEach(({ foot, top }) => stick(works, foot, top, PLANKS.post * (0.9 + 0.2 * dice()), aged(dice()), 'wood', 6));
    posts.slice(1).forEach((post, index) => [0.95, 0.62].forEach((share) => {
      const [from, to] = [onPost(posts[index]!, share), onPost(post, share + 0.03 * (dice() - 0.5))];
      const middle: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - PLANKS.sags * dice(), (from[2] + to[2]) / 2];
      stick(works, from, middle, PLANKS.rail, aged(dice()), 'wood', 5);
      stick(works, middle, to, PLANKS.rail, aged(dice()), 'wood', 5);
    }));
  });
}

export function timberArch(works: Works, bridge: Bridge, dice: () => number): void {
  const { long, deep, level: { half } } = bridge;
  const springs = -Math.min(deep * 0.6, long * 0.2);
  const pieces = 12;
  const crown = deckAt(bridge, 0) - PLANKS.thick - 3 * PLANKS.beam;
  const archAt = (index: number, side: number): Vec3 => {
    const share = (2 * index) / pieces - 1;
    return [share * (long / 2 + 0.3), springs + (crown - springs) * (1 - share * share), side];
  };
  const ribs = [-1, 0, 1].map((side) => side * half * 0.85);
  ribs.forEach((side) => Array.from({ length: pieces }, (_, index) => {
    stick(works, archAt(index, side), archAt(index + 1, side), PLANKS.beam * 1.25, aged(0.3 * dice()), 'wood', 6);
    const foot = archAt(index, side);
    if (index > 0) stick(works, foot, [foot[0], deckAt(bridge, foot[0]) - PLANKS.beam, side], PLANKS.beam * 0.75, aged(dice()), 'wood', 5);
    if (index > 0 && index < pieces - 1) stick(works, foot, [archAt(index + 1, side)[0], deckAt(bridge, archAt(index + 1, side)[0]) - PLANKS.beam, side], PLANKS.beam * 0.5, aged(dice()), 'wood', 4);
  }));
  Array.from({ length: pieces - 1 }, (_, index) => stick(works, archAt(index + 1, -half), archAt(index + 1, half), PLANKS.beam * 0.6, aged(dice()), 'wood', 5));
  [-1, 1].forEach((end) => {
    const front = (end * long) / 2;
    block(works, flat, { at: [front + end * 0.5, springs - 0.8, 0], half: [0.9, half + 0.7], tall: deckAt(bridge, front) - springs + 0.55, leans: 0.1, touches: 'floor' }, WORK_PAINT.granite, 'brick');
    [-1, 1].forEach((side) => {
      const at = [front - end * 0.1, side * (half + 0.16)] as const;
      const low = deckAt(bridge, front);
      stick(works, [at[0], low - 0.4, at[1]], [at[0], low + 2.5, at[1]], 0.09, aged(0.1), 'wood', 6);
      turnedShape(works, movedTo(flat, 0, low + 1.95, 0), at, [[0, 0.02], [0.05, 0.15], [0.32, 0.17], [0.4, 0.24], [0.56, 0.02]], 6, WORK_PAINT.bronze, 'stone');
    });
  });
}

export function timberBridge(works: Works, bridge: Bridge, seed: number): void {
  const dice = diceOf(seed, Math.round(bridge.long * 100));
  planks(works, bridge, dice);
  beams(works, bridge, dice);
  if (bridge.level.rail > 0) rails(works, bridge, dice);
  if (bridge.level.name === 'arched') timberArch(works, bridge, dice);
}
