/** @central Holds every seat, bed and table of both hotels to its word, on the ground the game itself walks on there: somebody in the room finds a way to it past whatever else was set down, and one of each kind is used from the first step to the last without a leap or a forced joint. Every small thing can be reached where it stands, and is put down as smoothly as it was taken up. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOINTS } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { type Accepting, PERSON, SMALL_THING } from '../src/engine/mappings/levels/index.ts';
import { distanceBetween, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { type Caverns, createHandling, createHighland, createSeating, createSimulation, type Ground, type Simulation, withHighland } from '../src/engine/physics/index.ts';
import { roomToStand } from '../src/engine/physics/way-round.ts';
import { besideOther, NO_BRIDGES } from '../src/engine/world/bridges/index.ts';
import type { Cell } from '../src/engine/world/burrow/index.ts';
import { type Hotel, hotelGround, hotelRests, HOTELS, hotelsLaid, type HotelSpot, smallThingsOf, worldOfHotel } from '../src/engine/world/hotel/index.ts';
import { PLANET, rootSpace } from '../src/engine/world/index.ts';
import type { LaidPlace } from '../src/engine/world/laid-things.ts';
import { restsIn } from '../src/engine/world/resting-places.ts';
import { hotelFlesh } from '../src/engine/mesh/index.ts';

const STEP = 1 / 60;
const STILL = { forward: 0, turn: 0 };
const ROUND = 16;
const OFF_THE_EDGE = [0.75, 1.05, 1.35] as const;
const NARROW = 0.25;
const BODY = [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]] as const;
const MOST = { seconds: 9.5, leap: 0.23, forced: 3, forcedFrom: 0.3 } as const;
const USED: readonly string[] = ['the tea room', 'the library', "the captain's cabin", "the weaver's room", 'the belly of the whale', 'the balloon room', 'the plum bedroom', 'the fireside'];

const TAKEN: readonly string[] = ['bell', 'plate', 'mantel clock', 'vase', 'cup'];
const ARM = [0.6, 0.8, 1.05] as const;

const NO_CAVES: Caverns = {
  open: () => undefined, isOpen: () => false, rests: () => [], attend: () => undefined, leave: () => undefined, holds: () => false, isBeneath: () => false, dripped: () => [], falling: () => undefined,
  withCaves: (land) => land, halls: { holds: () => false, under: () => ({ radius: 0 }), waterRadius: 0 }, sight: (open) => open, placeAt: () => undefined,
};
const bare: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const space = rootSpace({ foot: scale(normalize([0.3, 0.8, 0.4]), PLANET.radius), inward: [0.2, 0.1, 1] });
const beneath = withHighland(NO_CAVES, createHighland(space, undefined, besideOther(NO_BRIDGES, hotelGround(space, hotelFlesh))));

interface Place {
  readonly hotel: Hotel;
  readonly cell: Cell;
  readonly accepting: Accepting;
}

const places: readonly Place[] = HOTELS.flatMap((hotel) => hotel.cells.flatMap((cell) => hotel.furniture.get(cell.name)!.accepts.filter(({ takes }) => takes === PERSON).map((accepting) => ({ hotel, cell, accepting }))));
const told = ({ hotel, cell, accepting: { how, where } }: Place): string => `${hotel.name}, ${cell.name}: ${how.does} at ${where.at.map((metres) => metres.toFixed(1)).join()}`;

function spotsRound({ cell: { low, high }, accepting: { where: { at: [x, , z], turn, deep, half } } }: Place): readonly HotelSpot[] {
  return OFF_THE_EDGE.flatMap((out) => Array.from({ length: ROUND }, (_, nth): HotelSpot => {
    const away = (nth / ROUND) * 2 * Math.PI;
    const far = Math.min(Math.abs(deep / Math.cos(away)), Math.abs(half / Math.sin(away))) + out;
    return [x + Math.cos(turn + away) * far, low[1], z + Math.sin(turn + away) * far];
  })).filter(([ahead, , aside]) => ahead > low[0] + NARROW && ahead < high[0] - NARROW && aside > low[2] + NARROW && aside < high[2] - NARROW);
}

function isOpenAt(ground: Ground, { hotel, spot: [x, y, z] }: { readonly hotel: Hotel; readonly spot: HotelSpot }): boolean {
  const frame = hotel.frameIn(space);
  const hasRoom = roomToStand(ground, Math.hypot(...worldOfHotel(frame, [x, y, z])));
  return BODY.every(([ahead, aside]) => hasRoom(worldOfHotel(frame, [x + ahead, y, z + aside])));
}

function standingBy(place: Place): { readonly ground: Ground; readonly at: Vec3 } | undefined {
  const frame = place.hotel.frameIn(space);
  const seating = createSeating(() => restsIn(frame, [place.accepting]));
  for (const spot of spotsRound(place)) {
    const at = worldOfHotel(frame, spot);
    beneath.attend(at);
    const ground = beneath.withCaves(bare);
    if (isOpenAt(ground, { hotel: place.hotel, spot }) && seating.choose(at, ground)) return { ground, at };
  }
  return undefined;
}

test('every seat and every bed of both hotels can be walked up to', () => {
  assert.ok(places.length > 70, `${places.length} places`);
  assert.deepEqual(places.filter((place) => !standingBy(place)).map(told), []);
});

function visitorAt(at: Vec3, ahead: Vec3, laid: readonly LaidPlace[] = []): Simulation {
  let simulation: Simulation | null = null;
  const stands = (): Vec3 => simulation?.walker().position ?? at;
  const indoors = beneath.withCaves(bare, stands, () => true);
  simulation = createSimulation(indoors, normalize(at), ahead, undefined, undefined, undefined, undefined, undefined, createSeating(() => hotelRests(space)), undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createHandling(laid));
  return simulation;
}

function leapsWhile(simulation: Simulation, isDone: () => boolean): { readonly seconds: number; readonly leap: number; readonly forced: number } {
  let [seconds, leap, forced, body] = [0, 0, 0, simulation.body()];
  while (!isDone() && seconds < 14) {
    simulation.step(STILL, STEP);
    seconds += STEP;
    const next = simulation.body();
    leap = Math.max(leap, ...JOINTS.map((joint) => distanceBetween(next[joint], body[joint])));
    if (simulation.seating.share() > MOST.forcedFrom) forced = Math.max(forced, worstExcess(next).degrees);
    body = next;
  }
  return { seconds, leap, forced };
}

test('he walks up to one place in each of these rooms, settles on it and gets up again', () => {
  for (const name of USED) {
    const place = places.find(({ cell }) => cell.name === name)!;
    const { at } = standingBy(place)!;
    const simulation = visitorAt(at, place.hotel.frameIn(space).ahead);
    for (let step = 0; step < 20; step++) simulation.step(STILL, STEP);
    assert.ok(simulation.tendAtHand(), told(place));
    const down = leapsWhile(simulation, () => simulation.seating.share() === 1);
    assert.ok(down.seconds < MOST.seconds && down.leap < MOST.leap && down.forced < MOST.forced, `${told(place)}: ${down.seconds.toFixed(1)} s, ${down.leap.toFixed(2)} m, ${down.forced.toFixed(0)} degrees`);
    assert.ok(simulation.tendAtHand());
    const up = leapsWhile(simulation, () => simulation.isOnFoot() && !simulation.seating.isSeated());
    assert.ok(up.leap < MOST.leap && up.seconds < MOST.seconds, `${told(place)}: ${up.leap.toFixed(2)} m getting up`);
  }
});

interface Small {
  readonly name: string;
  readonly at: HotelSpot;
  readonly cell: Cell;
  readonly hotel: Hotel;
  readonly alone: LaidPlace;
}

const laid = hotelsLaid(space);
const small: readonly Small[] = HOTELS.flatMap((hotel, nth) => smallThingsOf(hotel.furniture).map((thing): Small => {
  const place = laid[nth]!;
  const others = place.things.filter(({ at }) => at !== thing.at);
  return { name: thing.name, at: thing.at, cell: hotel.cellNamed(thing.cell), hotel, alone: { ...place, things: place.things.filter(({ at }) => at === thing.at), fast: [...place.fast, ...others] } };
}));

function takerOf({ at, cell, hotel, alone }: Small): { readonly at: Vec3; readonly ahead: Vec3 } | undefined {
  const frame = hotel.frameIn(space);
  const foot = worldOfHotel(frame, [at[0], cell.low[1], at[2]]);
  for (const far of ARM) for (let nth = 0; nth < ROUND; nth++) {
    const away = (nth / ROUND) * 2 * Math.PI;
    const spot: HotelSpot = [at[0] + Math.cos(away) * far, cell.low[1], at[2] + Math.sin(away) * far];
    const stands = worldOfHotel(frame, spot);
    beneath.attend(stands);
    const ground = beneath.withCaves(bare);
    const ahead = normalize(sub(foot, stands));
    if (isOpenAt(ground, { hotel, spot }) && createHandling([alone]).choose({ ...visitorAt(stands, ahead).walker(), position: stands, forward: ahead }, ground)) return { at: stands, ahead };
  }
  return undefined;
}

test('no table of either hotel can be walked through', () => {
  const tops = HOTELS.flatMap((hotel) => hotel.cells.flatMap((cell) => hotel.furniture.get(cell.name)!.accepts.filter(({ takes }) => takes === SMALL_THING).map((accepting) => ({ hotel, cell, accepting }))));
  const hollow = tops.filter(({ hotel, cell, accepting: { where } }) => {
    const floor = worldOfHotel(hotel.frameIn(space), [where.at[0], cell.low[1], where.at[2]]);
    beneath.attend(floor);
    return beneath.withCaves(bare).under(normalize(floor)).radius - Math.hypot(...floor) < where.tall - 0.1;
  });
  assert.deepEqual(hollow.map(told), []);
});

test('every small thing in both hotels is within reach of somebody beside it', () => {
  assert.ok(small.length > 40, `${small.length} small things`);
  assert.deepEqual(small.filter((thing) => !takerOf(thing)).map(({ name, cell }) => `${name} in ${cell.name}`), []);
});

test('a small thing is taken up and put down again without a leap', () => {
  for (const wanted of TAKEN) {
    const thing = small.find(({ name }) => name === wanted)!;
    const { at, ahead } = takerOf(thing)!;
    const simulation = visitorAt(at, ahead, [thing.alone]);
    for (let step = 0; step < 20; step++) simulation.step(STILL, STEP);
    for (const isTaking of [true, false]) {
      assert.ok(simulation.tendAtHand(), wanted);
      const seen = leapsWhile(simulation, () => simulation.handling.isCarrying() === isTaking);
      assert.ok(seen.seconds < MOST.seconds && seen.leap < MOST.leap, `${wanted}: ${seen.seconds.toFixed(1)} s, ${seen.leap.toFixed(2)} m`);
      for (let step = 0; step < 130; step++) simulation.step(STILL, STEP);
    }
  }
});
