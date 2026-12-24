/** @central A tiny flock of ships that flies like birds round a small planet. An unseen guide flies from goal to goal, over the viewer and away again, and every ship keeps a place in the formation around the guide, who waits for those left behind. The performers fly those steady courses; what is shown swirls around them (swirl.ts) and surges with the flock's throttle (throttle.ts), and the bank of each ship comes from how its shown path really bends. Height sets speed as an orbit does: low is fast, high is slow. Rooms are looked for ahead of time and steered round; a closed room and the space around each ship are also walls, so no ship is ever inside either. Now and then, when the sky ahead is clear, all ships fly a stunt together (aerobatics.ts). FLOCK holds every number, the count of ships included. */
import { beginStunt, flyStunt, isOver, isSteady, isSteerable, leftEarly, posesOf, STUNT, type Stunt, STUNT_NAMES, staysClear } from './aerobatics.ts';
import { atRest } from './eased.ts';
import { chooseHelm, clampTo, courseOf, type Flight, flownFor, type Outlook, type Pilot, type Shown, steeredBy, type Traffic, turningTo, turnToward, type Wish } from './flight-course.ts';
import { type Formation, nextFormation, shipPlaces, shipRings } from './formation.ts';
import { danced, type Dancer, dancerAt, ledTo, swingOf, swungFrom, twirlAt } from './swirl.ts';
import { dashing, isSteadyThrottle, nextThrottle, openThrottle, steadied, type Throttle, THROTTLE, throttleAhead } from './throttle.ts';
import { type Capsule, gapTo, nearestOn } from '../math/capsule.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { createRng, type Rng } from '../rng/rng.ts';

export const FLOCK = {
  ships: 7,
  scale: 0.8,
  lowest: 550,
  highest: 604,
  overheadHeights: [552, 558],
  awayHeights: [568, 580],
  orbitSpeed: 38,
  orbitRadius: 555,
  orbitLaw: 5,
  speedEase: 0.6,
  catchingUp: 0.22,
  hurry: [-14, 14],
  strayMetres: 110,
  strayHurry: 20,
  waitsFor: [60, 200],
  waitsBy: 0.35,
  dashesWithin: 150,
  aimAhead: 70,
  turnEagerness: 1.1,
  guideEagerness: 0.4,
  neverNearer: 24,
  elbowRoom: 5,
  shieldMetres: 2,
  givesWay: 16,
  givesWayWithin: 37,
  bankHeft: 9,
  bankEase: 6,
  slipEase: 1.6,
  shyWithin: 36,
  shyAheadSeconds: [0, 0.3, 0.6],
  shySpeed: 34,
  shyOfRooms: 18,
  hurriesFromRooms: 60,
  shyEase: 5,
  reachedMetres: 90,
  patienceSeconds: 90,
  overheadAside: [30, 90],
  asideGrows: 0.5,
  goalTries: 16,
  awayRadians: [1.5, 2.3],
  awayTurn: 0.8,
  startsAway: 0.75,
  greetedLookingUp: 0.6,
  jumpSeconds: 0.5,
} as const;

export const SHIP_PILOT: Pilot = { hardestTurn: 0.45, turnChoices: 7, passMetres: [0, 28, -28], lookAheadSeconds: 6, turnsForSeconds: 2.5, roomToSpare: 22 };
export const GUIDE_PILOT: Pilot = { hardestTurn: 0.26, turnChoices: 13, passMetres: [0], lookAheadSeconds: 12, turnsForSeconds: 12, roomToSpare: 110 };

export interface Performer extends Flight {
  readonly dancer: Dancer;
  readonly slip: Vec3;
  readonly shove: Vec3;
}

export interface ShownShip {
  readonly at: Vec3;
  readonly velocity: Vec3;
  readonly lean: Vec3;
  readonly up: Vec3;
}

export interface FlockGoal {
  readonly kind: 'overhead' | 'away';
  readonly aside: number;
  readonly bearing: number;
  readonly place: Vec3;
  readonly height: number;
  readonly since: number;
}

export interface ShipFlock {
  readonly ships: readonly ShownShip[];
  readonly performers: readonly Performer[];
  readonly throttle: Throttle;
  readonly guide: Flight;
  readonly goal: FlockGoal;
  readonly formation: Formation;
  readonly seconds: number;
  readonly turns: number;
  readonly planner: number;
  readonly stunt: Stunt | null;
  readonly nextStunt: number;
  readonly stuntsFlown: number;
}

export interface FlockSurroundings {
  readonly seconds: number;
  readonly viewer: Vec3;
  readonly closed: readonly Capsule[];
  readonly shunned: readonly Capsule[];
  readonly closingSoon: readonly Capsule[];
}

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const SEARCH_BEARINGS = 24;
const FIRST_GLANCE = 0.02;
const ZERO: Vec3 = [0, 0, 0];
const HEIGHTS = [FLOCK.lowest, FLOCK.highest] as const;

const within = ([least, most]: readonly [number, number], share: number): number => least + (most - least) * share;
const chanceFor = (turns: number): Rng => createRng(turns + 1);
const easing = (rate: number, seconds: number): number => 1 - Math.exp(-rate * seconds);
const roomsAround = ({ closed, shunned }: FlockSurroundings): readonly Capsule[] => [...closed, ...shunned];
const roomAt = (rooms: readonly Capsule[], point: Vec3): number => rooms.reduce((least, room) => Math.min(least, gapTo(room, point)), Infinity);

export function orbitSpeedAt(height: number): number {
  return FLOCK.orbitSpeed * (FLOCK.orbitRadius / height) ** FLOCK.orbitLaw;
}

function besides(up: Vec3, bearing: number, radians: number): Vec3 {
  return rotateAround(up, rotateAround(anyPerpendicular(up), up, bearing), radians);
}

function overheadPlace(viewer: Vec3, { aside, bearing, height }: Pick<FlockGoal, 'aside' | 'bearing' | 'height'>): Vec3 {
  return scale(besides(normalize(viewer), bearing, aside / height), height);
}

function possibleGoal(kind: FlockGoal['kind'], guide: Flight, { viewer, seconds }: FlockSurroundings, chance: Rng, tries: number): FlockGoal {
  const wider = 1 + tries * FLOCK.asideGrows;
  if (kind === 'overhead') {
    const spot = { aside: within(FLOCK.overheadAside, chance()) * wider, bearing: chance() * 2 * Math.PI, height: within(FLOCK.overheadHeights, chance()) };
    return { kind, ...spot, place: overheadPlace(viewer, spot), since: seconds };
  }
  const up = normalize(guide.at);
  const turned = rotateAround(guide.nose, up, (chance() * 2 - 1) * FLOCK.awayTurn * wider);
  const height = within(FLOCK.awayHeights, chance());
  return { kind, aside: 0, bearing: 0, height, since: seconds, place: scale(rotateAround(up, cross(up, turned), within(FLOCK.awayRadians, chance())), height) };
}

function nextGoal(kind: FlockGoal['kind'], guide: Flight, around: FlockSurroundings, chance: Rng): FlockGoal {
  const goals = Array.from({ length: FLOCK.goalTries }, (_, tries) => possibleGoal(kind, guide, around, chance, tries));
  const rooms = [...roomsAround(around), ...around.closingSoon];
  return goals.find(({ place }) => roomAt(rooms, place) > GUIDE_PILOT.roomToSpare) ?? goals.reduce((best, goal) => (roomAt(rooms, goal.place) > roomAt(rooms, best.place) ? goal : best));
}

function levelFlight(at: Vec3, toward: Vec3): Flight {
  const height = length(at);
  return { at, nose: normalize(tangentPart(toward, normalize(at))), speed: orbitSpeedAt(height), turn: atRest(0), height: atRest(height) };
}

export function createShipFlock(around: FlockSurroundings, turns = 0, count: number = FLOCK.ships): ShipFlock {
  const viewerUp = normalize(around.viewer);
  const rooms = roomsAround(around);
  const chance = chanceFor(turns);
  const starts = Array.from({ length: SEARCH_BEARINGS }, (_, index) => scale(besides(viewerUp, (index + turns) * GOLDEN_TURN, FLOCK.startsAway), FLOCK.overheadHeights[1]));
  const start = starts.find((point) => roomAt(rooms, point) > GUIDE_PILOT.roomToSpare) ?? starts.reduce((best, point) => (roomAt(rooms, point) > roomAt(rooms, best) ? point : best));
  const guide = levelFlight(start, viewerUp);
  const formation = nextFormation(around.seconds, chance);
  const rings = shipRings(count, formation);
  const performers = shipPlaces(count, formation).map((place, index): Performer => ({ ...levelFlight(placeAround(guide, place), guide.nose), dancer: dancerAt(place, rings[index]!), slip: ZERO, shove: ZERO }));
  const now = around.seconds;
  const ships = performers.map((performer): ShownShip => {
    const at = swung(performer, now);
    const before = swung({ ...performer, at: add(performer.at, scale(performer.nose, -performer.speed * FIRST_GLANCE)) }, now - FIRST_GLANCE);
    return { at, velocity: scale(sub(at, before), 1 / FIRST_GLANCE), lean: normalize(at), up: normalize(at) };
  });
  return { ships, performers, throttle: openThrottle(now), guide, formation, goal: nextGoal('overhead', guide, around, chance), seconds: now, turns, planner: 0, stunt: null, nextStunt: now + within(STUNT.everySeconds, chance()), stuntsFlown: turns };
}

function swung({ at, nose, dancer, slip }: Pick<Performer, 'at' | 'nose' | 'dancer' | 'slip'>, seconds: number): Vec3 {
  return add(swungFrom(at, nose, swingOf(dancer, seconds)), slip);
}

function shownAhead({ dancer, slip }: Performer, now: number): Shown {
  return ({ at, nose }, later) => swung({ at, nose, dancer: danced(dancer, later), slip: scale(slip, Math.exp(-FLOCK.slipEase * later)) }, now + later);
}

function placeAround({ at, nose }: Flight, [aside, above, onward]: Vec3): Vec3 {
  const up = normalize(at);
  const level = add(at, add(scale(cross(up, nose), aside), scale(nose, onward)));
  return scale(normalize(level), clampTo(length(at) + above, HEIGHTS));
}

function wishToKeep(ship: Flight, place: Vec3, guide: Flight): Wish {
  const aim = tangentPart(sub(add(place, scale(guide.nose, FLOCK.aimAhead)), ship.at), normalize(ship.at));
  return { ...turningTo(turnToward(ship, aim), FLOCK.turnEagerness, guide.turn.value, SHIP_PILOT.hardestTurn), height: length(place) };
}

function wishToReach(guide: Flight, { place, height }: FlockGoal): Wish {
  const angle = turnToward(guide, tangentPart(place, normalize(guide.at)));
  return { ...turningTo(angle, FLOCK.guideEagerness, 0, GUIDE_PILOT.hardestTurn), height };
}

function plannedShips({ performers, planner, throttle, guide, seconds }: ShipFlock, places: readonly Vec3[], rooms: readonly Capsule[]): readonly Performer[] {
  const self = performers[planner]!;
  const outlook: Outlook = { turn: guide.turn.value, speed: guide.speed, throttle: (later) => throttleAhead(throttle, seconds, later).value };
  const others = performers.filter((_, index) => index !== planner).map((other) => courseOf(other, SHIP_PILOT, outlook, shownAhead(other, seconds)));
  const traffic: Traffic = { rooms, others, neverNearer: FLOCK.neverNearer + FLOCK.shieldMetres, elbowRoom: FLOCK.elbowRoom, heights: HEIGHTS, outlook, shown: shownAhead(self, seconds) };
  const helm = chooseHelm(self, wishToKeep(self, places[planner]!, guide), SHIP_PILOT, traffic);
  return performers.map((each, index) => (index === planner ? { ...each, ...steeredBy(each, helm) } : each));
}

function plannedGuide({ guide, throttle, seconds }: ShipFlock, goal: FlockGoal, rooms: readonly Capsule[]): Flight {
  const outlook: Outlook = { turn: 0, speed: guide.speed, throttle: (later) => throttleAhead(throttle, seconds, later).value };
  const traffic: Traffic = { rooms, others: [], neverNearer: 0, elbowRoom: 1, heights: HEIGHTS, outlook, shown: ({ at }) => at };
  return steeredBy(guide, chooseHelm(guide, wishToReach(guide, goal), GUIDE_PILOT, traffic));
}

function hasCorridor(guide: Flight, throttle: Throttle, now: number, rooms: readonly Capsule[]): boolean {
  const pilot: Pilot = { ...GUIDE_PILOT, lookAheadSeconds: THROTTLE.corridorSeconds };
  const course = courseOf(guide, pilot, { turn: 0, speed: guide.speed, throttle: (later) => throttleAhead(throttle, now, later).value }, ({ at }) => at);
  return course.every((at) => roomAt(rooms, at) > GUIDE_PILOT.roomToSpare);
}

const isTogether = ({ performers, guide }: ShipFlock): boolean => performers.every(({ at }) => distanceBetween(at, guide.at) < FLOCK.dashesWithin);

function throttleNow(flock: ShipFlock, around: FlockSurroundings): Throttle {
  const { throttle, guide, nextStunt } = flock;
  const now = around.seconds;
  if (now < throttle.until) return throttle;
  if (now >= nextStunt && !throttle.isDash) return steadied(throttle, now);
  const chance = chanceFor(Math.floor(now * 10));
  const dash = dashing(throttle, now);
  const wantsDash = !throttle.isDash && isTogether(flock) && chance() < THROTTLE.dashChance;
  return wantsDash && hasCorridor(guide, dash, now, roomsAround(around)) ? dash : nextThrottle(throttle, now, chance);
}

function givingWay(self: number, ships: readonly ShownShip[], nose: Vec3): number {
  const { at } = ships[self]!;
  return ships.reduce((sum, other, index) => {
    const away = distanceBetween(at, other.at);
    if (index === self || away >= FLOCK.givesWayWithin) return sum;
    return sum + (dot(sub(at, other.at), nose) / away) * (1 - away / FLOCK.givesWayWithin) * FLOCK.givesWay;
  }, 0);
}

function shyAway(self: number, ships: readonly ShownShip[]): Vec3 {
  const { at, velocity } = ships[self]!;
  return ships.reduce((sum, other, index) => {
    if (index === self) return sum;
    const apart = FLOCK.shyAheadSeconds.map((later) => add(sub(at, other.at), scale(sub(velocity, other.velocity), later)));
    const closest = apart.reduce((least, each) => (length(each) < length(least) ? each : least));
    const near = clampTo((FLOCK.shyWithin - length(closest)) / (FLOCK.shyWithin - FLOCK.neverNearer), [0, 1]);
    return near > 0 ? add(sum, scale(normalize(closest), near * near * FLOCK.shySpeed)) : sum;
  }, ZERO);
}

function shyOfRooms({ at, velocity }: ShownShip, rooms: readonly Capsule[]): Vec3 {
  const spots = FLOCK.shyAheadSeconds.map((later) => add(at, scale(velocity, later)));
  return rooms.reduce((sum, room) => {
    const closest = spots.reduce((least, spot) => (gapTo(room, spot) < gapTo(room, least) ? spot : least));
    const near = clampTo(1 - gapTo(room, closest) / FLOCK.shyOfRooms, [0, 1]);
    return near > 0 ? add(sum, scale(normalize(sub(at, nearestOn(room, at))), near * near * FLOCK.hurriesFromRooms)) : sum;
  }, ZERO);
}

function flown(performer: Performer, ahead: number, place: Vec3, guide: Flight, throttle: number, seconds: number): Performer {
  const behind = clampTo(dot(sub(place, performer.at), performer.nose) * FLOCK.catchingUp + ahead, FLOCK.hurry) + clampTo((distanceBetween(place, performer.at) - FLOCK.strayMetres) * FLOCK.catchingUp, [0, FLOCK.strayHurry]);
  const alongside = (guide.speed * orbitSpeedAt(performer.height.value)) / orbitSpeedAt(guide.height.value);
  const speed = performer.speed + (alongside + behind / Math.max(1, throttle) - performer.speed) * easing(FLOCK.speedEase, seconds);
  return { ...performer, ...flownFor({ ...performer, speed: speed * throttle }, seconds), speed };
}

function nudged(performer: Performer, by: Vec3): Performer {
  const at = add(performer.at, by);
  return { ...performer, at, height: { ...performer.height, value: length(at) } };
}

function neverTouching(spots: readonly Vec3[]): readonly Vec3[] {
  return spots.reduce<readonly Vec3[]>((placed, spot) => {
    const at = placed.reduce((kept, other) => {
      const away = distanceBetween(kept, other);
      return away >= FLOCK.neverNearer ? kept : add(other, scale(normalize(sub(kept, other)), FLOCK.neverNearer));
    }, spot);
    return [...placed, at];
  }, []);
}

function keptOutside(spot: Vec3, closed: readonly Capsule[]): Vec3 {
  return closed.reduce((kept, room) => {
    if (gapTo(room, kept) >= 0) return kept;
    const inside = nearestOn(room, kept);
    return add(inside, scale(normalize(sub(kept, inside)), room.radius));
  }, spot);
}

function seenFlying(before: ShownShip, at: Vec3, top: Vec3, index: number, now: number, seconds: number): ShownShip {
  const velocity = scale(sub(at, before.at), 1 / seconds);
  const nose = normalize(velocity);
  const level = scale(normalize(at), dot(velocity, velocity) / length(at));
  const pull = add(scale(sub(velocity, before.velocity), 1 / seconds), level);
  const leaning = normalize(add(scale(top, FLOCK.bankHeft), sub(pull, scale(nose, dot(pull, nose)))));
  const rolled = easing(FLOCK.bankEase, seconds);
  const lean = normalize(add(scale(before.lean, 1 - rolled), scale(leaning, rolled)));
  return { at, velocity, lean, up: rotateAround(lean, nose, twirlAt(index, now)) };
}

function stuntNow({ performers, guide, formation, throttle, nextStunt, stuntsFlown }: ShipFlock, places: readonly Vec3[], around: FlockSurroundings): Stunt | null {
  const isDue = around.seconds >= nextStunt && isSteadyThrottle(throttle) && distanceBetween(guide.at, around.viewer) < STUNT.seenWithinMetres;
  if (!isDue || !performers.every((performer, index) => isSteady(performer, places[index]!))) return null;
  const shape = shipPlaces(performers.length, formation);
  const inTurn = STUNT_NAMES.map((_, index) => STUNT_NAMES[(stuntsFlown + index) % STUNT_NAMES.length]!);
  const paced = [...performers, guide].map((flight): Flight => ({ ...flight, speed: flight.speed * throttle.speed.value }));
  const shown = performers.map((performer) => shownAhead(performer, around.seconds));
  return inTurn.map((name) => beginStunt(name, paced.slice(0, -1), shape, paced.at(-1)!)).find((stunt) => staysClear(stunt, [...roomsAround(around), ...around.closingSoon], FLOCK.neverNearer, shown, STUNT.surelyClear)) ?? null;
}

function stepStunt(flock: ShipFlock, before: Stunt, around: FlockSurroundings, seconds: number): ShipFlock {
  const now = around.seconds;
  const flying = flyStunt(before, seconds);
  const planner = (flock.planner + 1) % (flock.ships.length + 1);
  const dancing = flock.performers.map((performer): Performer => ({ ...performer, dancer: danced(performer.dancer, seconds), slip: scale(performer.slip, Math.exp(-FLOCK.slipEase * seconds)) }));
  const mayGoOn = planner !== 0 || !isSteerable(flying) || staysClear(flying, roomsAround(around), FLOCK.neverNearer, dancing.map((performer) => shownAhead(performer, now)));
  const stunt = mayGoOn && !isOver(flying) ? flying : null;
  const poses = posesOf(flying);
  const pace = flock.throttle.speed.value;
  const onStage = dancing.map((performer, index): Performer => ({ ...performer, at: poses[index]!.at, nose: flying.flyers[index]!.level.nose }));
  const spots = onStage.map((performer) => swung(performer, now));
  const ships = flock.ships.map((ship, index) => seenFlying(ship, spots[index]!, poses[index]!.top, index, now, seconds));
  if (stunt) return { ...flock, ships, performers: onStage, guide: flying.guide.level, stunt, planner, seconds: now };
  const performers = onStage.map((performer, index): Performer => {
    const pose = poses[index]!;
    const level = leftEarly(pose, turnBetween(performer, flock.performers[index]!, seconds));
    const left = { ...performer, ...level, speed: level.speed / pace };
    return { ...left, slip: add(left.slip, sub(spots[index]!, swung(left, now))) };
  });
  const { level } = flying.guide;
  const chance = chanceFor(Math.floor(now));
  return { ...flock, ships, performers, guide: { ...level, speed: level.speed / pace }, stunt, planner, seconds: now, stuntsFlown: flock.stuntsFlown + 1, nextStunt: now + within(STUNT.everySeconds, chance()) };
}

export function without(flock: ShipFlock, leaving: number): ShipFlock {
  const staying = flock.ships.length - leaving;
  const stunt = flock.stunt && { ...flock.stunt, flyers: flock.stunt.flyers.slice(0, staying) };
  return { ...flock, ships: flock.ships.slice(0, staying), performers: flock.performers.slice(0, staying), stunt, planner: Math.min(flock.planner, staying) };
}

export const askedForStunt = (flock: ShipFlock): ShipFlock => ({ ...flock, nextStunt: 0 });
export const askedForFormation = (flock: ShipFlock): ShipFlock => ({ ...flock, formation: { ...flock.formation, until: 0 } });

function patience({ performers, guide, formation }: ShipFlock): number {
  const places = shipPlaces(performers.length, formation);
  const furthest = performers.reduce((most, ship, index) => Math.max(most, distanceBetween(ship.at, placeAround(guide, places[index]!))), 0);
  const [near, far] = FLOCK.waitsFor;
  return 1 - FLOCK.waitsBy * clampTo((furthest - near) / (far - near), [0, 1]);
}

function turnBetween(after: Flight, before: Flight, seconds: number): number {
  return clampTo(turnToward(before, after.nose) / seconds, [-STUNT.leavingTurn, STUNT.leavingTurn]);
}

function goalNow({ guide, goal, turns }: ShipFlock, around: FlockSurroundings): Pick<ShipFlock, 'goal' | 'turns'> {
  const here = goal.kind === 'overhead' ? { ...goal, place: overheadPlace(around.viewer, goal) } : goal;
  const reached = distanceBetween(guide.at, here.place) < FLOCK.reachedMetres;
  const blocked = roomAt(roomsAround(around), here.place) < 0;
  if (!reached && !blocked && around.seconds - goal.since < FLOCK.patienceSeconds) return { goal: here, turns };
  return { goal: nextGoal(goal.kind === 'overhead' ? 'away' : 'overhead', guide, around, chanceFor(turns + 1)), turns: turns + 1 };
}

export function summoned(flock: ShipFlock, around: FlockSurroundings): ShipFlock {
  return createShipFlock(around, flock.turns + 1, flock.ships.length);
}

export function stepShipFlock(flock: ShipFlock, around: FlockSurroundings, seconds: number): ShipFlock {
  if (Math.abs(around.seconds - flock.seconds) > FLOCK.jumpSeconds) return summoned(flock, around);
  return flock.stunt ? stepStunt(flock, flock.stunt, around, seconds) : stepLevel(flock, around, seconds);
}

function stepLevel(before: ShipFlock, around: FlockSurroundings, seconds: number): ShipFlock {
  const now = around.seconds;
  const { goal, turns } = goalNow(before, around);
  const rooms = roomsAround(around);
  const formation = now < before.formation.until ? before.formation : nextFormation(now, chanceFor(Math.floor(now)), before.formation);
  const opened = throttleNow(before, around);
  const throttle: Throttle = { ...opened, speed: throttleAhead(opened, now, seconds) };
  const flock = { ...before, throttle: opened, formation };
  const guidesTurn = flock.planner === flock.ships.length;
  const steered = guidesTurn ? plannedGuide(flock, goal, [...rooms, ...around.closingSoon]) : flock.guide;
  const guideSpeed = orbitSpeedAt(steered.height.value) * patience(flock);
  const pace = (opened.speed.value + throttle.speed.value) / 2;
  const guide = { ...flownFor({ ...steered, speed: guideSpeed * pace }, seconds), speed: guideSpeed };
  const shape = shipPlaces(flock.ships.length, formation);
  const rings = shipRings(flock.ships.length, formation);
  const places = shape.map((place) => placeAround(guide, place));
  const planned = guidesTurn ? flock.performers : plannedShips(flock, places, rooms);
  const moved = planned.map((performer, index): Performer => {
    const next = flown(performer, givingWay(index, flock.ships, performer.nose), places[index]!, guide, pace, seconds);
    const eased = easing(FLOCK.shyEase, seconds);
    const shove = add(scale(performer.shove, 1 - eased), scale(add(shyAway(index, flock.ships), shyOfRooms(flock.ships[index]!, around.closed)), eased));
    return { ...nudged(next, scale(shove, seconds)), shove, dancer: danced(ledTo(performer.dancer, shape[index]!, rings[index]!), seconds), slip: scale(performer.slip, Math.exp(-FLOCK.slipEase * seconds)) };
  });
  const wished = moved.map((performer) => swung(performer, now));
  const spots = neverTouching(wished).map((spot) => keptOutside(spot, around.closed));
  const performers = moved.map((performer, index) => (spots[index] === wished[index] ? performer : nudged(performer, sub(spots[index]!, wished[index]!))));
  const ships = flock.ships.map((ship, index) => seenFlying(ship, spots[index]!, normalize(spots[index]!), index, now, seconds));
  const flying: ShipFlock = { ...flock, ships, performers, throttle, guide, goal, turns, seconds: now, planner: (flock.planner + 1) % (ships.length + 1) };
  return guidesTurn ? { ...flying, stunt: stuntNow(flying, places, around) } : flying;
}

export const SHIP_FLOATS = 20;

export function shipAxes({ velocity, up }: ShownShip): Readonly<Record<'side' | 'top' | 'nose', Vec3>> {
  const nose = normalize(velocity);
  const side = normalize(cross(up, nose));
  return { side, top: cross(nose, side), nose };
}

export function packShips(ships: readonly ShownShip[], target: Float32Array): number {
  ships.forEach((ship, index) => {
    const { side, top, nose } = shipAxes(ship);
    const size = FLOCK.scale;
    target.set([...scale(side, size), 0, ...scale(top, size), 0, ...scale(nose, size), 0, ...ship.at, 1, ...ship.velocity, index], index * SHIP_FLOATS);
  });
  return ships.length;
}
