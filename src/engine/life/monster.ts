/** @central The monster's mind and steps. It roams, stops to regard the character, opens a door to the other side of the planet, walks through and closes it behind itself, and takes its time over each. ERRANDS says what follows what. A door is only two spots and an opening share here; physics/monster-door.ts turns it into a portal. Its looks are in monster-shape.ts. */
import { add, anyPerpendicular, cross, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { createRng, type Rng } from '../rng/rng.ts';
import { findPath, type Path, type Terrain } from './pathfinding.ts';
import { onSurface } from './surface.ts';

export const MONSTER = {
  pace: 1.15,
  acceleration: 0.9,
  turnRate: 0.8,
  headTurnRate: 1.1,
  headTurnLimit: 1.25,
  hipHalfWidth: 0.19,
  stepSeconds: 0.6,
  stepLift: 0.2,
  stepLead: 0.36,
  stepTrigger: 0.58,
  settleTrigger: 0.12,
  settleRate: 5,
  roamSeconds: [35, 70],
  retrySeconds: 12,
  mostRoams: 2.5,
  regardsWithin: 24,
  keepsAway: 13,
  followsWithin: 130,
  goalMetres: 16,
  arriveMetres: 0.7,
  maxSlope: 0.7,
  regardSeconds: 10,
  summonSeconds: 9,
  openingSeconds: 6,
  closeSeconds: 9,
  doorAhead: 5,
  leavesMetres: 5,
  levelEnough: 0.35,
  nearestStart: 32,
} as const;

export type Errand = 'roam' | 'regard' | 'summon' | 'enter' | 'leave' | 'close';

export interface DoorSpot {
  readonly ground: Vec3;
  readonly facing: Vec3;
}

export interface Door {
  readonly here: DoorSpot;
  readonly there: DoorSpot;
  readonly openness: number;
}

export interface MonsterFoot {
  readonly side: 1 | -1;
  readonly at: Vec3;
  readonly from: Vec3;
  readonly swing: number;
}

export interface Monster {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly face: Vec3;
  readonly speed: number;
  readonly standing: number;
  readonly feet: readonly [MonsterFoot, MonsterFoot];
  readonly reach: number;
  readonly errand: Errand;
  readonly spent: number;
  readonly patience: number;
  readonly path: Path | null;
  readonly waypoint: number;
  readonly door: Door | null;
  readonly rng: Rng;
}

export interface Carriage {
  readonly point: (world: Vec3) => Vec3;
  readonly direction: (world: Vec3) => Vec3;
}

export interface MonsterWorld {
  readonly stranger: Vec3;
  readonly terrain: Terrain;
  readonly through: (door: Door) => Carriage;
}

const TAU = 2 * Math.PI;
const NO_PATH = { path: null, waypoint: 0 } as const;
const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const nearing = (value: number, goal: number, most: number): number => value + clamped(goal - value, -most, most);
const level = (direction: Vec3, up: Vec3): Vec3 => normalize(tangentPart(direction, up));
const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;
const isDry = (terrain: Terrain, point: Vec3): boolean => length(point) > terrain.waterRadius + 0.2;

export function turnedToward(from: Vec3, to: Vec3, up: Vec3, most: number): Vec3 {
  const [a, b] = [level(from, up), level(to, up)];
  const angle = Math.atan2(dot(cross(a, b), up), dot(a, b));
  return rotateAround(a, up, clamped(angle, -most, most));
}

const PROBES: readonly (readonly [ahead: number, aside: number])[] = [-3, -1.5, 0, 1.5, 3, 4.5].flatMap((ahead) => [-1.3, 0, 1.3].map((aside) => [ahead, aside] as const));

function unevenness(terrain: Terrain, spot: DoorSpot): number {
  const up = normalize(spot.ground);
  const aside = cross(up, spot.facing);
  const middle = length(spot.ground);
  return PROBES.reduce((worst, [ahead, across]) => {
    const point = onSurface(terrain, add(spot.ground, add(scale(spot.facing, ahead), scale(aside, across))));
    return Math.max(worst, isDry(terrain, point) ? Math.abs(length(point) - middle) : Infinity);
  }, 0);
}

interface Candidate {
  readonly spot: DoorSpot;
  readonly uneven: number;
}

function mostLevel(terrain: Terrain, spots: Iterable<DoorSpot>): Candidate | null {
  let best: Candidate | null = null;
  for (const spot of spots) {
    const uneven = unevenness(terrain, spot);
    if (uneven < (best?.uneven ?? Infinity)) best = { spot, uneven };
    if (uneven < MONSTER.levelEnough) break;
  }
  return best;
}

const TURNS_FROM_AHEAD = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI];

function* spotsAhead(monster: Monster, terrain: Terrain): Iterable<DoorSpot> {
  const up = normalize(monster.at);
  for (const turn of TURNS_FROM_AHEAD) {
    const onward = rotateAround(monster.heading, up, turn);
    const ground = onSurface(terrain, add(monster.at, scale(onward, MONSTER.doorAhead)));
    yield { ground, facing: level(scale(onward, -1), normalize(ground)) };
  }
}

const RINGS = { antipode: [0, 14, 30, 50, 75, 105, 140], beside: [34, 44, 56, 70, 90] } as const;
const SPOKES = 9;
const FACINGS = 4;

function* spotsAround(centre: Vec3, rings: readonly number[], terrain: Terrain, turn: number): Iterable<DoorSpot> {
  const up = normalize(centre);
  for (const ring of rings) {
    for (let spoke = 0; spoke < SPOKES; spoke++) {
      const outward = rotateAround(anyPerpendicular(up), up, turn + (TAU * spoke) / SPOKES);
      const ground = onSurface(terrain, add(centre, scale(outward, ring)));
      if (!isDry(terrain, ground)) continue;
      for (let facing = 0; facing < FACINGS; facing++) yield { ground, facing: level(rotateAround(outward, up, (TAU * (facing + 0.5)) / FACINGS), normalize(ground)) };
    }
  }
}

function farSpot(from: Vec3, world: MonsterWorld, turn: number): Candidate | null {
  const strangerIsAcross = distanceBetween(from, world.stranger) > length(from);
  return strangerIsAcross
    ? mostLevel(world.terrain, spotsAround(world.stranger, RINGS.beside, world.terrain, turn))
    : mostLevel(world.terrain, spotsAround(scale(from, -1), RINGS.antipode, world.terrain, turn));
}

function openedDoor(monster: Monster, world: MonsterWorld): Door | null {
  const here = mostLevel(world.terrain, spotsAhead(monster, world.terrain));
  const there = here && farSpot(here.spot.ground, world, monster.rng() * TAU);
  return here && there ? { here: here.spot, there: there.spot, openness: 0 } : null;
}

interface Plan {
  readonly toward: Vec3 | null;
  readonly speed: number;
  readonly gaze: Vec3 | null;
  readonly reach: number;
}

const headHeight = (ground: Vec3): Vec3 => add(ground, scale(normalize(ground), 1.6));
const intoDoor = (door: Door, metres: number): Vec3 => add(door.here.ground, scale(door.here.facing, metres));

function planOf(monster: Monster, world: MonsterWorld): Plan {
  const { errand, door, path, waypoint, at } = monster;
  if (errand === 'roam') {
    const goal = path?.waypoints[waypoint];
    return { toward: goal ? sub(goal, at) : null, speed: goal ? MONSTER.pace : 0, gaze: null, reach: 0 };
  }
  if (errand === 'regard') return { toward: sub(world.stranger, at), speed: 0, gaze: headHeight(world.stranger), reach: 0 };
  if (!door) return { toward: null, speed: 0, gaze: null, reach: 0 };
  if (errand === 'enter') return { toward: sub(intoDoor(door, -2), at), speed: MONSTER.pace, gaze: null, reach: 0.25 };
  if (errand === 'leave') return { toward: sub(intoDoor(door, MONSTER.leavesMetres + 2), at), speed: MONSTER.pace, gaze: null, reach: 0 };
  return { toward: sub(door.here.ground, at), speed: 0, gaze: headHeight(door.here.ground), reach: 1 };
}

function roamed(monster: Monster, world: MonsterWorld): Monster {
  const { path, waypoint, at, rng } = monster;
  if (path && waypoint < path.waypoints.length) {
    return distanceBetween(at, path.waypoints[waypoint]!) < MONSTER.arriveMetres ? { ...monster, waypoint: waypoint + 1 } : monster;
  }
  const up = normalize(at);
  const apart = sub(world.stranger, at);
  const away = length(apart);
  const curious = away < MONSTER.followsWithin && away > MONSTER.keepsAway && (monster.spent > monster.patience || rng() < 0.5);
  const wander = rotateAround(monster.heading, up, (rng() - 0.5) * 3);
  const onward = curious ? level(apart, up) : wander;
  const metres = Math.min(MONSTER.goalMetres, curious ? away - MONSTER.keepsAway + 1 : Infinity);
  return { ...monster, path: findPath(world.terrain, { from: at, to: onSurface(world.terrain, add(at, scale(onward, metres))), maxSlope: MONSTER.maxSlope }), waypoint: 1 };
}

const begun = (monster: Monster, errand: Errand): Monster => ({ ...monster, ...NO_PATH, errand, spent: 0 });
const settledIn = (monster: Monster): Monster => ({ ...begun(monster, 'roam'), door: null, patience: between(MONSTER.roamSeconds, monster.rng()) });

function carried(monster: Monster, door: Door, { point, direction }: Carriage): Monster {
  const feet = monster.feet.map((foot) => ({ ...foot, at: point(foot.at), from: point(foot.from) })) as unknown as Monster['feet'];
  return { ...monster, at: point(monster.at), heading: direction(monster.heading), face: direction(monster.face), feet, door: { here: door.there, there: door.here, openness: door.openness } };
}

const summoned = (monster: Monster, world: MonsterWorld): Monster => {
  const door = openedDoor(monster, world);
  return door ? { ...begun(monster, 'summon'), door } : { ...settledIn(monster), patience: MONSTER.retrySeconds };
};

type Turn = (monster: Monster, world: MonsterWorld) => Monster;

const ERRANDS: Readonly<Record<Errand, Turn>> = {
  roam: (monster, world) => {
    const near = distanceBetween(monster.at, world.stranger) < MONSTER.regardsWithin;
    if (near && monster.spent > monster.patience) return begun(monster, 'regard');
    const lonely = distanceBetween(monster.at, world.stranger) > MONSTER.followsWithin;
    if (monster.spent > monster.patience * (lonely ? 1 : MONSTER.mostRoams)) return summoned(monster, world);
    return roamed(monster, world);
  },
  regard: (monster, world) => (monster.spent > MONSTER.regardSeconds ? summoned(monster, world) : monster),
  summon: (monster) => {
    const door = monster.door;
    if (!door) return settledIn(monster);
    const openness = clamped((monster.spent - (MONSTER.summonSeconds - MONSTER.openingSeconds) / 2) / MONSTER.openingSeconds, 0, 1);
    const opened = { ...monster, door: { ...door, openness } };
    return monster.spent > MONSTER.summonSeconds ? begun(opened, 'enter') : opened;
  },
  enter: (monster, world) => {
    const door = monster.door;
    if (!door) return settledIn(monster);
    const isThrough = dot(sub(monster.at, door.here.ground), door.here.facing) <= 0;
    return isThrough ? begun(carried(monster, door, world.through(door)), 'leave') : monster;
  },
  leave: (monster) => {
    const door = monster.door;
    if (!door) return settledIn(monster);
    return dot(sub(monster.at, door.here.ground), door.here.facing) > MONSTER.leavesMetres ? begun(monster, 'close') : monster;
  },
  close: (monster) => {
    if (!monster.door || monster.spent > MONSTER.closeSeconds) return settledIn(monster);
    const openness = clamped(1 - (monster.spent - (MONSTER.closeSeconds - MONSTER.openingSeconds)) / MONSTER.openingSeconds, 0, 1);
    return { ...monster, door: { ...monster.door, openness } };
  },
};

function neutral(at: Vec3, heading: Vec3, side: number, lead: number, terrain: Terrain): Vec3 {
  const right = cross(heading, normalize(at));
  return onSurface(terrain, add(at, add(scale(right, side * MONSTER.hipHalfWidth), scale(heading, lead))));
}

function steppedFeet(monster: Monster, seconds: number, terrain: Terrain): Monster['feet'] {
  const pace = monster.speed / MONSTER.pace;
  const landing = (foot: MonsterFoot): Vec3 => neutral(monster.at, monster.heading, foot.side, MONSTER.stepLead * pace, terrain);
  const strayed = monster.feet.map((foot) => distanceBetween(foot.at, landing(foot)));
  const trigger = MONSTER.settleTrigger + (MONSTER.stepTrigger - MONSTER.settleTrigger) * pace;
  const next = strayed[0]! > strayed[1]! ? 0 : 1;
  const bothDown = monster.feet.every((foot) => foot.swing >= 1);
  return monster.feet.map((foot, index) => {
    if (foot.swing >= 1) return bothDown && index === next && strayed[index]! > trigger ? { ...foot, from: foot.at, swing: 0 } : foot;
    const swing = Math.min(1, foot.swing + seconds / MONSTER.stepSeconds);
    const eased = swing * swing * (3 - 2 * swing);
    const flat = mix(foot.from, landing(foot), eased);
    const lifted = scale(normalize(flat), MONSTER.stepLift * Math.sin(Math.PI * swing));
    return { ...foot, swing, at: swing >= 1 ? onSurface(terrain, flat) : add(flat, lifted) };
  }) as unknown as Monster['feet'];
}

function faced(monster: Monster, gaze: Vec3 | null, seconds: number): Vec3 {
  const up = normalize(monster.at);
  const wanted = gaze ? turnedToward(monster.heading, sub(gaze, monster.at), up, MONSTER.headTurnLimit) : monster.heading;
  return turnedToward(monster.face, wanted, up, MONSTER.headTurnRate * seconds);
}

export function createMonster(around: Vec3, terrain: Terrain, seed: number): Monster {
  const rng = createRng(seed);
  const rings = [MONSTER.nearestStart, 42, 55, 75];
  const start = mostLevel(terrain, spotsAround(around, rings, terrain, rng() * TAU))?.spot ?? { ground: onSurface(terrain, around), facing: anyPerpendicular(normalize(around)) };
  const { ground: at, facing: heading } = start;
  const foot = (side: 1 | -1): MonsterFoot => {
    const down = neutral(at, heading, side, 0, terrain);
    return { side, at: down, from: down, swing: 1 };
  };
  return { at, heading, face: heading, speed: 0, standing: length(at), feet: [foot(-1), foot(1)], reach: 0, errand: 'roam', spent: 0, patience: MONSTER.roamSeconds[0], ...NO_PATH, door: null, rng };
}

const FULL_AHEAD = 0.85;

export function stepMonster(before: Monster, world: MonsterWorld, seconds: number): Monster {
  const monster = ERRANDS[before.errand]({ ...before, spent: before.spent + seconds }, world);
  const { toward, speed: wanted, gaze, reach } = planOf(monster, world);
  const up = normalize(monster.at);
  const heading = toward ? turnedToward(monster.heading, toward, up, MONSTER.turnRate * seconds) : level(monster.heading, up);
  const aligned = toward ? clamped(dot(heading, level(toward, up)) / FULL_AHEAD, 0, 1) ** 2 : 0;
  const speed = nearing(monster.speed, wanted * aligned, MONSTER.acceleration * seconds);
  const at = onSurface(world.terrain, add(monster.at, scale(heading, speed * seconds)));
  const moved = { ...monster, at, heading, speed };
  const feet = steppedFeet(moved, seconds, world.terrain);
  const lowest = Math.min(length(at), ...feet.map((foot) => length(foot.swing < 1 ? foot.from : foot.at)));
  const standing = before.errand === 'enter' && monster.errand === 'leave' ? lowest : monster.standing + (lowest - monster.standing) * (1 - Math.exp(-MONSTER.settleRate * seconds));
  return { ...moved, feet, standing, reach: nearing(monster.reach, reach, seconds * 0.6), face: faced(moved, gaze, seconds) };
}

export function monsterFootfalls(before: Monster, after: Monster): readonly Vec3[] {
  return after.feet.flatMap((foot, index) => (before.feet[index]!.swing < 1 && foot.swing >= 1 ? [foot.at] : []));
}
