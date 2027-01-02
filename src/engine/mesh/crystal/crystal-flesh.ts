/** @central A field of crystals (crystal-field.ts) as one thing to be touched, in the frame its rows are laid in. A crystal is only a handful of planes, so its body is those very planes and no triangle is ever asked: the plane farthest behind a point says how far the stone is. */
import { add, cross, dot, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { once } from '../../math/made-once.ts';
import { bounded, type LayeredBody, together } from '../../mappings/collision/index.ts';
import { awayAt, CRYSTAL_HABIT } from '../../world/crystal/crystal-habit.ts';
import { crystalHabits, type CrystalField, ROW_FLOATS } from './crystal-field.ts';

const UPRIGHT = 0.9;
const ROUND = CRYSTAL_HABIT.sideReach[1] / Math.cos(Math.PI / CRYSTAL_HABIT.sides);
const habits = once(crystalHabits);

function crystalBody(row: Float32Array): LayeredBody {
  const [x, y, z, girth, alongX, alongY, alongZ, tall, , , , , habit, , turn] = row as unknown as readonly number[];
  const foot: Vec3 = [x!, y!, z!];
  const axis: Vec3 = [alongX!, alongY!, alongZ!];
  const level = normalize(cross(axis, Math.abs(axis[1]) > UPRIGHT ? [1, 0, 0] : [0, 1, 0]));
  const right = add(scale(level, Math.cos(turn!)), scale(cross(axis, level), Math.sin(turn!)));
  const forth = cross(right, axis);
  const planes = habits()[habit!]!.faces.map((face) => {
    const [aside, over, ahead] = face.normal;
    const normal = add(add(scale(right, aside), scale(axis, over)), scale(forth, ahead));
    return { normal, away: dot(normal, foot) + awayAt(face, tall! / girth!) * girth! };
  });
  return bounded(add(foot, scale(axis, tall! / 2)), Math.hypot(tall! / 2, girth! * ROUND), (at) =>
    planes.reduce((past, { normal, away }) => Math.max(past, dot(normal, at) - away), -Infinity));
}

export function crystalFlesh({ rows, runs }: CrystalField): LayeredBody {
  return together(runs.map(({ first, count }) =>
    together(Array.from({ length: count }, (_, nth) => crystalBody(rows.subarray((first + nth) * ROW_FLOATS, (first + nth + 1) * ROW_FLOATS))))));
}
