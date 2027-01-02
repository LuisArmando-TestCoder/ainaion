/** @central Holds every seat and bed of both hotels to its word, on the ground the game itself walks on there: somebody in the room finds a way to it past whatever else was set down, and one of each kind is used from the first step to the last without a leap or a forced joint. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOINTS } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { type Accepting, PERSON } from '../src/engine/mappings/levels/index.ts';
import { distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { type Caverns, createHighland, createSeating, createSimulation, type Ground, type Simulation, withHighland } from '../src/engine/physics/index.ts';
import { roomToStand } from '../src/engine/physics/way-round.ts';
import { besideOther, NO_BRIDGES } from '../src/engine/world/bridges/index.ts';
import type { Cell } from '../src/engine/world/burrow/index.ts';
import { type Hotel, hotelGround, hotelRests, HOTELS, type HotelSpot, worldOfHotel } from '../src/engine/world/hotel/index.ts';
import { PLANET, rootSpace } from '../src/engine/world/index.ts';
import { restsIn } from '../src/engine/world/resting-places.ts';

const STEP = 1 / 60;
const STILL = { forward: 0, turn: 0 };
const ROUND = 16;
const OFF_THE_EDGE = [0.75, 1.05, 1.35] as const;
const NARROW = 0.25;
const BODY = [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]] as const;
const MOST = { seconds: 9.5, leap: 0.23, forced: 3, forcedFrom: 0.3 } as const;
const USED: readonly string[] = ['the tea room', 'the library', "the captain's cabin", "the weaver's room", 'the belly of the whale', 'the balloon room'];

const NO_CAVES: Caverns = {
  open: () => undefined, isOpen: () => false, rests: () => [], attend: () => undefined, leave: () => undefined, holds: () => false, isBeneath: () => false, dripped: () => [], falling: () => undefined,
  withCaves: (land) => land, halls: { holds: () => false, under: () => ({ radius: 0 }), waterRadius: 0 }, sight: (open) => open, placeAt: () => undefined,
};
const bare: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const space = rootSpace({ foot: scale(normalize([0.3, 0.8, 0.4]), PLANET.radius), inward: [0.2, 0.1, 1] });
const beneath = withHighland(NO_CAVES, createHighland(space, undefined, besideOther(NO_BRIDGES, hotelGround(space))));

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

function standingBy(place: Place): { readonly ground: Ground; readonly at: Vec3 } | undefined {
  const frame = place.hotel.frameIn(space);
  const seating = createSeating(() => restsIn(frame, [place.accepting]));
  for (const spot of spotsRound(place)) {
    const at = worldOfHotel(frame, spot);
    beneath.attend(at);
    const ground = beneath.withCaves(bare);
    const hasRoom = roomToStand(ground, Math.hypot(...at));
    const isOpen = BODY.every(([ahead, aside]) => hasRoom(worldOfHotel(frame, [spot[0] + ahead, spot[1], spot[2] + aside])));
    if (isOpen && seating.choose(at, ground)) return { ground, at };
  }
  return undefined;
}

test('every seat and every bed of both hotels can be walked up to', () => {
  assert.ok(places.length > 70, `${places.length} places`);
  assert.deepEqual(places.filter((place) => !standingBy(place)).map(told), []);
});

function visitorAt(at: Vec3, ahead: Vec3): Simulation {
  let simulation: Simulation | null = null;
  const stands = (): Vec3 => simulation?.walker().position ?? at;
  const indoors = beneath.withCaves(bare, stands, () => true);
  const rests = hotelRests(space);
  simulation = createSimulation(indoors, normalize(at), ahead, undefined, undefined, undefined, undefined, undefined, createSeating(() => rests));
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
