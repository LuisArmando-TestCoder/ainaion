import assert from 'node:assert/strict';
import test from 'node:test';
import { createShipJourney, type Hands, type ShipEventKind } from '../src/app/ship-journey.ts';
import { stickFrom } from '../src/app/input.ts';
import { COLLISION, createShipFlock, collidingShips, meetsAt, beginCollision, without } from '../src/engine/life/index.ts';
import { STORY } from '../src/game/ship-story.ts';
import { add, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createRng } from '../src/engine/rng/index.ts';
import { BROKEN_PIECES, clearOfSnowWild, GREAT_PIECES, GREAT_SHIP, PLANET, SHIP, SHIP_BREAKS } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const GROUND = PLANET.radius + 10;
const UP: Vec3 = [0, 1, 0];
const viewer: Vec3 = scale(UP, GROUND);

function played(groundRadius: (direction: Vec3) => number = () => GROUND): { readonly run: (seconds: number, hands?: Partial<Hands>) => void; readonly kinds: () => readonly ShipEventKind[]; readonly now: () => number; readonly journey: ReturnType<typeof createShipJourney>; readonly wades: (is: boolean) => void; readonly stone: (is: boolean) => void } {
  let [isWading, isStone, now] = [false, false, 0];
  const heard: ShipEventKind[] = [];
  const journey = createShipJourney({ landing: { isFree: () => true, isOpenWay: () => true, groundRadius, seaRadius: PLANET.radius + 5 }, isOnSand: () => false, dustAt: () => [0.3, 0.3, 0.3], touchesStone: () => isStone, isWading: () => isWading, nearestOf: () => UP, chance: createRng(3) });
  const run = (seconds: number, hands: Partial<Hands> = {}): void => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      journey.step({ at: viewer, forward: [1, 0, 0], isUsing: false, scooped: false, mayAct: true, wind: [1, 0, 0], ...hands }, now, STEP);
      heard.push(...journey.events().map(({ kind }) => kind));
    }
  };
  return { run, kinds: () => heard, now: () => now, journey, wades: (is) => (isWading = is), stone: (is) => (isStone = is) };
}

const flockHere = () => createShipFlock({ seconds: 0, viewer, closed: [], shunned: [], closingSoon: [] }, 60);

test('the broken pieces of a ship are together the whole ship', () => {
  assert.equal(Object.values(SHIP_BREAKS).flat().length, SHIP.length);
  assert.equal(GREAT_PIECES.length, BROKEN_PIECES + 2);
});

test('two ships leave the flock and reach the point where they meet together', () => {
  const flock = flockHere();
  const leaving = flock.ships.slice(-COLLISION.ships);
  assert.equal(without(flock, COLLISION.ships).ships.length, flock.ships.length - COLLISION.ships);
  const collision = beginCollision(leaving, 0);
  const [one, other] = collidingShips(collision, meetsAt(collision)) ;
  assert.ok(distanceBetween(one!.at, other!.at) < 14);
});

test('the whole journey can be played: strike, search, wake, gather, forge', () => {
  const { run, kinds, journey, wades, stone, now } = played();
  assert.ok(journey.collide(flockHere().ships.slice(-COLLISION.ships), viewer, now()));
  run(25);
  assert.equal(journey.story().chapter, 'searching');
  assert.equal(kinds().filter((kind) => kind === 'lands' || kind === 'splashes').length, BROKEN_PIECES);
  run(STORY.holdSeconds.first + 0.2, { at: journey.lying().at(-1)!, isUsing: true });
  assert.equal(journey.story().chapter, 'gathering');
  run(4);
  while (journey.lying().length > 0) {
    const left = journey.lying().length;
    run(STORY.holdSeconds.part + 0.1, { at: journey.lying()[0]!, isUsing: true });
    assert.equal(journey.lying().length, left - 1, 'one hold wakes exactly one part');
    run(0.1);
  }
  run(5);
  assert.equal(journey.story().held.part, BROKEN_PIECES);
  for (let scoop = 0; scoop < STORY.needs.sand; scoop++) run(STEP, { scooped: true });
  stone(true);
  run(STORY.holdSeconds.iron * STORY.needs.iron + 0.2, { isUsing: true });
  stone(false);
  wades(true);
  run(STORY.holdSeconds.hydrogen + 0.2, { isUsing: true });
  assert.equal(journey.story().chapter, 'forging');
  run(STORY.forgeSeconds + 0.2);
  assert.equal(journey.story().chapter, 'whole');
  assert.ok(journey.pieces(now(), journey.site(), 0, 1).every((piece) => piece !== undefined));
});

const SHORE = PLANET.radius + 7;
const halfSea = (direction: Vec3): number => (direction[0] > 0 ? PLANET.radius : SHORE);

test('the ship can begin with any one of the parts, and grows on open ground beside it', () => {
  for (let first = 0; first < BROKEN_PIECES; first++) {
    const { run, journey, now } = played(halfSea);
    assert.ok(journey.collide(flockHere().ships.slice(-COLLISION.ships), viewer, now()));
    run(25);
    assert.ok(journey.lying().some(([x]) => x > 0), 'some parts lie in the water');
    const start = journey.lying()[first]!;
    run(STORY.holdSeconds.first + 0.1, { at: start, isUsing: true });
    assert.equal(journey.story().chapter, 'gathering', `part ${first}`);
    assert.equal(journey.lying().length, BROKEN_PIECES - 1);
    assert.ok(!journey.lying().some((place) => distanceBetween(place, start) < 1), 'the part beneath the hand is the one that begins');
    const site = journey.site().at;
    assert.ok(site[0] < 0, 'the ship stands on land');
    assert.ok(journey.lying().every((place) => distanceBetween(place, site) > GREAT_SHIP.room), 'no other part lies under the ship');
    if (start[0] < 0) assert.ok(distanceBetween(site, start) < 8, `${distanceBetween(site, start).toFixed(1)} m from the first part`);
    run(STORY.risesSeconds + 0.1);
    assert.equal(journey.story().held.part, 1);
    while (journey.lying().length > 0) {
      run(STORY.holdSeconds.part + 0.1, { at: journey.lying().at(-1)!, isUsing: true });
      run(0.1);
    }
    run(STORY.carrySeconds + 0.1);
    assert.equal(journey.story().held.part, BROKEN_PIECES);
  }
});

test('a part in the water smokes without fire, and one on land burns', () => {
  const smokeOver = (ground: (direction: Vec3) => number): { readonly fires: number; readonly hot: number; readonly smoke: number } => {
    const { run, journey, now } = played(ground);
    assert.ok(journey.collide(flockHere().ships.slice(-COLLISION.ships), viewer, now()));
    run(25);
    const wet = journey.lying().filter(([x]) => x > 0);
    const over = journey.puffs(now(), journey.site()).filter(({ at }) => wet.some((place) => distanceBetween(at, place) < 9));
    assert.ok(wet.length > 0);
    return { fires: journey.flames(now()).filter(({ from }) => wet.some((place) => distanceBetween(from, place) < 9)).length + over.filter(({ kind }) => kind === 'spark' || kind === 'glow').length, hot: over.filter(({ heat }) => heat > 0).length, smoke: over.filter(({ kind }) => kind === 'smoke').length };
  };
  const [sea, land] = [smokeOver(halfSea), smokeOver(() => GROUND)];
  assert.deepEqual([sea.fires, sea.hot], [0, 0]);
  assert.ok(sea.smoke > 2, `${sea.smoke} puffs of smoke`);
  assert.ok(land.fires > 3, `${land.fires} flames`);
});

test('a wreck on land can be stood on and an empty field cannot', () => {
  const { run, journey, now } = played();
  assert.equal(journey.topAt(UP), -Infinity);
  journey.collide(flockHere().ships.slice(-COLLISION.ships), viewer, now());
  run(25);
  const hull = normalize(journey.wreckAt()!);
  const around = Array.from({ length: 25 }, (_, index) => normalize(add(scale(hull, PLANET.radius), [(index % 5) - 2, 0, Math.floor(index / 5) - 2])));
  assert.ok(around.some((direction) => journey.topAt(direction) > GROUND));
});

test('the snow keeps most of its open ground open for a ship', () => {
  const isClear = clearOfSnowWild(7);
  const random = createRng(5);
  const spots = Array.from({ length: 200 }, () => normalize([random() - 0.5, random() - 0.5, random() - 0.5]));
  const open = spots.filter((spot) => isClear(spot, GREAT_SHIP.room)).length;
  assert.ok(open > 20 && open < 190, `${open} of 200`);
});

test('the pilot stick rests in the middle and never passes its rim', () => {
  assert.deepEqual(stickFrom(0.02, -0.02), [0, 0]);
  assert.ok(Math.hypot(...stickFrom(3, 4)) <= 1 + 1e-9);
  assert.ok(stickFrom(0.5, 0)[0] > 0 && stickFrom(0.5, 0)[0] < 0.5);
});
