/** @central Which surfaces a limb may use. Ground no more than a step above where the being stands is something to stand on, and a foot may reach for it. Anything higher is a wall, unless it lies behind him and the ground rises to it evenly, for then it is the hill he comes down: a limb inside it goes back out the way it came in, toward the being, and is never lifted onto its top. The height is measured from the being and not from the limb, so a limb beside a wall cannot change its mind from one frame to the next. In the air it is measured from the ground below the being. */
import { JOINTS, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { withWristMoved } from '../body/pose-blend.ts';
import { add, distanceBetween, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { withAnkleMoved } from './step-ride.ts';
import { type Ground, wallsAround, type WalkerState } from './walker.ts';

export const WALLS = { retreatBy: 0.06, feelsBy: 0.004, within: 0.001, shallow: 0.02, farthestCounts: 3 } as const;

export interface Room {
  readonly ground: Ground;
  readonly middle: Vec3;
  readonly isWall: (direction: Vec3, radius: number) => boolean;
  readonly isStone?: ((point: Vec3) => boolean) | undefined;
}

export interface PlacedLimb {
  readonly point: Vec3;
  readonly up: Vec3;
  readonly height: number;
  readonly floor: number;
}

export type Place = (point: Vec3) => PlacedLimb;

export function roomAround(ground: Ground, walker: Pick<WalkerState, 'position' | 'forward' | 'grounded' | 'blocked'>): Room {
  const { position, grounded } = walker;
  const standing = grounded ? length(position) : ground.under(normalize(position)).radius;
  return { ground, middle: position, isWall: wallsAround(ground, walker, standing) };
}

export const placedOn = (ground: Ground): Place => (point) => {
  const up = normalize(point);
  return { point, up, height: length(point), floor: ground.under(up).radius };
};

export const sunkBy = ({ floor, height }: PlacedLimb): number => floor - height;

export type WayOut = (point: Vec3) => PlacedLimb;

interface Retreat {
  readonly far: number;
  readonly placedAt: (metres: number) => PlacedLimb;
  readonly isInside: (placed: PlacedLimb) => boolean;
}

interface Crossing {
  readonly inside: number;
  readonly outside: number;
  readonly placed: PlacedLimb;
}

function crossingAfter({ far, placedAt, isInside }: Retreat, from: number, stride: number): Crossing {
  const outside = Math.min(far, from + stride);
  const placed = placedAt(outside);
  return outside < far && isInside(placed) ? crossingAfter({ far, placedAt, isInside }, outside, Math.min(WALLS.retreatBy, stride * 2)) : { inside: from, outside, placed };
}

function crossingBefore(retreat: Retreat, outside: number, placed: PlacedLimb, stride: number): Crossing {
  const inside = Math.max(0, outside - stride);
  if (inside === 0) return { inside, outside, placed };
  const tried = retreat.placedAt(inside);
  return retreat.isInside(tried) ? { inside, outside, placed } : crossingBefore(retreat, inside, tried, Math.min(WALLS.retreatBy, stride * 2));
}

function narrowed(retreat: Retreat, crossing: Crossing): Crossing {
  const { inside, outside } = crossing;
  if (outside - inside <= WALLS.within) return crossing;
  const middle = (inside + outside) / 2;
  const placed = retreat.placedAt(middle);
  return narrowed(retreat, retreat.isInside(placed) ? { ...crossing, inside: middle } : { inside, outside: middle, placed });
}

export function wayOutOfWalls(room: Room, place: Place): WayOut {
  const isInside = (placed: PlacedLimb): boolean => sunkBy(placed) > 0 && room.isWall(placed.up, placed.floor) && room.isStone?.(placed.point) !== false;
  const exactly = placedOn(room.ground);
  let edge: { readonly at: Vec3; readonly fromMiddle: number } | null = null;
  return (point) => {
    const start = place(point);
    if (!isInside(start)) return start;
    const back = tangentPart(sub(room.middle, point), start.up);
    const far = length(back);
    if (far === 0) return start;
    const retreat: Retreat = { far, isInside, placedAt: (metres) => exactly(add(point, scale(back, metres / far))) };
    const sought = (from: Crossing): PlacedLimb => {
      const { outside, placed } = narrowed(retreat, from);
      edge = { at: placed.point, fromMiddle: far - outside };
      return placed;
    };
    if (edge === null || edge.fromMiddle >= far) return sought(crossingAfter(retreat, 0, WALLS.retreatBy));
    const metres = far - edge.fromMiddle;
    const felt = retreat.placedAt(metres);
    if (isInside(felt)) return sought(crossingAfter(retreat, metres, WALLS.feelsBy));
    return distanceBetween(felt.point, edge.at) < WALLS.feelsBy ? felt : sought(crossingBefore(retreat, metres, felt, WALLS.feelsBy));
  };
}

export const outOfWalls = (point: Vec3, room: Room, place: Place): PlacedLimb => wayOutOfWalls(room, place)(point);

export function offTheSlope(placed: PlacedLimb, clearance: number, room: Room, place: Place): Vec3 {
  const depth = sunkBy(placed) + clearance;
  if (depth <= 0) return placed.point;
  const back = tangentPart(sub(room.middle, placed.point), placed.up);
  const reach = Math.min(WALLS.retreatBy, length(back));
  if (depth <= WALLS.shallow || reach < WALLS.shallow) return scale(placed.up, placed.height + depth);
  const away = normalize(back);
  const slope = Math.max(0, (placed.floor - place(add(placed.point, scale(away, reach))).floor) / reach);
  const raised = depth / (1 + slope * slope);
  return add(placed.point, add(scale(away, raised * slope), scale(placed.up, raised)));
}

const TRUNK: readonly Joint[] = ['pelvis', 'hipL', 'hipR', 'kneeL', 'kneeR', 'chest', 'shoulderL', 'shoulderR', 'head'];

function agreed(pushes: readonly Vec3[]): Vec3 {
  const farthest = Math.max(...pushes.map(length));
  if (farthest === 0) return [0, 0, 0];
  const together = pushes.map((push) => scale(push, (length(push) / farthest) ** WALLS.farthestCounts)).reduce(add);
  return length(together) === 0 ? together : scale(normalize(together), farthest);
}

export function besideWalls(pose: BodyPose, room: Room): BodyPose {
  const place = placedOn(room.ground);
  const stone: Room = { ...room, isStone: room.ground.isSolid };
  const back = agreed(TRUNK.map((joint) => sub(outOfWalls(pose[joint], stone, place).point, pose[joint])));
  return length(back) === 0 ? pose : (Object.fromEntries(JOINTS.map((joint) => [joint, add(pose[joint], back)])) as BodyPose);
}

type LimbBend = (pose: BodyPose, side: Side, by: Vec3) => Partial<Record<Joint, Vec3>>;

interface Limb {
  readonly end: 'ankle' | 'wrist';
  readonly tip: 'toe' | 'hand';
  readonly bent: LimbBend;
}

const LIMBS: readonly Limb[] = [
  { end: 'ankle', tip: 'toe', bent: withAnkleMoved },
  { end: 'wrist', tip: 'hand', bent: withWristMoved },
];

export function limbsOutOfWalls(pose: BodyPose, room: Room): BodyPose {
  const place = placedOn(room.ground);
  const pushed = (point: Vec3): Vec3 => sub(outOfWalls(point, room, place).point, point);
  return SIDES.flatMap((side) => LIMBS.map((limb) => ({ side, ...limb }))).reduce((moved, { side, end, tip, bent }) => {
    const back = [moved[`${end}${side}`], moved[`${tip}${side}`]].map(pushed).reduce((farthest, next) => (length(next) > length(farthest) ? next : farthest));
    return length(back) === 0 ? moved : { ...moved, ...bent(moved, side, back) };
  }, pose);
}
