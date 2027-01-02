/** @central Holds that lamps light what stands round them, in one way for all. Only the nearest few are lit and none goes out at a blow; whatever grows or lies in the rift asks `lampsOn`; the light is the same as the lanterns of the hotels throw on their own stone; and the lawn keeps off the paved step before their doors. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOTEL_LOOK } from '../src/engine/gpu/shaders/hotel.wgsl.ts';
import { FOLIAGE_WGSL } from '../src/engine/gpu/shaders/jungle-light.wgsl.ts';
import { RIFT_WEATHER } from '../src/engine/gpu/shaders/lawn-light.wgsl.ts';
import { rootsStoneWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { isBareAt } from '../src/engine/mesh/roots/root-lawn.ts';
import { HOTEL } from '../src/engine/world/hotel/hotel-measures.ts';
import { frontOf } from '../src/engine/world/hotel/hotel-front.ts';
import { HOTEL_PLANS } from '../src/engine/world/hotel/hotel-plan.ts';
import { NEAR_LAMPS, nearLamps, type StandingLamp } from '../src/engine/world/near-lamps.ts';
import { sowFarSparks } from '../src/engine/world/roots/far-sparks.ts';
import { lampsAmong, lampsOf } from '../src/engine/world/roots/lit-ways.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const row: readonly StandingLamp[] = Array.from({ length: 20 }, (_, nth) => ({ at: [nth * 9, 0, 0], power: 5 }));
const powersFrom = (x: number): ReadonlyMap<number, number> => {
  const list = nearLamps(row, [x, 0, 0]);
  return new Map(Array.from({ length: NEAR_LAMPS.most }, (_, nth) => [list[nth * 4]!, list[nth * 4 + 3]!]));
};

test('no lamp is switched on or off while one walks past a long row of them', () => {
  for (let x = 30; x < 120; x += 0.1) {
    const [before, after] = [powersFrom(x), powersFrom(x + 0.1)];
    for (const { at: [lamp] } of row) assert.ok(Math.abs((before.get(lamp) ?? 0) - (after.get(lamp) ?? 0)) < 0.2, `the lamp at ${lamp} jumps at ${x.toFixed(1)}`);
  }
});

test('far from every lamp the list is dark', () => {
  assert.deepEqual(new Set(nearLamps(row, [0, NEAR_LAMPS.seenWithin + 1, 0])), new Set([0]));
});

test('grass, leaves and stone all ask the same lamps', () => {
  for (const shader of [RIFT_WEATHER.light, FOLIAGE_WGSL, rootsStoneWgsl({ recipe: VOLUNA_OF_THE_WORLD, seed: 7 })]) assert.match(shader, /lampsOn\w*\(/);
});

test('a hotel lantern throws the same light on the grass as on its own stone', () => {
  const { colour, gain, near } = HOTEL_LOOK.lamp;
  assert.deepEqual([NEAR_LAMPS.colour, NEAR_LAMPS.gain, NEAR_LAMPS.near], [colour, gain, near]);
  const lit = lampsAmong(sowFarSparks(() => 1, lampsOf([])));
  for (const plan of HOTEL_PLANS) for (const { at, power } of frontOf(plan).furnished.lamps) {
    const spot = plan.inRift(at);
    const found = lit.find((lamp) => lamp.at.every((value, axis) => Math.abs(value - spot[axis]!) < 1e-3));
    assert.ok(found && Math.abs(found.power - power) < 0.1, `${plan.name}: ${found?.power} and ${power}`);
  }
});

test('no grass grows through the paved step of a hotel or in its door', () => {
  const { paved } = HOTEL.porch;
  for (const { inRift } of HOTEL_PLANS) {
    const isBare = (ahead: number, aside: number): boolean => isBareAt({ clue: [0, 1e4, 0] }, inRift([ahead, 0, aside]));
    for (const ahead of [-paved.out, -2, -0.1, 1, 3]) for (const aside of [-paved.half, 0, paved.half]) assert.ok(isBare(ahead, aside));
    assert.ok(!isBare(-paved.out - 1, 0) && !isBare(-2, paved.half + 0.5));
  }
});
