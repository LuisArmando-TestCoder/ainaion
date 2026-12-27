import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, anyPerpendicular, distanceBetween, normalize, rotateAround, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { BEHIND_LAND, isBehindLand } from '../src/engine/world/behind-land.ts';
import { buildPlanet, solidAt, surfaceRadius } from '../src/engine/world/planet.ts';
import { placeIn, PORTAL, type Portal, portalOn } from '../src/engine/world/portal.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import type { Solid } from '../src/engine/world/voxel-volume.ts';

const R = PLANET.radius;
const plain: Solid = ([x, y, z]) => Math.hypot(x, y, z) < R;
const near = portalOn([0, R, 0], [0, R, 10]);
const eye = placeIn(near, [0, 0.2, 40]);
const ridge = (top: number, isGap: (x: number, y: number) => boolean = () => false): Solid => (point) => plain(point) || (Math.abs(point[2] - 20) < 3 && point[1] < R + top && !isGap(point[0], point[1]));

const SHARES = Array.from({ length: 13 }, (_, step) => (step / 12 - 0.5) * 0.999);

function showsAny(portal: Portal, from: Vec3, isLand: Solid): boolean {
  const [wide, tall] = [portal.width + 2 * PORTAL.rim, portal.height + 2 * PORTAL.rim];
  return SHARES.some((across) => SHARES.some((above) => {
    const to = placeIn(portal, [across * wide, above * tall, 0.02]);
    const steps = Math.ceil(distanceBetween(from, to) / 0.25);
    return !Array.from({ length: steps }, (_, step) => step / steps).some((share) => isLand(add(scale(from, 1 - share), scale(to, share))));
  }));
}

test('a ridge hides a portal only when it covers all of it', () => {
  assert.ok(isBehindLand(near, eye, ridge(9)));
  assert.ok(!isBehindLand(near, eye, plain));
  assert.ok(!isBehindLand(near, eye, ridge(2)), 'its top looks over the ridge');
  assert.ok(!isBehindLand(near, eye, ridge(9, (x) => x > 0.5)), 'half of it stands beside the ridge');
});

test('a tunnel as narrow as a scoop keeps the portal drawn', () => {
  assert.ok(!isBehindLand(near, eye, ridge(9, (x, y) => Math.hypot(x, y - R - 1.5) < 0.6)));
});

test('on the real land no portal of which anything shows is ever called hidden, and most hidden ones are found', () => {
  const planet = buildPlanet(WORLD_SEED);
  const isLand: Solid = (point) => solidAt(planet, point);
  const groundAt = (direction: Vec3, metres: number): Vec3 => scale(direction, surfaceRadius(planet, direction) + metres);
  let [hidden, found] = [0, 0];
  for (let index = 0; index < 160; index++) {
    const turn = index * 2.399963;
    const height = 1 - (2 * (index + 0.5)) / 160;
    const up: Vec3 = [Math.sqrt(1 - height * height) * Math.cos(turn), height, Math.sqrt(1 - height * height) * Math.sin(turn)];
    const way = rotateAround(anyPerpendicular(up), up, index);
    const from = groundAt(normalize(add(up, scale(way, (15 + (index % 12) * 14) / R))), 1.7 + (index % 5) * 2);
    const portal = portalOn(groundAt(up, 0), from);
    const shows = showsAny(portal, from, isLand);
    const isCalledHidden = isBehindLand(portal, from, isLand);
    assert.ok(!(shows && isCalledHidden), `portal ${index} still shows`);
    hidden += Number(!shows);
    found += Number(isCalledHidden);
  }
  assert.ok(hidden > 20 && found > hidden * 0.5, `${found} of ${hidden} found with ${BEHIND_LAND.cuts} cuts`);
});
