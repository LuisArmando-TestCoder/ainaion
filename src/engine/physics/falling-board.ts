/** @central One loose board as a rigid box: it falls, turns, strikes the ground with its corners, slides to a stop and lies still. A board at rest costs nothing until something pushes it. BOARD_FALL holds how it bounces, how it drags and when it counts as still. */
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { undone, unitTurn } from '../math/quaternion.ts';
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';

export const BOARD_FALL = {
  substeps: 2,
  rounds: 4,
  bounce: 0.18,
  friction: 0.62,
  settles: 0.35,
  drag: { through: 0.12, turning: 0.9, onGround: 2.2 },
  fastest: 24,
  fastestSpin: 14,
  still: { speed: 0.09, spin: 0.28, seconds: 0.35 },
  wallDepth: 0.4,
  longest: 14,
} as const;

export interface BoardMotion {
  readonly at: Vec3;
  readonly turn: Quaternion;
  readonly velocity: Vec3;
  readonly spin: Vec3;
  readonly stillFor: number;
  readonly awakeFor: number;
}

export interface BoardStep {
  readonly motion: BoardMotion;
  readonly isStill: boolean;
  readonly struck: number;
}

export type FloorUnder = (point: Vec3) => number;

const CORNERS: readonly Vec3[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): Vec3 => [x, y, z])));

const slowed = (v: Vec3, most: number): Vec3 => {
  const size = length(v);
  return size > most ? scale(v, most / size) : v;
};

function turnedBy(turn: Quaternion, spin: Vec3, seconds: number): Quaternion {
  const [x, y, z, w] = turn;
  const [a, b, c] = scale(spin, seconds / 2);
  return unitTurn([x + a * w + b * z - c * y, y + b * w + c * x - a * z, z + c * w + a * y - b * x, w - a * x - b * y - c * z]);
}

interface Contact {
  readonly arm: Vec3;
  readonly normal: Vec3;
  readonly depth: number;
}

export function pushedAt(motion: BoardMotion, half: Vec3, arm: Vec3, impulse: Vec3): BoardMotion {
  return { ...motion, velocity: add(motion.velocity, impulse), spin: add(motion.spin, turnedEasily(motion.turn, half, cross(arm, impulse))) };
}

function turnedEasily(turn: Quaternion, [a, b, c]: Vec3, torque: Vec3): Vec3 {
  const [x, y, z] = rotateByQuaternion(undone(turn), torque);
  return rotateByQuaternion(turn, [(3 * x) / (b * b + c * c), (3 * y) / (a * a + c * c), (3 * z) / (a * a + b * b)]);
}

export function givesWay(turn: Quaternion, half: Vec3, arm: Vec3, toward: Vec3): number {
  return 1 + dot(cross(turnedEasily(turn, half, cross(arm, toward)), arm), toward);
}

export const speedAt = ({ velocity, spin }: BoardMotion, arm: Vec3): Vec3 => add(velocity, cross(spin, arm));

function contactsOf({ at, turn }: BoardMotion, half: Vec3, floorUnder: FloorUnder): readonly Contact[] {
  const up = normalize(at);
  if (length(at) - length(half) > floorUnder(at)) {
    const longest = Math.max(...half);
    const along = half.map((reach) => (reach === longest ? reach : 0)) as unknown as Vec3;
    const ends = [-1, 1].map((side) => add(at, rotateByQuaternion(turn, scale(along, side))));
    if (ends.every((end) => length(end) - (half[0] + half[1] + half[2] - longest) > floorUnder(end))) return [];
  }
  return CORNERS.flatMap((corner) => {
    const arm = rotateByQuaternion(turn, [corner[0] * half[0], corner[1] * half[1], corner[2] * half[2]]);
    const point = add(at, arm);
    const depth = floorUnder(point) - length(point);
    if (depth <= 0) return [];
    const flat = tangentPart(scale(arm, -1), up);
    const isWall = depth > BOARD_FALL.wallDepth && length(flat) > 1e-3;
    return [{ arm, normal: isWall ? normalize(flat) : up, depth: isWall ? 0.05 : depth }];
  });
}

function answered(motion: BoardMotion, half: Vec3, { arm, normal }: Contact): BoardMotion {
  const speed = speedAt(motion, arm);
  const into = -dot(speed, normal);
  if (into <= 0) return motion;
  const bounce = into > 0.6 ? BOARD_FALL.bounce : 0;
  const push = ((1 + bounce) * into) / givesWay(motion.turn, half, arm, normal);
  const stopped = pushedAt(motion, half, arm, scale(normal, push));
  const slide = tangentPart(speedAt(stopped, arm), normal);
  const sliding = length(slide);
  if (sliding < 1e-5) return stopped;
  const against = scale(slide, -1 / sliding);
  const grip = Math.min(BOARD_FALL.friction * push, sliding / givesWay(motion.turn, half, arm, against));
  return pushedAt(stopped, half, arm, scale(against, grip));
}

export function stepBoard(before: BoardMotion, half: Vec3, floorUnder: FloorUnder, gravity: number, seconds: number): BoardStep {
  const h = seconds / BOARD_FALL.substeps;
  const { drag } = BOARD_FALL;
  let motion = before;
  let struck = 0;
  let isTouching = false;
  for (let substep = 0; substep < BOARD_FALL.substeps; substep++) {
    const up = normalize(motion.at);
    motion = { ...motion, velocity: slowed(add(scale(motion.velocity, Math.exp(-drag.through * h)), scale(up, -gravity * h)), BOARD_FALL.fastest), spin: slowed(scale(motion.spin, Math.exp(-drag.turning * h)), BOARD_FALL.fastestSpin) };
    const contacts = contactsOf(motion, half, floorUnder);
    isTouching = contacts.length > 0;
    if (isTouching) {
      struck = Math.max(struck, ...contacts.map(({ arm, normal }) => -dot(speedAt(motion, arm), normal)));
      for (let round = 0; round < BOARD_FALL.rounds; round++) motion = contacts.reduce((moved, contact) => answered(moved, half, contact), motion);
      const deepest = contacts.reduce((worst, contact) => (contact.depth > worst.depth ? contact : worst));
      const kept = Math.exp(-drag.onGround * h);
      motion = { ...motion, velocity: scale(motion.velocity, kept), spin: scale(motion.spin, kept), at: add(motion.at, scale(deepest.normal, Math.max(0, deepest.depth - 0.004) * BOARD_FALL.settles)) };
    }
    motion = { ...motion, at: add(motion.at, scale(motion.velocity, h)), turn: turnedBy(motion.turn, motion.spin, h) };
  }
  const { still } = BOARD_FALL;
  const isSlow = isTouching && length(motion.velocity) < still.speed && length(motion.spin) < still.spin;
  const stillFor = isSlow ? motion.stillFor + seconds : 0;
  const awakeFor = motion.awakeFor + seconds;
  const isStill = stillFor > still.seconds || (awakeFor > BOARD_FALL.longest && isTouching);
  return { motion: { ...motion, stillFor, awakeFor, ...(isStill ? { velocity: [0, 0, 0], spin: [0, 0, 0] } : {}) }, isStill, struck };
}

export interface Shove {
  readonly from: Vec3;
  readonly velocity: Vec3;
  readonly radius: number;
}

export const SHOVE = { slowest: 0.35, keeps: 0.85, lifts: 0.22 } as const;

export function shovedBoard(motion: BoardMotion, half: Vec3, { from, velocity, radius }: Shove): BoardMotion | null {
  const local = rotateByQuaternion(undone(motion.turn), sub(from, motion.at));
  const nearest = local.map((value, axis) => Math.max(-half[axis]!, Math.min(half[axis]!, value))) as unknown as Vec3;
  if (length(sub(local, nearest)) > radius) return null;
  const up = normalize(motion.at);
  const flat = tangentPart(velocity, up);
  const pace = length(flat);
  if (pace < SHOVE.slowest) return null;
  const toward = normalize(add(scale(flat, 1 / pace), scale(up, SHOVE.lifts)));
  const arm = rotateByQuaternion(motion.turn, nearest);
  const missing = pace * SHOVE.keeps - dot(speedAt(motion, arm), toward);
  if (missing <= 0) return null;
  return { ...pushedAt(motion, half, arm, scale(toward, missing / givesWay(motion.turn, half, arm, toward))), stillFor: 0, awakeFor: 0 };
}
