import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNewts, DEN_HOME_FLOATS, legFrame, NEWT, NEWT_LIFE, type Newt, reachOf } from '../src/engine/life/index.ts';
import { add, distanceBetween, hurried, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { loadCavePatiently, NEWT_JOINTS } from '../src/engine/mesh/index.ts';
import { CAVE_SPACE } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const FAR: Vec3 = [0, 500, 0];
const { radius } = CAVE_SPACE;
const space = {
  radius,
  worldOf: ([x, y, z]: Vec3): Vec3 => scale(normalize([x, radius, z]), radius + y),
  localOf: (world: Vec3): Vec3 => [(world[0] * radius) / world[1], Math.hypot(...world) - radius, (world[2] * radius) / world[1]],
};
const { dens } = hurried(loadCavePatiently());
const fresh = () => createNewts(dens, space);
const footOf = (newt: Newt, leg: number): Vec3 => space.localOf(newt.body.legs[leg]!.foot);

interface Walk {
  slip: number;
  stretch: number;
  floats: number;
  leap: number;
  walked: number;
  shut: number;
  knees: number;
  steps: number;
}

function walkOf(minutes: number, beingAt: (newt: Newt, tick: number) => Vec3): readonly Walk[] {
  const newts = createNewts(dens, space);
  const walks = newts.each().map((): Walk => ({ slip: 0, stretch: 0, floats: 0, leap: 0, walked: 0, shut: 0, knees: 0, steps: 0 }));
  const ticks = Math.round((minutes * 60) / STEP);
  const beings = newts.each();
  for (let tick = 0; tick < ticks; tick++) {
    const before = [...newts.each()];
    const beside = beings[Math.floor((tick / ticks) * beings.length)]!;
    newts.step(beingAt(beside, tick), STEP);
    newts.each().forEach((newt, index) => {
      const [old, walk] = [before[index]!, walks[index]!];
      if (old === newt) return;
      walk.walked += distanceBetween(old.body.spine[0]!, newt.body.spine[0]!);
      const [x, , z] = space.localOf(newt.body.spine[0]!);
      if (!newt.den.isOpen(x, z)) walk.shut++;
      newt.body.legs.forEach((leg, own) => {
        const last = old.body.legs[own]!;
        const moved = distanceBetween(last.foot, leg.foot);
        if (last.gripping && leg.gripping) walk.slip = Math.max(walk.slip, moved);
        if (last.gripping && !leg.gripping) walk.steps++;
        walk.leap = Math.max(walk.leap, moved / newt.size);
        walk.stretch = Math.max(walk.stretch, distanceBetween(leg.foot, legFrame(newt.plan, newt.body.spine, leg).hip) / reachOf(newt.plan));
        const [fx, fy, fz] = footOf(newt, own);
        if (leg.gripping) walk.floats = Math.max(walk.floats, Math.abs(fy - newt.den.heightAt(fx, fz)));
      });
    });
  }
  return walks;
}

const worst = (walks: readonly Walk[], of: keyof Walk): number => Math.max(...walks.map((walk) => walk[of]));

test('every newt of the caves walks on its own feet: they hold the drawn rock, never slide, never leap and never leave the leg', () => {
  for (const beingAt of [({ home }: Newt): Vec3 => [home[0] + 5, home[1], home[2]], ({ home }: Newt, tick: number): Vec3 => add(home, [Math.sin(tick * 0.01) * 2, 0, Math.cos(tick * 0.013) * 2])]) {
    const walks = walkOf(4, beingAt);
    assert.equal(worst(walks, 'slip'), 0, 'a foot slid');
    assert.ok(worst(walks, 'stretch') <= 1 + 1e-6, 'a foot left its leg');
    assert.ok(worst(walks, 'floats') < 0.012, 'a foot hangs over the rock or sinks into it');
    assert.ok(worst(walks, 'leap') < 0.09, 'a foot leapt');
  }
});

test('a newt that rests keeps all its feet still', () => {
  const newts = fresh();
  let stood = 0;
  const still = new Map<number, number>();
  for (let tick = 0; tick < 60 * 90; tick++) {
    const before = [...newts.each()];
    newts.step(before[Math.floor(tick / 60 / 90 * before.length)]!.home.map((value, axis) => value + (axis === 0 ? 4 : 0)) as unknown as Vec3, STEP);
    newts.each().forEach((newt, index) => {
      const old = before[index]!;
      const isStill = old !== newt && newt.body.speed === 0;
      still.set(index, isStill ? (still.get(index) ?? 0) + 1 : 0);
      if (still.get(index)! < 60) return;
      stood++;
      assert.ok(newt.body.legs.every((leg, own) => leg.gripping && distanceBetween(leg.foot, old.body.legs[own]!.foot) === 0), `newt ${index} treads on the spot`);
    });
  }
  assert.ok(stood > 1000);
});

test('newts run from the being, and one far away takes no work at all', () => {
  const ran = fresh().each().map((_, index) => {
    const own = fresh();
    const start = space.localOf(own.each()[index]!.body.spine[0]!);
    for (let tick = 0; tick < 90; tick++) own.step(start, STEP);
    return distanceBetween(space.localOf(own.each()[index]!.body.spine[0]!), start);
  });
  assert.ok(Math.min(...ran) > 0.2, `one runs only ${Math.min(...ran).toFixed(2)} m`);
  assert.ok(ran.reduce((sum, metres) => sum + metres, 0) / ran.length > 0.45);
  const newts = fresh();
  newts.step(space.localOf(newts.each()[0]!.body.spine[0]!), STEP);
  const before = [...newts.each()];
  newts.step(FAR, STEP);
  assert.deepEqual(newts.each().filter((newt, index) => newt !== before[index]), []);
});

test('the skin, the spine and the legs of a newt count the same joints', () => {
  assert.equal(NEWT_JOINTS.spine, NEWT.spineHeights.length);
  assert.ok(NEWT_LIFE.calmBeyond > NEWT_LIFE.startledWithin);
  const open = Array.from({ length: dens.homes.length / DEN_HOME_FLOATS }, (_, index) => dens.open.subarray(index * dens.side ** 2, (index + 1) * dens.side ** 2).reduce((sum, cell) => sum + cell, 0));
  assert.ok(open.every((cells) => cells > 30), 'a newt has no ground to walk on');
});
