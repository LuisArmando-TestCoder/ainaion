/** @central The straight tunnel through the planetoid: a chord of the ball, from the foot of the mountain hall in one line to a wood on another side of it, never through the middle. It is reckoned in metres of its own: `aside` across it, `over` its axis, away from the centre of the planetoid, and `along` it from the hall. The floor is a trough, so whoever slides is led back to the middle, and it is slick, so the pull of the planetoid itself carries a sliding being down to the deepest spot and up the far side. It ends where it opens into the hall and over the wood: the line it follows runs on through both, but there is no tunnel round it there. The ends brake: how fast one may go there falls with the way that is left. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import type { Frame } from '../planet-sky.ts';
import { PLATEAU_BALL, wayTo } from './salar.ts';
import type { Spot } from './root-plan.ts';

const DEGREE = Math.PI / 180;

export const CHORD = {
  from: [-150, -249.5, -362],
  exit: { bearing: 65, arc: 68, level: 177 },
  radius: 9,
  trough: { under: 5.5, curls: 0.06 },
  begins: 14,
  opensOver: 16,
  room: 6,
  shy: 1.1,
  ends: { slickFrom: [44, 56], brakes: 9, slowest: 12 },
} as const;

export interface AlongChord {
  readonly aside: number;
  readonly over: number;
  readonly along: number;
}

export interface Way {
  readonly floor: number;
  readonly roof: number;
  readonly along: number;
}

export interface Chord {
  readonly start: Vec3;
  readonly end: Vec3;
  readonly way: Vec3;
  readonly side: Vec3;
  readonly over: Vec3;
  readonly metres: number;
  readonly spotOf: (world: Vec3) => AlongChord;
  readonly worldOf: (spot: AlongChord) => Vec3;
  readonly holds: (world: Vec3) => boolean;
  readonly isAir: (world: Vec3) => boolean;
  readonly isBeside: (direction: Vec3, level: number) => boolean;
  readonly metresIn: (world: Vec3) => number | undefined;
  readonly floorUnder: (direction: Vec3, level: number) => Way | undefined;
  readonly slickAt: (along: number) => number;
  readonly swiftestAt: (along: number) => number;
}

export const troughAt = (aside: number): number => Math.max(-CHORD.trough.under + CHORD.trough.curls * aside ** 2, -Math.sqrt(Math.max(0, CHORD.radius ** 2 - aside ** 2)));

const localToWorld = (frame: Frame, [x, y, z]: Spot): Vec3 => scale(wayTo(frame, x, z), PLATEAU_BALL + y);

export function chordIn(frame: Frame): Chord {
  const { from, exit, radius, trough, begins, opensOver, room, shy, ends } = CHORD;
  const [bearing, arc] = [exit.bearing * DEGREE, exit.arc * DEGREE];
  const outward = add(scale(frame.across, Math.sin(bearing)), scale(frame.inward, -Math.cos(bearing)));
  const start = localToWorld(frame, from);
  const end = scale(add(scale(frame.up, Math.cos(arc)), scale(outward, Math.sin(arc))), PLATEAU_BALL + exit.level + trough.under * Math.cos(arc / 2));
  const way = normalize(sub(end, start));
  const side = normalize(cross(way, start));
  const over = cross(side, way);
  const metres = dot(sub(end, start), way);
  const deep = dot(start, over);
  const spotOf = (world: Vec3): AlongChord => {
    const apart = sub(world, start);
    return { aside: dot(apart, side), over: dot(apart, over), along: dot(apart, way) };
  };
  const isWithin = (along: number): boolean => along > begins && along < metres + opensOver;
  const toEnd = (along: number): number => Math.min(along, metres - along);
  return {
    start,
    end,
    way,
    side,
    over,
    metres,
    spotOf,
    worldOf: (spot) => add(start, add(scale(side, spot.aside), add(scale(over, spot.over), scale(way, spot.along)))),
    holds: (world) => {
      const spot = spotOf(world);
      return isWithin(spot.along) && Math.hypot(spot.aside, spot.over) < radius + room;
    },
    isAir: (world) => {
      const { aside, over: high, along } = spotOf(world);
      return isWithin(along) && Math.hypot(aside, high) < radius - shy && high > troughAt(aside);
    },
    isBeside: (direction, level) => Math.abs(dot(normalize(direction), side) * level) >= radius,
    metresIn: (world) => {
      const { aside, over: high, along } = spotOf(world);
      return along > begins && length(world) < PLATEAU_BALL + exit.level && Math.hypot(aside, high) < radius + shy ? along : undefined;
    },
    floorUnder: (direction, level) => {
      const up = normalize(direction);
      const [asideEach, overEach, alongEach] = [dot(up, side), dot(up, over), dot(up, way)];
      const aside = asideEach * level;
      if (overEach <= 0 || Math.abs(aside) >= radius) return undefined;
      const floor = (deep + troughAt(aside)) / overEach;
      const along = alongEach * floor - dot(start, way);
      return isWithin(along) ? { floor, roof: (deep + Math.sqrt(radius ** 2 - aside ** 2)) / overEach, along } : undefined;
    },
    slickAt: (along) => smoothstep(ends.slickFrom[0], ends.slickFrom[1], toEnd(along)),
    swiftestAt: (along) => Math.sqrt(ends.slowest ** 2 + 2 * ends.brakes * Math.max(0, toEnd(along) - ends.slickFrom[1])),
  };
}
