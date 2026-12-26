import assert from 'node:assert/strict';
import test from 'node:test';
import { createDigging, diggableAt } from '../src/app/digging.ts';
import { type Moment, toldBy, turned, untoldStory } from '../src/engine/life/index.ts';
import { scale, type Vec3 } from '../src/engine/math/index.ts';
import { createWalker, planetGround } from '../src/engine/physics/index.ts';
import { biomeOnGround, buildPlanet, createDugVolume, createVolume, groundKindAt, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';

const planet = buildPlanet(WORLD_SEED);
const SPOTS = 600;
const spots = Array.from({ length: SPOTS }, (_, index): Vec3 => {
  const height = 1 - (2 * (index + 0.5)) / SPOTS;
  const across = Math.sqrt(1 - height * height);
  return [across * Math.cos(index * 2.4), height, across * Math.sin(index * 2.4)];
});

function standingAt(up: Vec3) {
  const dug = createDugVolume();
  const digging = createDigging(planet, dug, createVolume(() => false), (direction) => groundKindAt(planet, direction));
  const walker = { ...createWalker(up, [0, 1, 0], planetGround(planet)), position: scale(up, surfaceRadius(planet, up)), grounded: true };
  return { digging, walker, dug };
}

test('wherever the words offer sand, F scoops sand, and nowhere else', () => {
  const untold = untoldStory(8);
  const lacking = { ...turned(untold, 'gathering', 0), held: { ...untold.held, part: untold.wanted.part } };
  const offers = spots.filter((up) => {
    const { digging, walker } = standingAt(up);
    const moment: Moment = { atHand: undefined, seat: 'afoot', now: 0, seatedFor: 0, hasFlown: false, foundNoGround: false, company: 'ground', companyFor: 0, isShipNear: true, isOnSand: () => digging.atHand(walker) === 'sand' };
    const isOffered = toldBy(lacking, moment).line.includes('Tene F');
    digging.step(walker, true, 1);
    assert.equal(digging.scooped() === 'sand', isOffered);
    return isOffered;
  });
  assert.ok(offers.length > SPOTS / 10 && offers.length < SPOTS, `${offers.length} of ${SPOTS} places offer sand`);
});

test('sand with plants on it can be dug, and pure meadow cannot', () => {
  const mixed = spots.filter((up) => groundKindAt(planet, up) === 'grass' && biomeOnGround(planet, up).sand > 0.25);
  const green = spots.filter((up) => groundKindAt(planet, up) === 'grass' && biomeOnGround(planet, up).sand < 0.05);
  assert.ok(mixed.length > 0 && green.length > 0);
  mixed.forEach((up) => assert.equal(diggableAt(planet, up, 'grass'), 'sand'));
  green.forEach((up) => assert.equal(diggableAt(planet, up, 'grass'), undefined));
});

test('one scoop is told once, and only while F is held', () => {
  const up = spots.find((spot) => groundKindAt(planet, spot) === 'sand')!;
  const { digging, walker, dug } = standingAt(up);
  digging.step(walker, false, 1);
  assert.equal(digging.scooped(), undefined);
  digging.step(walker, true, 1);
  assert.equal(digging.scooped(), 'sand');
  assert.ok(dug.revision() > 0);
  digging.step(walker, true, 1 / 60);
  assert.equal(digging.scooped(), undefined);
});
