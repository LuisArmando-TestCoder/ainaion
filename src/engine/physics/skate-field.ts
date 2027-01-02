/** @central The land as a hoverboard feels it: a skatepark laid over whatever is there. Along the way ahead a bowl of one radius is rolled over the real ground, so a wall, a rock or a stair grows a curved ramp at its foot and a crest as round as the speed can follow; to the sides a smaller bowl makes banks. The radius is the one the rider's speed can follow at `firmest` of push, and a rider who has climbed a ramp keeps the bowl of the speed that earned the height, so at a walk the shape is the ground itself with everything on it, and the faster the ride the longer and smoother each ramp. It knows the ground only through `heightAt`, one height for each direction, and remembers what it felt a few steps ago, so a thin thing ahead neither flickers nor appears at once. Under a roof the bowl is the inner tunnel one rides in: it widens with the speed toward half the height of the room, ever slower and never to it, so no ramp can fill a tunnel or press a rider against the stone over it. Nothing is stored in the world: the shape is found again each step, around the board alone. */
import { smoothstep } from '../math/smoothstep.ts';
import { lookedAcross, lookedAlong } from './land-ahead.ts';
import { keptWithin, neverReaching, RIDE_ROOM } from './ride-room.ts';
import { add, cross, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const SKATE_FIELD = {
  firmest: 15,
  tightest: 0.5,
  tallest: { radii: 0.75, least: 0.6 },
  ahead: { least: 3, seconds: 2.1, most: 60, looks: 26, fadesFrom: 0.72 },
  crests: { firmest: 18, loosest: 0.4 },
  behind: { least: 1.2, seconds: 1.1, looks: 11 },
  aside: { reach: [1.2, 5.5], radius: [0.6, 5], bank: [0.45, 2.6], looks: 4, widestBy: 13 },
  lane: { half: 0.55, perSpeed: 0.02 },
  slopeOver: { least: 0.35, perSpeed: 0.05 },
  remembers: 110,
  onARamp: 1.1,
  widensBy: 45,
} as const;

export type RadiusToward = (direction: Vec3, near?: number) => number;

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
  readonly upright: number;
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

function earnedBy({ speed, gravity, seconds }: SkateSpot, risen: number, before: number): number {
  const keptByHeight = Math.min(before, Math.sqrt(speed * speed + 2 * gravity * Math.max(0, risen)));
  return risen > SKATE_FIELD.onARamp ? keptByHeight : Math.max(keptByHeight, Math.min(speed, before + SKATE_FIELD.widensBy * seconds));
}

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

export function feltSurface(spot: SkateSpot, { felt: before, phase, earned }: SkateMemory): SkateSurface {
  const { ahead, behind, aside, lane, slopeOver, remembers } = SKATE_FIELD;
  const { at, way, heightAt, roomOver } = spot;
  const here = length(at);
  const up = normalize(at);
  const side = cross(up, way);
  const floor = heightAt(up);
  const speed = earnedBy(spot, here - floor, earned);
  const toward = (along: number, across: number): Vec3 => normalize(add(at, add(scale(way, along), scale(side, across))));
  const reach = Math.min(ahead.most, ahead.least + speed * ahead.seconds);
  const back = behind.least + speed * behind.seconds;
  const floorAt = (along: number, across: number, near: number): number => heightAt(toward(along, across), near);
  const isInside = roomOver !== undefined;
  const room = roomOver ? Math.max(0, roomOver(scale(up, floor), RIDE_ROOM.looksUp) - RIDE_ROOM.headroom * Math.max(RIDE_ROOM.leastUpright, spot.upright)) : Infinity;
  const looksAhead = lookedAlong(Array.from({ length: ahead.looks }, (_, index) => reach * ((index + 0.15 + phase * 0.85) / ahead.looks) ** 2), floor, floorAt, isInside);
  const looksBack = lookedAlong(Array.from({ length: behind.looks }, (_, index) => -back * ((index + 1 - phase * 0.85) / behind.looks) ** 2), floor, floorAt, isInside);

  const half = lane.half + lane.perSpeed * speed;
  const alongOf = ({ toward: direction }: Felt): number => (dot(direction, way) * here) / Math.max(0.2, dot(direction, up));
  const isInLane = (each: Felt): boolean => {
    const along = alongOf(each);
    return along > -back && along < reach && Math.abs(dot(each.toward, side)) * here < half;
  };
  const remembered = before.filter(isInLane);
  const seen = [...looksAhead, ...looksBack];
  const felt = [...seen.map(({ spot, height }) => ({ toward: toward(...spot), height })), ...remembered].slice(0, remembers);
  const fits = Math.max(SKATE_FIELD.tightest, room / 2);
  const bowl = neverReaching(ramped(speed), fits);
  const tallest = SKATE_FIELD.tallest.least + SKATE_FIELD.tallest.radii * bowl;
  const line: GroundLine = [[0, floor], ...[...seen, ...remembered.map((each) => ({ along: alongOf(each), height: each.height }))].slice(0, remembers).map(({ along, height }) => {
    const fades = 1 - smoothstep(reach * ahead.fadesFrom, reach, along);
    return [along, height > floor ? floor + Math.min(tallest, height - floor) * fades : height] as const;
  })];
  const followed = crested([...line].sort(([a], [b]) => a - b), Math.max(SKATE_FIELD.crests.loosest, (speed * speed) / SKATE_FIELD.crests.firmest));
  const alongTheWay = rolledOver(followed, bowl);
  const over = slopeOver.least + slopeOver.perSpeed * speed;
  const ridge = Math.max(floor, alongTheWay(0));
  const slopeAlong = (alongTheWay(over) - alongTheWay(-over)) / (2 * over);

  const wide = smoothstep(0, aside.widestBy, speed);
  const [sideReach, sideRadius, bank] = [between(aside.reach, wide), neverReaching(between(aside.radius, wide), fits), between(aside.bank, wide)];
  const across = [-1, 1].flatMap((sign) => lookedAcross(Array.from({ length: aside.looks }, (_, index) => (sign * sideReach * (index + 0.2 + phase * 0.8)) / aside.looks), floor, floorAt, isInside))
    .map(([out, height]) => [out, Math.min(height, ridge + bank)] as const);
  const acrossTheWay = rolledOver([...across, [0, ridge] as const].sort(([a], [b]) => a - b), sideRadius);
  const level = sideReach / aside.looks;
  const slopeAside = (acrossTheWay(level) - acrossTheWay(-level)) / (2 * level);

  const raised = Math.max(ridge, acrossTheWay(0));
  const { height, steepness } = keptWithin(raised - floor, room);
  const normal = normalize(add(up, add(scale(way, -slopeAlong * steepness), scale(side, -slopeAside * steepness))));
  return { height: floor + height, floor, normal, memory: { felt, phase: (phase + GOLDEN) % 1, earned: speed } };
}
