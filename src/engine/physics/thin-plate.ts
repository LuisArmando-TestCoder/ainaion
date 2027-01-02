/** @central How air carries a thin flat thing that falls: a page, a leaf, a feather, a shingle. Every part of the plate feels the air it meets on its own. It is held back hard across its broad side and hardly along its edge, the air presses more on whatever edge goes first, and a broad side has to take the air in front of it along, as far as it has `room` between it and the ground. Nothing more is said, and the rocking, the gliding from side to side and the turning over of a falling leaf follow from it. `heldByAir` gives the motion after a short while and keeps nothing, so a fall can be tried out before it happens. What the plate meets on the ground is the business of physics/rigid. THIN_PLATE holds what is the same for every plate. */
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { spunBy, undone } from '../math/quaternion.ts';
import { add, cross, length, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { RigidMotion } from './rigid/index.ts';

export const THIN_PLATE = { air: 1.2, broadside: 1.2, lifts: 1.1, skims: 0.05, leads: 1.6, takesAlong: 0.45, longestPart: 1 / 120 } as const;

export interface Plate {
  readonly wide: number;
  readonly tall: number;
  readonly kilograms: number;
}

export interface Breeze {
  readonly wind: Vec3;
  readonly pull: Vec3;
  readonly room: number;
}

interface Pressed {
  readonly force: Vec3;
  readonly twist: Vec3;
}

const THIRDS = [-2 / 3, 0, 2 / 3] as const;
const PATCHES = THIRDS.flatMap((x) => THIRDS.map((y) => [x, y] as const));

function pressedBy({ wide, tall }: Plate, speed: Vec3, spin: Vec3): Pressed {
  const { air, broadside, lifts, skims, leads } = THIN_PLATE;
  const area = (wide * tall) / PATCHES.length;
  return PATCHES.reduce<Pressed>(({ force, twist }, [x, y]) => {
    const at: Vec3 = [(x * wide) / 2, (y * tall) / 2, 0];
    const meets = add(speed, cross(spin, at));
    const pace = Math.max(length(meets), 1e-6);
    const [alongX, alongY, across] = scale(meets, 1 / pace);
    const edgeways = alongX * alongX + alongY * alongY;
    const goesFirst = Math.max(0, 1 + leads * (x * alongX + y * alongY) * Math.sqrt(edgeways));
    const presses = -0.5 * air * pace * pace * area;
    const pushed: Vec3 = [presses * skims * alongX, presses * skims * alongY, presses * (broadside + lifts * edgeways) * goesFirst * across];
    return { force: add(force, pushed), twist: add(twist, cross(at, pushed)) };
  }, { force: [0, 0, 0], twist: [0, 0, 0] });
}

function carriedOnce(plate: Plate, motion: RigidMotion, { wind, pull, room }: Breeze, seconds: number): RigidMotion {
  const { wide, tall, kilograms } = plate;
  const inward = undone(motion.turn);
  const spin = rotateByQuaternion(inward, motion.spin);
  const { force, twist } = pressedBy(plate, rotateByQuaternion(inward, sub(motion.velocity, wind)), spin);
  const weight = scale(rotateByQuaternion(inward, pull), kilograms);
  const airTaken = room * THIN_PLATE.takesAlong * THIN_PLATE.air * wide * tall * Math.min(wide, tall);
  const broad = kilograms + airTaken;
  const [x, y, z] = add(force, weight);
  const quickened: Vec3 = [x / kilograms, y / kilograms, z / broad];
  const twisted: Vec3 = [(12 * twist[0]) / (broad * tall * tall), (12 * twist[1]) / (broad * wide * wide), (12 * twist[2]) / (kilograms * (wide * wide + tall * tall))];
  const velocity = add(motion.velocity, scale(rotateByQuaternion(motion.turn, quickened), seconds));
  const spun = add(motion.spin, scale(rotateByQuaternion(motion.turn, twisted), seconds));
  return { at: add(motion.at, scale(velocity, seconds)), turn: spunBy(motion.turn, spun, seconds), velocity, spin: spun };
}

export function heldByAir(plate: Plate, motion: RigidMotion, breeze: Breeze, seconds: number): RigidMotion {
  const parts = Math.max(1, Math.ceil(seconds / THIN_PLATE.longestPart - 1e-6));
  return Array.from({ length: parts }).reduce<RigidMotion>((moved) => carriedOnce(plate, moved, breeze, seconds / parts), motion);
}
