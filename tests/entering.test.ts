/** @central No ground, whatever its shape, throws a body up. The grounds here are drawn by dice: cliffs, pits, and places that shut over whoever stands in them, as a storey, a wall or a tunnel does when its answer hangs on where the body stands. A new kind of ground needs no test of its own to be covered. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { length, normalize, type Vec3 } from '../src/engine/math/index.ts';
import { type Caverns, createSimulation, ENTERING, type Ground, heldOutside, isInside, PACES } from '../src/engine/physics/index.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { BARE_LAND, droppedFrom, fallsFor, STEP } from './falling-body.ts';

const RADIUS = BARE_LAND.radius!;
const WORLDS = 14;

interface Shut {
  readonly from: number;
  readonly to: number;
  readonly above: number;
  readonly rises: number;
}

const aheadOf = ([, up, ahead]: Vec3): number => Math.atan2(ahead, up) * RADIUS;

function shuttingWorld(seed: number): { readonly caverns: Caverns; readonly shuts: readonly Shut[] } {
  const dice = createRng(seed);
  const shuts = Array.from({ length: 4 }, (_, index): Shut => {
    const from = 6 + index * 14 + dice() * 6;
    return { from, to: from + 1 + dice() * 7, above: index % 2 ? 0 : dice() * 1.2, rises: 5 + dice() * 200 };
  });
  let here: Vec3 = [0, RADIUS, 0];
  const over = (): number => {
    const [ahead, height] = [aheadOf(here), length(here) - RADIUS];
    return shuts.find(({ from, to, above }) => ahead > from && ahead < to && height >= above && height < 30)?.rises ?? 0;
  };
  const withCaves = (land: Ground): Ground => ({ ...land, under: () => ({ radius: RADIUS + over() }) });
  return {
    shuts,
    caverns: {
      open: () => undefined, isOpen: () => true, rests: () => [], attend: (position) => { here = position; }, leave: () => undefined, holds: () => false, isBeneath: () => false, dripped: () => [], falling: () => undefined,
      withCaves, halls: { holds: () => false, under: () => ({ radius: 0 }), waterRadius: 0 }, sight: (open) => open, placeAt: () => undefined,
    },
  };
}

test('whoever walks or jumps into a place that shuts over him stays before it and is never thrown up', () => {
  let met = 0;
  for (let seed = 0; seed < WORLDS; seed++) {
    const { caverns, shuts } = shuttingWorld(seed);
    const dice = createRng(seed + 1000);
    const simulation = createSimulation(BARE_LAND, [0, RADIUS, 0], [0, 0, 1], undefined, undefined, undefined, undefined, caverns);
    let jumps = false;
    for (let step = 0; step < 60 * 10; step++) {
      if (step % 30 === 0) jumps = dice() < 0.4;
      const before = length(simulation.walker().position);
      simulation.step({ forward: seed % 2 ? PACES.jog : PACES.walk, turn: 0, jump: jumps }, STEP);
      const rise = length(simulation.walker().position) - before;
      assert.ok(rise <= ENTERING.rises, `in world ${seed} he is thrown up ${rise.toFixed(0)} m`);
      assert.ok(length(simulation.walker().position) - RADIUS < 5, `in world ${seed} he climbs into the sky`);
      assert.ok(!simulation.falling.isFalling(), `in world ${seed} a free fall begins on flat land`);
    }
    if (aheadOf(simulation.walker().position) > shuts[0]!.from - 1) met += 1;
  }
  assert.ok(met > WORLDS / 2, `only ${met} walks met anything`);
});

test('a fall begins once, never lifts the body, and ends on the ground, whatever stands in its way', () => {
  const steps = (seed: number): ((ahead: number) => number) => {
    const dice = createRng(seed);
    const [begins, wide, high, slope] = [20 + dice() * 60, 4 + dice() * 40, 10 + dice() * 700, 1 + dice() * 12];
    const isRow = dice() < 0.5;
    return (ahead) => (ahead < begins || (isRow && Math.floor((ahead - begins) / wide) % 2) ? 0 : Math.min(high, (ahead - begins) * (seed % 3 ? Infinity : slope)));
  };
  for (let seed = 0; seed < WORLDS / 2; seed++) {
    const heightAt = steps(seed);
    const simulation = droppedFrom(600, { ...BARE_LAND, under: (at: Vec3) => ({ radius: RADIUS + heightAt(aheadOf(at)) }) });
    let [begins, wasFalling, high] = [0, false, length(simulation.walker().position)];
    fallsFor(simulation, 18, () => ({ pitch: 1 }), () => {
      const isFalling = simulation.falling.isFalling();
      const next = length(simulation.walker().position);
      assert.ok(next - high <= ENTERING.rises, `world ${seed} throws him up ${(next - high).toFixed(0)} m`);
      begins += Number(isFalling && !wasFalling);
      [wasFalling, high] = [isFalling, next];
    });
    assert.equal(begins, 1, `in world ${seed} the fall begins ${begins} times`);
    assert.ok(simulation.walker().grounded, `in world ${seed} he never lands`);
  }
});

test('a step is climbed, a wall is not, and what shuts all round leaves the body where it was', () => {
  const [from, to]: readonly Vec3[] = [[0, 100, 0], [0, 99, 14]];
  assert.ok(!isInside(() => 101, to!, 100));
  assert.ok(isInside(() => 103, to!, 100));
  assert.equal(heldOutside(from!, to!, () => false), to);
  assert.equal(heldOutside(from!, to!, () => true), from);
  const beside = heldOutside(from!, to!, (at) => at === to);
  assert.deepEqual(normalize(beside), [0, 1, 0]);
  assert.ok(Math.abs(length(beside) - length(to!)) < 1e-9);
});
