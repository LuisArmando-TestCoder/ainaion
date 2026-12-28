/** @central The way from the jungle to the great salt flat is long and changes by degrees: no ground gives way to another in a step, the giants stop first and the low rosettes last, the land never dips under the salt it runs down to, and the salt itself is raised into many-sided plates. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tussockAt } from '../src/engine/mesh/roots/root-tufts.ts';
import { SALT_GROUND, SALT_GROUND_WGSL } from '../src/engine/gpu/shaders/salt-ground.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { rootsAirWgsl, rootsStoneWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { buildPlanet, FAR_PLAIN, filmDeepAt, fringeAt, JUNGLE, JUNGLE_KINDS, offSalt, plainAt, RIFT_FRAME, rollingShare, SALAR, SALT_FRINGE, saltInland, saltShare, volunaAt } from '../src/engine/world/index.ts';

const LEAST_WIDE = 40;
const STEEPEST = 0.2;
const SPOTS = Array.from({ length: 61 }, (_, column) => Array.from({ length: 101 }, (__, row) => [-100 + column * 10, 150 + row * 7] as const)).flat();
const near = (from: number, to: number) => SPOTS.filter(([x, z]) => saltInland(x, z) > from && saltInland(x, z) <= to);

test('no ground of the shore ends in a step', () => {
  const wayOf = Array.from({ length: SALAR.fringe * 2 }, (_, half) => fringeAt(half / 2));
  for (const { salt, mud, dry, green } of wayOf) assert.ok(Math.abs(salt + mud + dry + green - 1) < 1e-9);
  for (const kind of ['salt', 'mud', 'dry', 'green'] as const) {
    wayOf.slice(1).forEach((shares, index) => assert.ok(Math.abs(shares[kind] - wayOf[index]![kind]) * 2 <= STEEPEST, `${kind} steps ${index / 2} m inland`));
  }
  const lastSalt = wayOf.findLastIndex(({ salt }) => salt > 0.95) / 2;
  const firstGreen = wayOf.findIndex(({ green }) => green > 0.95) / 2;
  assert.ok(firstGreen - lastSalt >= LEAST_WIDE, `${firstGreen - lastSalt} m from salt to green`);
  assert.ok(Math.max(...wayOf.map(({ mud }) => mud)) > 0.9 && Math.max(...wayOf.map(({ dry }) => dry)) > 0.9, 'mud and dry grass each have a stretch of their own');
});

test('the metres inland agree with the salt and go on into the country', () => {
  for (const [x, z] of SPOTS) {
    const inland = saltInland(x, z);
    assert.ok(Math.abs(fringeAt(inland).salt - saltShare(x, z)) < 1e-6, `${x} ${z}`);
    if (filmDeepAt(x, z) > 0) assert.ok(inland < -10, `water ${inland} m inland`);
  }
  assert.ok(near(0, 30).length > 40 && near(30, 89).length > 40);
});

test('plants thin out toward the salt, the giants first and the low rosettes last', () => {
  const grows = (kind: (typeof JUNGLE_KINDS)[number], from: number): number => {
    const spots = near(from, from + 10);
    return spots.reduce((sum, [x, z]) => sum + offSalt(x, z, JUNGLE[kind].fromSalt), 0) / spots.length;
  };
  for (const kind of JUNGLE_KINDS) {
    const shares = [-10, 0, 10, 20, 30, 40, 50, 60, 70, 80].map((from) => grows(kind, from));
    assert.equal(shares[0], 0, `${kind} on the salt`);
    shares.slice(1).forEach((share, index) => assert.ok(share >= shares[index]! - 0.03 && share - shares[index]! < 0.55, `${kind}: ${shares.map((each) => each.toFixed(2)).join()}`));
  }
  assert.equal(grows('umbrella', 20), 0);
  assert.ok(grows('spike', 30) > 0.3 && grows('spike', 30) > grows('funnel', 30) && grows('funnel', 30) > grows('fern', 30) && grows('fern', 40) > grows('umbrella', 40));
});

test('dry grass stands in bunches by the salt and closes into the lawn', () => {
  const shareOver = (from: number, to: number): number => near(from, to).reduce((sum, [x, z]) => sum + tussockAt(x, z).share, 0) / near(from, to).length;
  assert.equal(shareOver(-30, 0), 0);
  assert.ok(shareOver(10, 25) > 0.05 && shareOver(10, 25) < 0.6 && shareOver(60, 80) > 0.95, `${shareOver(10, 25)} ${shareOver(60, 80)}`);
  for (const [x, z] of near(40, 50)) assert.ok(tussockAt(x, z).taller > 1);
});

test('the land runs down to the salt and never lies under it', () => {
  for (const [x, z] of near(0, SALT_FRINGE.rises.letsGo[0])) if (rollingShare(x, z) === 1) assert.ok(plainAt(x, z) > FAR_PLAIN - 0.02, `${plainAt(x, z)} at ${x} ${z}`);
});

test('the salt is raised in many-sided plates, whose rims the water leaves dry', () => {
  const { plates, ridge, reliefMetres } = SALT_GROUND;
  assert.ok(plates.metres > 0.8 && plates.metres < 3 && ridge.tall > 0.02 && ridge.wide < plates.metres / 8);
  assert.ok(reliefMetres < SALAR.filmDeep, 'open water covers every ridge');
  for (const called of ['plateAt', 'saltCrustAt', 'crackedMudAt', 'fringeGroundAt']) assert.match(SALT_GROUND_WGSL, new RegExp(`fn ${called}\\(`));
  const beyond = buildPlanet(1, volunaAt(RIFT_FRAME));
  for (const ground of [rootsStoneWgsl('', beyond), terrainWgsl(beyond)]) assert.match(ground, /= fringeGroundAt\(spot, (saltShoreAt\(|bySalt\.xy,)/);
  assert.match(rootsStoneWgsl('', beyond), /saltMarked\(fringe\.relief/);
  assert.match(rootsAirWgsl(beyond, { isClosing: false }), /saltReliefFrom\(scene\.a\)/);
  assert.match(terrainWgsl(beyond), /stoneRises \* rock \* smoothstep\([^)]*bySalt\.x\)/, 'no pebble of a river bank shows through the mud');
  assert.match(terrainWgsl(beyond), /mudByTheSalt\(normalize\(p\)\)/);
});
