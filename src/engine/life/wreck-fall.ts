/** @central How a piece of a broken ship falls: thrown by the blast, pulled down by gravity, turning over as it goes, and laid exactly where a free place was found for it. The whole fall is known the moment it begins, so its trail can be drawn from the past and its landing can never miss. */
import { GRAVITY } from '../gravity/pull.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { type Pose } from '../math/pose.ts';
import { blendedTurn, joined, turnAbout } from '../math/quaternion.ts';
import { add, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export const WRECK_FALL = { gravity: GRAVITY, briefest: 6.4, longest: 9.2, turns: [1.2, 3.4], breaksFree: 0.5, hopMetres: 0.7, hopSeconds: 0.75, hopTilt: 0.12 } as const;

export interface Fall {
  readonly from: Pose;
  readonly rest: Pose;
  readonly starts: number;
  readonly seconds: number;
  readonly axis: Vec3;
  readonly turns: number;
}

const eased = (share: number): number => share * share * (3 - 2 * share);

export const landsAt = ({ starts, seconds }: Fall): number => starts + seconds;

export function beginFall(from: Pose, rest: Pose, starts: number, chance: () => number): Fall {
  const within = ([least, most]: readonly [number, number]): number => least + (most - least) * chance();
  return { from, rest, starts, seconds: within([WRECK_FALL.briefest, WRECK_FALL.longest]), axis: normalize([chance() - 0.5, chance() - 0.5, chance() - 0.5]), turns: within(WRECK_FALL.turns) };
}

function thrown({ from, rest, seconds }: Fall): Vec3 {
  const down = scale(normalize(rest.at), -WRECK_FALL.gravity);
  return sub(scale(sub(rest.at, from.at), 1 / seconds), scale(down, seconds / 2));
}

export function fallPlace(fall: Fall, now: number): Vec3 {
  const t = Math.max(0, Math.min(fall.seconds, now - fall.starts));
  if (t === fall.seconds) return fall.rest.at;
  const down = scale(normalize(fall.rest.at), -WRECK_FALL.gravity);
  return add(fall.from.at, add(scale(thrown(fall), t), scale(down, (t * t) / 2)));
}

export function fallVelocity(fall: Fall, now: number): Vec3 {
  if (now >= landsAt(fall)) return [0, 0, 0];
  return add(thrown(fall), scale(normalize(fall.rest.at), -WRECK_FALL.gravity * Math.max(0, now - fall.starts)));
}

export function fallPose(fall: Fall, now: number): Pose {
  const t = now - fall.starts;
  const at = fallPlace(fall, now);
  const { from, rest, seconds, axis, turns } = fall;
  if (t >= seconds) {
    const hop = Math.min(1, (t - seconds) / WRECK_FALL.hopSeconds);
    const lifted = 4 * hop * (1 - hop);
    if (lifted <= 0) return rest;
    return { ...rest, at: add(at, scale(normalize(at), lifted * WRECK_FALL.hopMetres)), turn: joined(turnAbout(axis, lifted * WRECK_FALL.hopTilt), rest.turn) };
  }
  const tumbling = joined(turnAbout(axis, -2 * Math.PI * turns * (1 - Math.max(0, t) / seconds)), rest.turn);
  const free = eased(Math.max(0, Math.min(1, t / WRECK_FALL.breaksFree)));
  return { at, turn: blendedTurn([from.turn, tumbling], [1 - free, free]), size: rest.size };
}

export function lowestOf(pose: Pose, points: readonly Vec3[], up: Vec3): number {
  return points.reduce((least, point) => {
    const [x, y, z] = rotateByQuaternion(pose.turn, scale(point, pose.size));
    return Math.min(least, x * up[0] + y * up[1] + z * up[2]);
  }, Infinity);
}

export function towardMount(from: Pose, to: Pose, share: number, lift: number): Pose {
  const along = eased(Math.max(0, Math.min(1, share)));
  const at = mix(from.at, to.at, along);
  return { at: add(at, scale(normalize(at), lift * 4 * along * (1 - along))), turn: blendedTurn([from.turn, to.turn], [1 - along, along]), size: from.size + (to.size - from.size) * along };
}
