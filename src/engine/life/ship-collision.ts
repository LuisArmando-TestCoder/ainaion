/** @central Two ships of the flock meet where they never should. Both leave the figure they were flying along one smooth curve each, from exactly where and how fast they flew, and reach the same point at the same moment. */
import type { ShownShip } from './ship-flock.ts';
import { add, cross, dot, length, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';

export const COLLISION = { ships: 2, seconds: 2.8, onward: 0.72, closingSpeed: 48, halfApart: 1.6, glance: 1 / 120, bankHeft: 14, rolls: 1.4, within: 250, stuntShare: 0.42, patience: 24, unasked: 26 } as const;

interface Approach {
  readonly from: Vec3;
  readonly leaving: Vec3;
  readonly to: Vec3;
  readonly arriving: Vec3;
  readonly up: Vec3;
  readonly roll: number;
}

export interface Collision {
  readonly starts: number;
  readonly point: Vec3;
  readonly approaches: readonly Approach[];
}

export const meetsAt = ({ starts }: Collision): number => starts + COLLISION.seconds;

export function beginCollision(ships: readonly ShownShip[], now: number): Collision {
  const share = 1 / ships.length;
  const middle = ships.reduce<Vec3>((sum, { at }) => add(sum, scale(at, share)), [0, 0, 0]);
  const drift = ships.reduce<Vec3>((sum, { velocity }) => add(sum, scale(velocity, share)), [0, 0, 0]);
  const point = add(middle, scale(drift, COLLISION.seconds * COLLISION.onward));
  const approaches = ships.map(({ at, velocity, up }, index): Approach => {
    const toward = normalize(sub(point, at));
    return { from: at, leaving: velocity, to: sub(point, scale(toward, COLLISION.halfApart)), arriving: scale(toward, COLLISION.closingSpeed), up, roll: index % 2 === 0 ? 1 : -1 };
  });
  return { starts: now, point, approaches };
}

function curveAt({ from, leaving, to, arriving }: Approach, share: number): Vec3 {
  const [square, cube] = [share * share, share * share * share];
  const paced = COLLISION.seconds;
  return add(add(scale(from, 2 * cube - 3 * square + 1), scale(leaving, (cube - 2 * square + share) * paced)), add(scale(to, 3 * square - 2 * cube), scale(arriving, (cube - square) * paced)));
}

export function collidingShips({ starts, approaches }: Collision, now: number): readonly ShownShip[] {
  const share = Math.max(0, Math.min(1, (now - starts) / COLLISION.seconds));
  const glance = COLLISION.glance / COLLISION.seconds;
  return approaches.map((approach) => {
    const [before, at, after] = [share - glance, share, share + glance].map((moment) => curveAt(approach, moment)) as [Vec3, Vec3, Vec3];
    const velocity = scale(sub(after, before), 1 / (2 * COLLISION.glance));
    const pull = scale(sub(add(after, before), scale(at, 2)), 1 / COLLISION.glance ** 2);
    const nose = normalize(velocity);
    const banked = normalize(add(scale(normalize(at), COLLISION.bankHeft), sub(pull, scale(nose, dot(pull, nose)))));
    const settling = Math.min(1, share * 4);
    const leaning = normalize(mix(approach.up, banked, settling * settling * (3 - 2 * settling)));
    const lean = length(cross(leaning, nose)) > 0.05 ? leaning : normalize(at);
    return { at, velocity, lean, up: rotateAround(lean, nose, approach.roll * COLLISION.rolls * share ** 4) };
  });
}
