/** @central The land as a hoverboard feels it: a skatepark laid over whatever is there. Along the way ahead a bowl of one radius is rolled over the real ground, so a wall, a rock or a stair grows a curved ramp at its foot and a crest as round as the speed can follow; to the sides a smaller bowl makes banks. The radius is the one the rider's speed can follow at `firmest` of push, and a rider who has climbed a ramp keeps the bowl of the speed that earned the height, so at a walk the shape is the ground itself with everything on it, and the faster the ride the longer and smoother each ramp. It knows the ground only through `heightAt`, one height for each direction, and remembers what it felt a few steps ago, so a thin thing ahead neither flickers nor appears at once. Nothing is stored in the world: the shape is found again each step, around the board alone. */
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const SKATE_FIELD = {
  firmest: 42,
  tightest: 0.5,
  tallest: { radii: 1.7, least: 1 },
  ahead: { least: 3, seconds: 1.1, most: 170, looks: 26, fadesFrom: 0.72 },
  crests: { firmest: 30, loosest: 0.4 },
  behind: { least: 1.2, seconds: 0.8, looks: 11 },
  aside: { reach: [1.2, 5.5], radius: [0.6, 5], bank: [0.45, 2.6], looks: 4, widestBy: 22 },
  lane: { half: 0.55, perSpeed: 0.006 },
  slopeOver: { least: 0.35, perSpeed: 0.02 },
  remembers: 110,
  earnsPerSecond: 30,
  headroom: 2.35,
} as const;

export type RadiusToward = (direction: Vec3) => number;

interface Felt {
  readonly toward: Vec3;
  readonly height: number;
}

export interface SkateMemory {
  readonly felt: readonly Felt[];
  readonly phase: number;
  readonly earned: number;
}

export interface SkateSpot {
  readonly at: Vec3;
  readonly way: Vec3;
  readonly speed: number;
  readonly gravity: number;
  readonly seconds: number;
  readonly heightAt: RadiusToward;
  readonly roomOver?: (floor: Vec3, most: number) => number;
}

export interface SkateSurface {
  readonly height: number;
  readonly floor: number;
  readonly normal: Vec3;
  readonly memory: SkateMemory;
}

export type GroundLine = readonly (readonly [along: number, height: number])[];

const GOLDEN = 0.6180339887;
export const NOTHING_FELT: SkateMemory = { felt: [], phase: 0, earned: 0 };

function upperHull(points: GroundLine): GroundLine {
  const hull: (readonly [number, number])[] = [];
  for (const point of points) {
    while (hull.length > 1) {
      const [[ax, ay], [bx, by]] = [hull[hull.length - 2]!, hull[hull.length - 1]!];
      if ((by - ay) * (point[0] - ax) > (point[1] - ay) * (bx - ax)) break;
      hull.pop();
    }
    hull.push(point);
  }
  return hull;
}

function onLine(hull: GroundLine, along: number): number {
  const next = hull.findIndex(([x]) => x >= along);
  if (next < 0) return hull[hull.length - 1]![1];
  const to = hull[next]!;
  const from = hull[next - 1];
  return !from || to[0] === from[0] ? to[1] : from[1] + ((to[1] - from[1]) * (along - from[0])) / (to[0] - from[0]);
}

export function rolledOver(profile: GroundLine, radius: number): (along: number) => number {
  const bowl = (along: number): number => (along * along) / (2 * radius);
  const hull = upperHull(profile.map(([along, height]) => [along, height - bowl(along)]));
  return (along) => onLine(hull, along) + bowl(along);
}

export const ramped = (speed: number): number => Math.max(SKATE_FIELD.tightest, (speed * speed) / SKATE_FIELD.firmest);

const earnedBy = (speed: number, gravity: number, risen: number, before: number, seconds: number): number => Math.max(speed, Math.min(Math.sqrt(speed * speed + 2 * gravity * Math.max(0, risen)), before + SKATE_FIELD.earnsPerSecond * seconds));

export function crested(profile: GroundLine, radius: number): GroundLine {
  const peaks = upperHull(profile.map(([along, height]) => [along, height - (along * along) / (2 * radius)]));
  let peak = 0;
  return profile.map(([along]) => {
    const under = (index: number): number => (index < peaks.length ? peaks[index]![1] + (peaks[index]![0] * along) / radius : -Infinity);
    while (under(peak + 1) >= under(peak)) peak++;
    return [along, under(peak) - (along * along) / (2 * radius)];
  });
}

const between = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share;

export function feltSurface({ at, way, speed: moving, gravity, seconds, heightAt, roomOver }: SkateSpot, { felt: before, phase, earned }: SkateMemory): SkateSurface {
  const { ahead, behind, aside, lane, slopeOver, remembers, headroom } = SKATE_FIELD;
  const here = length(at);
  const up = normalize(at);
  const side = cross(up, way);
  const floor = heightAt(up);
  const speed = earnedBy(moving, gravity, here - floor, earned, seconds);
  const toward = (along: number, across: number): Vec3 => normalize(add(at, add(scale(way, along), scale(side, across))));
  const reach = Math.min(ahead.most, ahead.least + speed * ahead.seconds);
  const back = behind.least + speed * behind.seconds;
  const look = (along: number): Felt => {
    const direction = toward(along, 0);
    return { toward: direction, height: heightAt(direction) };
  };
  const looksAhead = Array.from({ length: ahead.looks }, (_, index) => look(reach * ((index + 0.15 + phase * 0.85) / ahead.looks) ** 2));
  const looksBack = Array.from({ length: behind.looks }, (_, index) => look(-back * ((index + 1 - phase * 0.85) / behind.looks) ** 2));

  const half = lane.half + lane.perSpeed * speed;
  const alongOf = ({ toward: direction }: Felt): number => (dot(direction, way) * here) / Math.max(0.2, dot(direction, up));
  const isInLane = (each: Felt): boolean => {
    const along = alongOf(each);
    return along > -back && along < reach && Math.abs(dot(each.toward, side)) * here < half;
  };
  const felt = [...looksAhead, ...looksBack, ...before.filter(isInLane)].slice(0, remembers);
  const bowl = ramped(speed);
  const tallest = SKATE_FIELD.tallest.least + SKATE_FIELD.tallest.radii * bowl;
  const line: GroundLine = [[0, floor], ...felt.map((each) => {
    const along = alongOf(each);
    const fades = 1 - smoothstep(reach * ahead.fadesFrom, reach, along);
    return [along, each.height > floor ? floor + Math.min(tallest, each.height - floor) * fades : each.height] as const;
  })];
  const followed = crested([...line].sort(([a], [b]) => a - b), Math.max(SKATE_FIELD.crests.loosest, (speed * speed) / SKATE_FIELD.crests.firmest));
  const alongTheWay = rolledOver(followed, bowl);
  const over = slopeOver.least + slopeOver.perSpeed * speed;
  const ridge = Math.max(floor, alongTheWay(0));
  const slopeAlong = (alongTheWay(over) - alongTheWay(-over)) / (2 * over);

  const wide = smoothstep(0, aside.widestBy, speed);
  const [sideReach, sideRadius, bank] = [between(aside.reach, wide), between(aside.radius, wide), between(aside.bank, wide)];
  const across = [-1, 1].flatMap((sign) => Array.from({ length: aside.looks }, (_, index) => {
    const out = (sign * sideReach * (index + 0.2 + phase * 0.8)) / aside.looks;
    return [out, Math.min(heightAt(toward(0, out)), ridge + bank)] as const;
  }));
  const acrossTheWay = rolledOver([...across, [0, ridge] as const].sort(([a], [b]) => a - b), sideRadius);
  const level = sideReach / aside.looks;
  const slopeAside = (acrossTheWay(level) - acrossTheWay(-level)) / (2 * level);

  const raised = Math.max(ridge, acrossTheWay(0));
  const room = roomOver && raised > floor ? Math.max(0, roomOver(scale(up, floor), raised - floor + headroom) - headroom) : Infinity;
  const height = Math.min(raised, floor + room);
  const keeps = raised > floor ? (height - floor) / (raised - floor) : 1;
  const normal = normalize(add(up, add(scale(way, -slopeAlong * keeps), scale(side, -slopeAside * keeps))));
  return { height, floor, normal, memory: { felt, phase: (phase + GOLDEN) % 1, earned: speed } };
}
