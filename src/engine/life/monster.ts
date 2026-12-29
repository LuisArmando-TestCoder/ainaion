/** @central The Wendigo's mind. It rises from brea, walks sadly, stops to regard the character, and leaves through a door it opens in front of itself, sooner if the character comes close. Left alone on the far side it sinks into brea again, sleeps, and rises near the character. With a friend beside it nothing startles it, it strolls longer, and it holds each door open until the friend has come through. ERRANDS says what follows what. As a host it does none of this: it walks up to its guest, opens the one door it was given, lets the guest go through alone, and closes it. A door is only two spots and an opening share here; physics/monster-door.ts turns it into a portal. Its body is wendigo-body.ts, its brea is brea.ts. `turnedInto` gives it another form: it drops into brea and bursts out changed, as fast as METAMORPHOSIS says. Its mind stays the same in either form. The mind only wishes, with a `Plan`; `smoothLegs` carry the Wendigo, and whoever has a body of its own brings its own `Legs`. */
import { add, anyPerpendicular, cross, distanceBetween, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { createRng, type Rng } from '../rng/rng.ts';
import { findPath, type Path, type Terrain } from './pathfinding.ts';
import { onSurface } from './surface.ts';

export const MONSTER = {
  sadPace: 0.5,
  sneakyPace: 0.72,
  hostPace: 0.95,
  acceleration: 0.5,
  turnRate: 0.6,
  roamSeconds: [35, 70],
  strollSeconds: [70, 130],
  holdsDoorFor: 150,
  retrySeconds: 12,
  mostRoams: 2.5,
  regardsWithin: 24,
  startlesWithin: 9,
  keepsAway: 13,
  followsWithin: 130,
  goalMetres: 16,
  arriveMetres: 0.7,
  maxSlope: 0.7,
  regardSeconds: 10,
  summonSeconds: 9,
  openingSeconds: 6,
  entersAt: 0.7,
  hurriesWithin: 2.2,
  hurriedPace: 3.4,
  closeSeconds: 9,
  hostClosesIn: 1.2,
  doorAhead: 5,
  doorBeforeGuest: 3,
  nearestDoor: 2,
  leavesMetres: 5,
  leavesAside: 4.5,
  leavesBy: 20,
  doorFromStranger: 4,
  levelEnough: 0.35,
  turnReluctance: 0.1,
  spreadSeconds: 5,
  emergesAfter: 3.5,
  emergeSeconds: 6,
  standsSeconds: 1.5,
  sleepSeconds: 9,
  firstSleepSeconds: 5,
  wakesAround: [26, 34, 44, 60],
} as const;

export const METAMORPHOSIS = { sinksIn: 0.7, burstsIn: 0.9, standsFor: 3 } as const;

export const FORMS = ['wendigo', 'human'] as const;
export type Form = (typeof FORMS)[number];

export type Errand = 'rise' | 'roam' | 'regard' | 'summon' | 'enter' | 'leave' | 'close' | 'sink' | 'approach' | 'host' | 'turn';

export interface DoorSpot {
  readonly ground: Vec3;
  readonly facing: Vec3;
}

export interface Door {
  readonly here: DoorSpot;
  readonly there: DoorSpot;
  readonly openness: number;
  readonly isClosing?: boolean;
}

export interface Well {
  readonly ground: Vec3;
  readonly age: number;
}

export interface Monster {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly speed: number;
  readonly gaze: Vec3 | null;
  readonly well: Well | null;
  readonly errand: Errand;
  readonly spent: number;
  readonly patience: number;
  readonly held: number;
  readonly path: Path | null;
  readonly waypoint: number;
  readonly door: Door | null;
  readonly isAtEase?: boolean;
  readonly form: Form;
  readonly becomes: Form | null;
  readonly rng: Rng;
}

export interface Carriage {
  readonly point: (world: Vec3) => Vec3;
  readonly direction: (world: Vec3) => Vec3;
}

export interface Guest {
  readonly gate: DoorSpot | null;
  readonly isThrough: boolean;
  readonly leadsBy?: Vec3;
}

export interface Halls extends Terrain {
  readonly holds: (point: Vec3) => boolean;
}

export interface MonsterWorld {
  readonly stranger: Vec3;
  readonly terrain: Terrain;
  readonly halls?: Halls | undefined;
  readonly isFriend?: boolean;
  readonly guest?: Guest | undefined;
  readonly hides?: ((spot: DoorSpot) => boolean) | undefined;
  readonly through: (door: Door) => Carriage;
  readonly legs?: Legs | undefined;
}

export interface Plan {
  readonly toward: Vec3 | null;
  readonly speed: number;
  readonly gaze: Vec3 | null;
}

export type Stance = Pick<Monster, 'at' | 'heading' | 'speed'>;
export type Legs = (monster: Monster, plan: Plan, world: MonsterWorld, seconds: number) => Stance;

const TAU = 2 * Math.PI;
const NO_PATH = { path: null, waypoint: 0 } as const;
const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const nearing = (value: number, goal: number, most: number): number => value + clamped(goal - value, -most, most);
const level = (direction: Vec3, up: Vec3): Vec3 => normalize(tangentPart(direction, up));
const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;
const terrainAt = ({ terrain, halls }: Pick<MonsterWorld, 'terrain' | 'halls'>, point: Vec3): Terrain => (halls?.holds(point) ? halls : terrain);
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

interface Offered {
  readonly spot: DoorSpot;
  readonly reluctance: number;
}

function mostLevel(terrain: Terrain, offers: Iterable<Offered>): Candidate | null {
  let best: Candidate | null = null;
  for (const { spot, reluctance } of offers) {
    const uneven = unevenness(terrain, spot) + reluctance;
    if (uneven < (best?.uneven ?? Infinity)) best = { spot, uneven };
    if (uneven < MONSTER.levelEnough) break;
  }
  return best;
}

const TURNS_FROM_AHEAD = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI];

function* spotsAhead(monster: Pick<Monster, 'at' | 'heading'>, terrain: Terrain, metres: number = MONSTER.doorAhead): Iterable<Offered> {
  const up = normalize(monster.at);
  for (const turn of TURNS_FROM_AHEAD) {
    const onward = rotateAround(monster.heading, up, turn);
    const ground = onSurface(terrain, add(monster.at, scale(onward, metres)));
    yield { spot: { ground, facing: level(scale(onward, -1), normalize(ground)) }, reluctance: Math.abs(turn) * MONSTER.turnReluctance };
  }
}

const RINGS = [0, 14, 30, 50, 75, 105, 140];
const SPOKES = 9;
const FACINGS = 4;

function* spotsAround(centre: Vec3, rings: readonly number[], terrain: Terrain, turn: number): Iterable<Offered> {
  const up = normalize(centre);
  for (const ring of rings) {
    for (let spoke = 0; spoke < SPOKES; spoke++) {
      const outward = rotateAround(anyPerpendicular(up), up, turn + (TAU * spoke) / SPOKES);
      const ground = onSurface(terrain, add(centre, scale(outward, ring)));
      if (!isDry(terrain, ground)) continue;
      for (let facing = 0; facing < FACINGS; facing++) yield { spot: { ground, facing: level(rotateAround(outward, up, (TAU * (facing + 0.5)) / FACINGS), normalize(ground)) }, reluctance: 0 };
    }
  }
}

function* keptClear(offers: Iterable<Offered>, { hides }: MonsterWorld): Iterable<Offered> {
  for (const offer of offers) if (!hides?.(offer.spot)) yield offer;
}

function* keptAway(offers: Iterable<Offered>, { stranger, isFriend }: MonsterWorld): Iterable<Offered> {
  for (const offer of offers) if (isFriend || distanceBetween(offer.spot.ground, stranger) > MONSTER.doorFromStranger) yield offer;
}

function farSpot(from: Vec3, world: MonsterWorld, turn: number): Candidate | null {
  return mostLevel(world.terrain, spotsAround(scale(from, -1), RINGS, world.terrain, turn));
}

function openedDoor(monster: Monster, world: MonsterWorld): Door | null {
  const terrain = terrainAt(world, monster.at);
  const here = mostLevel(terrain, keptAway(keptClear(spotsAhead(monster, terrain), world), world));
  const there = here && farSpot(here.spot.ground, world, monster.rng() * TAU);
  return here && there ? { here: here.spot, there: there.spot, openness: 0 } : null;
}

const asideOf = ({ here: { ground, facing } }: Door): Vec3 => add(ground, add(scale(facing, MONSTER.leavesMetres), scale(cross(normalize(ground), facing), MONSTER.leavesAside)));
const headHeight = (ground: Vec3): Vec3 => add(ground, scale(normalize(ground), 1.6));
const intoDoor = (door: Door, metres: number): Vec3 => add(door.here.ground, scale(door.here.facing, metres));

const isBeside = (monster: Monster, { stranger }: MonsterWorld): boolean => distanceBetween(monster.at, stranger) < MONSTER.startlesWithin;

const STILL_PLAN: Plan = { toward: null, speed: 0, gaze: null };

function planOf(monster: Monster, world: MonsterWorld): Plan {
  const { errand, door, path, waypoint, at } = monster;
  if (errand === 'rise' || errand === 'sink') return STILL_PLAN;
  if (errand === 'turn') return { ...STILL_PLAN, gaze: headHeight(world.stranger) };
  if (errand === 'roam') {
    const goal = path?.waypoints[waypoint];
    return { toward: goal ? sub(goal, at) : null, speed: goal ? MONSTER.sadPace : 0, gaze: null };
  }
  if (errand === 'regard') return { toward: sub(world.stranger, at), speed: 0, gaze: headHeight(world.stranger) };
  if (errand === 'approach') return { toward: sub(world.stranger, at), speed: isBeside(monster, world) ? 0 : MONSTER.hostPace, gaze: headHeight(world.stranger) };
  if (!door) return STILL_PLAN;
  if (errand === 'host') return { toward: sub(door.here.ground, at), speed: 0, gaze: headHeight(world.stranger) };
  if (errand === 'enter') return { toward: sub(intoDoor(door, -2), at), speed: MONSTER.sneakyPace, gaze: null };
  if (errand === 'leave' && world.guest?.leadsBy) return { toward: sub(asideOf(door), at), speed: MONSTER.sneakyPace, gaze: null };
  if (errand === 'leave') return { toward: sub(intoDoor(door, MONSTER.leavesMetres + 2), at), speed: MONSTER.sneakyPace, gaze: null };
  return { toward: sub(door.here.ground, at), speed: 0, gaze: headHeight(door.here.ground) };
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
  const onward = monster.isAtEase ? level(scale(apart, -1), up) : curious ? level(apart, up) : wander;
  const metres = Math.min(MONSTER.goalMetres, curious ? away - MONSTER.keepsAway + 1 : Infinity);
  return { ...monster, path: findPath(world.terrain, { from: at, to: onSurface(world.terrain, add(at, scale(onward, metres))), maxSlope: MONSTER.maxSlope }), waypoint: 1 };
}

const begun = (monster: Monster, errand: Errand): Monster => ({ ...monster, ...NO_PATH, errand, spent: 0, held: 0 });
const settledIn = (monster: Monster): Monster => ({ ...begun(monster, 'roam'), door: null, patience: between(MONSTER.roamSeconds, monster.rng()) });

function carried(monster: Monster, door: Door, { point, direction }: Carriage): Monster {
  return { ...monster, at: point(monster.at), heading: direction(monster.heading), door: { here: door.there, there: door.here, openness: door.openness } };
}

const summoned = (monster: Monster, world: MonsterWorld): Monster => {
  const door = openedDoor(monster, world);
  return door ? { ...begun(monster, 'summon'), door } : { ...settledIn(monster), patience: MONSTER.retrySeconds };
};

const hosted = (monster: Monster, world: MonsterWorld, gate: DoorSpot): Monster => {
  const { stranger, terrain } = world;
  const metres = clamped(distanceBetween(monster.at, stranger) - MONSTER.doorBeforeGuest, MONSTER.nearestDoor, MONSTER.doorAhead);
  const here = mostLevel(terrain, keptClear(spotsAhead(monster, terrain, metres), world));
  return here ? { ...begun(monster, 'summon'), door: { here: here.spot, there: gate, openness: 0 } } : monster;
};

const leading = (monster: Monster, world: MonsterWorld, gate: DoorSpot, leadsBy: Vec3): Monster => {
  if (distanceBetween(world.stranger, leadsBy) < MONSTER.doorBeforeGuest) return monster;
  const terrain = terrainAt(world, monster.at);
  const heading = level(sub(leadsBy, monster.at), normalize(monster.at));
  const here = mostLevel(terrain, keptClear(spotsAhead({ at: monster.at, heading }, terrain, distanceBetween(monster.at, leadsBy)), world));
  return here ? { ...begun(monster, 'summon'), door: { here: here.spot, there: gate, openness: 0 } } : monster;
};

const risen = (monster: Monster, world: MonsterWorld): Monster => {
  const { guest } = world;
  if (!guest) return strolling(monster, world);
  if (!guest.leadsBy) return begun(monster, 'approach');
  return guest.gate ? leading(monster, world, guest.gate, guest.leadsBy) : monster;
};

const RISEN_SECONDS = MONSTER.emergesAfter + MONSTER.emergeSeconds;
const newWell = (monster: Monster): Monster => ({ ...monster, well: { ground: monster.at, age: 0 } });

function awakened(monster: Monster, world: MonsterWorld): Monster {
  const found = mostLevel(world.terrain, spotsAround(world.stranger, MONSTER.wakesAround, world.terrain, monster.rng() * TAU));
  if (!found) return { ...monster, spent: RISEN_SECONDS };
  const { ground } = found.spot;
  return newWell({ ...begun(monster, 'rise'), at: ground, heading: level(sub(world.stranger, ground), normalize(ground)) });
}

export function risingAt(monster: Monster, at: Vec3, toward: Vec3): Monster {
  return newWell({ ...begun(monster, 'rise'), door: null, speed: 0, at, heading: level(sub(toward, at), normalize(at)) });
}

export const lulled = (monster: Monster): Monster => ({ ...begun(monster, 'sink'), door: null, well: null, speed: 0, spent: RISEN_SECONDS });

export const mayTurnInto = ({ form, errand, door }: Monster, wanted: Form): boolean => form !== wanted && door === null && (errand === 'roam' || errand === 'regard');

export const turnedInto = (monster: Monster, wanted: Form): Monster => (mayTurnInto(monster, wanted) ? newWell({ ...begun(monster, 'turn'), speed: 0, becomes: wanted }) : monster);

const turnShare = (spent: number): number => {
  const { sinksIn, burstsIn } = METAMORPHOSIS;
  return spent < sinksIn ? 1 - spent / sinksIn : clamped((spent - sinksIn) / burstsIn, 0, 1);
};

export function riseShare({ errand, spent }: Monster): number {
  if (errand === 'turn') return turnShare(spent);
  const emerged = clamped((spent - MONSTER.emergesAfter) / MONSTER.emergeSeconds, 0, 1);
  return errand === 'rise' ? emerged : errand === 'sink' ? 1 - emerged : 1;
}

const startledBy = (monster: Monster, world: MonsterWorld): boolean => !world.isFriend && !monster.isAtEase && isBeside(monster, world);
const strolling = (monster: Monster, { isFriend }: MonsterWorld): Monster => (isFriend ? { ...settledIn(monster), patience: between(MONSTER.strollSeconds, monster.rng()) } : settledIn(monster));

function isAwaited({ door }: Monster, { stranger, isFriend, guest }: MonsterWorld): boolean {
  if (guest?.leadsBy) return !guest.isThrough;
  return isFriend === true && door !== null && distanceBetween(stranger, door.there.ground) < distanceBetween(stranger, door.here.ground);
}

const openedAfter = (seconds: number): number => clamped((seconds - (MONSTER.summonSeconds - MONSTER.openingSeconds) / 2) / MONSTER.openingSeconds, 0, 1);

type Turn = (monster: Monster, world: MonsterWorld) => Monster;

const ERRANDS: Readonly<Record<Errand, Turn>> = {
  turn: (monster, world) => {
    const { becomes, spent, at } = monster;
    const { sinksIn, burstsIn, standsFor } = METAMORPHOSIS;
    if (becomes && spent >= sinksIn) return { ...monster, form: becomes, becomes: null, heading: level(sub(world.stranger, at), normalize(at)) };
    return spent > sinksIn + burstsIn + standsFor ? strolling(monster, world) : monster;
  },
  rise: (monster, world) => {
    if (monster.spent <= RISEN_SECONDS + MONSTER.standsSeconds) return monster;
    return risen(monster, world);
  },
  approach: (monster, world) => (world.guest?.gate && isBeside(monster, world) ? hosted(monster, world, world.guest.gate) : monster),
  host: (monster, { guest }) => (guest?.isThrough ? begun(monster, 'close') : monster),
  roam: (before, world) => {
    const away = distanceBetween(before.at, world.stranger);
    const monster = before.isAtEase && away > MONSTER.keepsAway ? { ...before, isAtEase: false } : before;
    if (startledBy(monster, world)) return summoned(monster, world);
    const isRestless = monster.spent > monster.patience;
    if (isRestless && away < MONSTER.regardsWithin) return begun(monster, 'regard');
    if (isRestless && away > MONSTER.followsWithin) return monster.speed > 0 ? { ...monster, ...NO_PATH, spent: monster.patience } : newWell(begun(monster, 'sink'));
    return monster.spent > monster.patience * MONSTER.mostRoams ? summoned(monster, world) : roamed(monster, world);
  },
  regard: (monster, world) => {
    return startledBy(monster, world) || monster.spent > MONSTER.regardSeconds ? summoned(monster, world) : monster;
  },
  sink: (monster, world) => (!world.guest && monster.spent > RISEN_SECONDS + MONSTER.sleepSeconds ? awakened(monster, world) : monster),
  summon: (monster, { guest }) => {
    const door = monster.door;
    if (!door) return settledIn(monster);
    const opened = { ...monster, door: { ...door, openness: openedAfter(monster.spent) } };
    if (guest && !guest.leadsBy) return monster.spent > MONSTER.summonSeconds ? begun(opened, 'host') : opened;
    return opened.door.openness < MONSTER.entersAt ? opened : { ...begun(opened, 'enter'), spent: monster.spent };
  },
  enter: (monster, world) => {
    const door = monster.door;
    if (!door) return settledIn(monster);
    const isThrough = dot(sub(monster.at, door.here.ground), door.here.facing) <= 0;
    if (isThrough) return begun(carried(monster, door, world.through(door)), 'leave');
    return { ...monster, door: { ...door, openness: openedAfter(monster.spent) } };
  },
  leave: (monster, { guest }) => {
    const door = monster.door;
    if (!door) return settledIn(monster);
    const hasLeft = guest?.leadsBy ? distanceBetween(monster.at, asideOf(door)) < MONSTER.arriveMetres || monster.spent > MONSTER.leavesBy : dot(sub(monster.at, door.here.ground), door.here.facing) > MONSTER.leavesMetres;
    return hasLeft ? begun(monster, 'close') : monster;
  },
  close: (before, world) => {
    if (world.guest && !world.guest.leadsBy) {
      const openness = 1 - before.spent / MONSTER.hostClosesIn;
      return before.door && openness > 0 ? { ...before, door: { ...before.door, openness } } : { ...newWell(begun(before, 'sink')), door: null };
    }
    const held = before.door !== null && before.held < MONSTER.holdsDoorFor && isAwaited(before, world);
    const monster = held ? { ...before, held: before.held + before.spent, spent: 0 } : before;
    if (!monster.door || monster.spent > MONSTER.closeSeconds) {
      if (!world.guest) return strolling(monster, world);
      return { ...strolling(monster, world), isAtEase: true };
    }
    const openness = clamped(1 - (monster.spent - (MONSTER.closeSeconds - MONSTER.openingSeconds)) / MONSTER.openingSeconds, 0, 1);
    return { ...monster, door: { ...monster.door, openness, isClosing: true } };
  },
};

export function createMonster(around: Vec3, terrain: Terrain, seed: number): Monster {
  const at = onSurface(terrain, around);
  const heading = anyPerpendicular(normalize(at));
  return { at, heading, speed: 0, gaze: null, well: null, errand: 'sink', spent: RISEN_SECONDS + MONSTER.sleepSeconds - MONSTER.firstSleepSeconds, patience: MONSTER.roamSeconds[0], held: 0, ...NO_PATH, door: null, form: 'wendigo', becomes: null, rng: createRng(seed) };
}

const FULL_AHEAD = 0.85;
const aged = (well: Well | null, seconds: number): Well | null => well && { ...well, age: well.age + seconds };

function doorPace({ door, errand }: Monster, { stranger }: MonsterWorld): number {
  const isOpening = door !== null && (errand === 'summon' || errand === 'enter');
  return isOpening && distanceBetween(stranger, door.here.ground) < MONSTER.hurriesWithin ? MONSTER.hurriedPace : 1;
}

export const smoothLegs: Legs = (monster, { toward, speed: wanted }, world, seconds) => {
  const up = normalize(monster.at);
  const heading = toward ? turnedToward(monster.heading, toward, up, MONSTER.turnRate * seconds) : level(monster.heading, up);
  const aligned = toward ? clamped(dot(heading, level(toward, up)) / FULL_AHEAD, 0, 1) ** 2 : 0;
  const speed = nearing(monster.speed, wanted * aligned, MONSTER.acceleration * seconds);
  return { at: onSurface(terrainAt(world, monster.at), add(monster.at, scale(heading, speed * seconds))), heading, speed };
};

export function stepMonster(before: Monster, world: MonsterWorld, seconds: number): Monster {
  const monster = ERRANDS[before.errand]({ ...before, spent: before.spent + seconds * doorPace(before, world), well: aged(before.well, seconds) }, world);
  const plan = planOf(monster, world);
  const legs = (monster.form === 'human' && world.legs) || smoothLegs;
  return { ...monster, ...legs(monster, plan, world, seconds), gaze: plan.gaze };
}
