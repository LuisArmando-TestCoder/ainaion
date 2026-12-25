import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sanctuaryModel } from '../src/engine/mesh/sanctuary/model.ts';
import { FARTHEST_ZOOM } from '../src/app/follow-camera.ts';
import { DISTANCE_UNIT } from '../src/engine/camera/rig.ts';
import { STEP_UP } from '../src/engine/physics/walker.ts';
import { FAMILIES, SANCTUARY, topOfStone, vaultSpan, wallTop, type SanctuaryPlan } from '../src/engine/world/sanctuary-plan.ts';
import { fromSanctuary, isBelowHorizon, radiusOnSanctuary, sanctuariesOf, SEA_RADIUS, sightAmong, toSanctuary } from '../src/engine/world/sanctuary-site.ts';
import { GARDENS, gardenSites, liesInWater } from '../src/engine/world/garden-sites.ts';
import { SANCTUARY_ROOM, sanctuaryRooms, surfaceHeight } from '../src/engine/world/ground.ts';
import { PLANET, TERRAIN, WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { FULL_TURN } from '../src/engine/world/turns.ts';
import { add, dot, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { pouringLevels, pouringSplash } from '../src/app/audio/pouring-voice.ts';

const ruins = sanctuariesOf(WORLD_SEED);
const CELL = 0.4;
const MOST_TRIANGLES = 560_000;

function reachableFromTree(plan: SanctuaryPlan): (radius: number, angle: number) => boolean {
  const edge = plan.floorRadius + SANCTUARY.stairs * SANCTUARY.stairWide + 1;
  const heightAt = (x: number, z: number): number => Math.max(-1.2, topOfStone(plan, Math.sqrt(x * x + z * z), Math.atan2(z, x)));
  const start = [Math.ceil((SANCTUARY.trunkRadius + 0.5) / CELL), 0] as const;
  const seen = new Map([[start.join(), heightAt(start[0] * CELL, 0)]]);
  const front: (readonly [number, number])[] = [start];
  for (let cell = front.pop(); cell; cell = front.pop()) {
    const [i, j] = cell;
    const height = seen.get(cell.join())!;
    for (const next of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      if (seen.has(next.join()) || Math.sqrt(next[0] ** 2 + next[1] ** 2) * CELL > edge) continue;
      const there = heightAt(next[0] * CELL, next[1] * CELL);
      if (Math.abs(there - height) > STEP_UP) continue;
      seen.set(next.join(), there);
      front.push(next);
    }
  }
  return (radius, angle) => seen.has([Math.round((Math.cos(angle) * radius) / CELL), Math.round((Math.sin(angle) * radius) / CELL)].join());
}

test('there is a sanctuary around every garden under the sea and no other, in all four kinds', () => {
  assert.deepEqual(new Set(ruins.map(({ site }) => site.id)), new Set(gardenSites(WORLD_SEED).filter((site) => liesInWater(site, WORLD_SEED)).map(({ id }) => id)));
  assert.deepEqual(new Set(ruins.map(({ plan }) => plan.family)), new Set(FAMILIES));
});

test('from every gate, and from every hall of the maze, there is a way to the tree', () => {
  for (const { plan } of ruins) {
    const isReached = reachableFromTree(plan);
    plan.gates.forEach((gate) => assert.ok(isReached(plan.floorRadius + 1, gate), `${plan.family}, gate at ${gate.toFixed(2)}`));
    plan.halls.forEach((hall, ring) =>
      Array.from({ length: hall.sectors }, (_, sector) => plan.gates[0]! + ((sector + 0.25) / hall.sectors) * FULL_TURN).forEach((angle, sector) => assert.ok(isReached(hall.middle, angle), `${plan.family}, hall ${ring}, room ${sector}`)),
    );
  }
});

test('a sanctuary is one mesh within its budget, and the way from the north gate runs straight to the tree', () => {
  for (const sanctuary of ruins) assert.ok(sanctuaryModel(sanctuary).mesh.indices.length / 3 < MOST_TRIANGLES);
  for (const { plan } of ruins) {
    for (let radius = SANCTUARY.trunkRadius + 0.5; radius < plan.floorRadius; radius += 0.2) {
      assert.ok(topOfStone(plan, radius, plan.gates[0]!) < 1.2, `${plan.family} blocks its way in ${radius.toFixed(1)} m from the tree`);
    }
  }
});

test('halls are roofed in some places and open to the sun in others, and walls stand tall in some and have crumbled in others', () => {
  for (const { plan } of ruins) {
    const spots = plan.halls.flatMap((hall) => Array.from({ length: 200 }, (_, index) => [hall, (index / 200) * FULL_TURN] as const));
    const roofed = spots.filter(([hall, angle]) => vaultSpan(plan, hall.middle, angle)).length / spots.length;
    assert.ok(roofed > 0.2 && roofed < 0.75, `${plan.family}: ${roofed.toFixed(2)} of the halls is roofed`);
    const tops = plan.walls.slice(1).flatMap((wall) => Array.from({ length: 200 }, (_, index) => wallTop(plan, wall, (index / 200) * FULL_TURN) / wall.height));
    assert.ok(Math.min(...tops) < 0.25 && Math.max(...tops) > 0.95, plan.family);
  }
});

test('sanctuaries and gardens never stand in each other, and most sanctuaries have three times their old width', () => {
  const rooms = sanctuaryRooms(WORLD_SEED);
  for (const room of rooms) {
    const reach = room.floorRadius + SANCTUARY_ROOM.stairs;
    const metresTo = (other: Vec3): number => Math.acos(dot(room.up, normalize(other))) * SEA_RADIUS;
    gardenSites(WORLD_SEED).filter((site) => !rooms.some((other) => other.site.id === site.id)).forEach((site) => assert.ok(metresTo(site.centre) > reach + GARDENS.radius));
    rooms.filter((other) => other !== room).forEach((other) => assert.ok(metresTo(other.up) > reach + other.floorRadius + SANCTUARY_ROOM.stairs));
  }
  assert.ok(rooms.filter(({ floorRadius }) => floorRadius >= SANCTUARY_ROOM.narrowest).length >= 5);
});

test('the ground gives way to a sanctuary in a slope with no cliff', () => {
  for (const { up, floorRadius, site } of sanctuaryRooms(WORLD_SEED)) {
    for (let turn = 0; turn < 24; turn++) {
      const aside = add(scale(site.east, Math.cos((turn / 24) * FULL_TURN)), scale(site.north, Math.sin((turn / 24) * FULL_TURN)));
      const heightAt = (metres: number): number => {
        const flat = scale(normalize(add(scale(up, Math.cos(metres / SEA_RADIUS)), scale(aside, Math.sin(metres / SEA_RADIUS)))), PLANET.radius);
        return surfaceHeight(flat[0], flat[1], flat[2], WORLD_SEED);
      };
      const reach = floorRadius + SANCTUARY_ROOM.stairs;
      for (let metres = 0; metres < reach; metres += 3) assert.ok(heightAt(metres) <= TERRAIN.seaLevel - SANCTUARY_ROOM.shoreBelowSea + 1e-6, 'no hill stands in it');
      for (let metres = reach; metres < reach + 40; metres += 1) assert.ok(heightAt(metres + 1) - heightAt(metres) < 1.4, `a cliff ${metres - reach} m out`);
    }
  }
});

test('a sunken sanctuary is not there, a risen one stands above the sea', () => {
  const [sanctuary] = ruins;
  const seaFloor = SEA_RADIUS - 6;
  assert.equal(radiusOnSanctuary({ sanctuary: sanctuary!, lift: -SANCTUARY.sunk, trunk: 1 }, sanctuary!.up, seaFloor), seaFloor);
  const beside = fromSanctuary(sanctuary!, [3, 0, 0]);
  const direction = [beside[0] / SEA_RADIUS, beside[1] / SEA_RADIUS, beside[2] / SEA_RADIUS] as const;
  assert.ok(radiusOnSanctuary({ sanctuary: sanctuary!, lift: 0, trunk: 1 }, direction, seaFloor) > SEA_RADIUS);
});

test('the frame of a sanctuary goes there and back', () => {
  for (const sanctuary of ruins) toSanctuary(sanctuary, fromSanctuary(sanctuary, [7, 2, -11])).forEach((value, axis) => assert.ok(Math.abs(value - [7, 2, -11][axis]!) < 1e-6));
});

test('a wall hides what is behind it, and a gate does not', () => {
  const open = { clear: () => true, clearShare: () => 1 };
  for (const sanctuary of ruins) {
    const sight = sightAmong(open, () => [{ sanctuary, lift: 0, trunk: 1 }]);
    const along = (angle: number, radius: number) => fromSanctuary(sanctuary, [Math.cos(angle) * radius, SANCTUARY.floor + 1.5, Math.sin(angle) * radius]);
    const gate = sanctuary.plan.gates[0]!;
    assert.ok(sight.clear(along(gate, 21), along(gate, 17.5)), 'through the gate');
    const hidden = Array.from({ length: 60 }, (_, index) => (index / 60) * 2 * Math.PI).filter((angle) => !sight.clear(along(angle, 21), along(angle, 17.5)));
    assert.ok(hidden.length > 20, `${hidden.length} of 60 bearings are walled`);
  }
});

test('water is heard only while it pours, and stone only while it moves', () => {
  assert.deepEqual(pouringLevels(null), { rush: 0, hiss: 0, grind: 0 });
  const [rising, draining] = [true, false].map((isMoving) => pouringLevels({ at: [0, 0, 0], flow: 0.6, isMoving }));
  assert.ok(rising!.rush > 0 && rising!.grind > 0 && draining!.rush === rising!.rush && draining!.grind === 0);
  assert.equal(pouringSplash(null, 1, () => 0), null);
});

test('a sanctuary is drawn at every zoom, from beside its tree to the whole planet, and only the planet itself hides it', () => {
  const farthest = FARTHEST_ZOOM * DISTANCE_UNIT;
  for (const ruin of ruins) {
    for (let metres = 2; metres < farthest * 1.1; metres *= 1.3) {
      for (const lean of [0, 0.4, 0.8]) {
        const eye = fromSanctuary(ruin, [metres * Math.sin(lean), metres * Math.cos(lean), 0]);
        assert.ok(!isBelowHorizon(ruin, eye), `hidden from ${metres.toFixed(0)} m at a lean of ${lean}`);
      }
    }
    assert.ok(isBelowHorizon(ruin, scale(ruin.up, -SEA_RADIUS - 2)));
    assert.ok(isBelowHorizon(ruin, scale(ruin.up, -farthest)));
  }
});
