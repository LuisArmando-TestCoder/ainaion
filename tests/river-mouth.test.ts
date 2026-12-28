import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPlanet, RIFT_FRAME, volunaAt, WORLD_SEED } from '../src/engine/world/index.ts';
import { filmDeepAt, SALAR, wayTo } from '../src/engine/world/roots/salar.ts';
import { RIFT_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const METRES = 6;
const waters = Array.from({ length: 650 }, (_, i) => Array.from({ length: 650 }, (_, j): readonly [number, number] => [i * METRES - 400, j * METRES - 400])).flat().filter(([x, z]) => filmDeepAt(x, z) > SALAR.filmDeep / 3);
const LANDS = [
  { called: 'the world', rift: RIFT_OF_THE_WORLD, bed: [-112, 940] },
  { called: 'another rift', rift: RIFT_FRAME, bed: [-124, 1080] },
] as const;

for (const { called, rift, bed: [across, from] } of LANDS) {
  const { heights } = buildPlanet(WORLD_SEED, volunaAt(rift));
  const heightAt = (x: number, z: number): number => heights.heightAt(wayTo(rift, x, z));

  test(`${called}: no bank of a river stands out of the film of the salt flat`, () => {
    assert.ok(waters.length > 3e4);
    const dry = waters.filter(([x, z]) => !(heightAt(x, z) < SALAR.filmDeep));
    assert.deepEqual(dry.slice(0, 5), []);
  });

  test(`${called}: the river still runs out to the salt in a bed of its own`, () => {
    const deepest = Math.min(...Array.from({ length: 41 }, (_, index) => heightAt(across, from + index)));
    assert.ok(deepest < -0.2, `the bed lies at ${deepest}`);
  });
}
