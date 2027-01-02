/** @central The one way to draw rows that are sent once and shown in many pictures. Every row has a ball round it, and each picture asks for the runs of rows whose balls reach into it, at its edges and corners too. The mirror in the water, the far side of a portal and the faces of a wormhole are pictures like any other. */
import { transformByDualQuaternion } from '../math/dual-quaternion.ts';
import { add, distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import type { MeshBall } from '../mesh/measured.ts';
import { inPicture, type Picture, type SeesBall } from '../world/in-view.ts';
import { HIDDEN, type Run, runsWhere } from './runs.ts';

const POSE_STRETCHES = 1.6;

export function seenBalls(sees: SeesBall, balls: readonly MeshBall[], levelOf: (row: number) => number = () => 0): readonly Run[] {
  return runsWhere(balls.length, (row) => {
    const { middle, reach } = balls[row]!;
    return sees(middle, reach) ? levelOf(row) : HIDDEN;
  });
}

export const seenRuns = (view: Picture, balls: readonly MeshBall[], levelOf?: (row: number) => number): readonly Run[] => seenBalls(inPicture(view), balls, levelOf);

export const ballRound = (from: Vec3, to: Vec3, thick: number): MeshBall => ({ middle: scale(add(from, to), 0.5), reach: distanceBetween(from, to) / 2 + thick });

export function posedBall(bones: ArrayLike<number>, { middle, reach }: MeshBall): MeshBall {
  const at = (index: number): number => bones[index]!;
  return { middle: transformByDualQuaternion({ real: [at(0), at(1), at(2), at(3)], dual: [at(4), at(5), at(6), at(7)] }, middle), reach: reach * POSE_STRETCHES };
}

export const ballsOfRows = (rows: ArrayLike<number>, floats: number, count: number, ballOf: (at: (place: number) => number) => MeshBall): readonly MeshBall[] =>
  Array.from({ length: count }, (_, row) => ballOf((place) => rows[row * floats + place]!));
