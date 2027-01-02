/** @central Whoever looks for a way never holds a step up: a hoverboard whose rider stands behind walls it cannot pass asks the land a limited number of questions in every step, and still comes over them at last. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Patient } from '../src/engine/math/patience.ts';
import { length, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { driven, type Homing, placeOf } from '../src/engine/physics/board-homing.ts';
import type { RideLand } from '../src/engine/physics/hover-ride.ts';
import { createRigidBodies } from '../src/engine/physics/rigid-bodies.ts';
import { NO_SEARCH, type Search, SEEKING, soughtOn } from '../src/engine/physics/seeking.ts';
import { frameTurn } from '../src/engine/physics/trick-flight.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const FLOOR = PLANET.radius;
const MOST_IN_A_STEP = 400;
const isWall = (x: number, y: number): boolean => Math.abs(Math.max(Math.abs(x), Math.abs(y)) - 4) < 0.5;

test('a hoverboard kept out by walls asks few questions in every step, also while its rider falls, and comes over them at last', () => {
  let asked = 0;
  const heightAt = (way: Vec3): number => (asked++, FLOOR + (isWall(way[0] * FLOOR, way[1] * FLOOR) ? 3 : 0));
  const isSolid = (point: Vec3): boolean => length(point) < heightAt(normalize(point));
  const land: RideLand = { gravity: 9.8, heightAt, isSolid, isTrunk: isSolid };
  const rigid = createRigidBodies();
  const stands: Vec3 = [1.5, 11, FLOOR + 0.34];
  let homing: Homing = { stage: 'waiting', spent: 0, at: { at: stands, turn: frameTurn(normalize(stands), [0, 1, 0]), size: 1 } };
  const hasParked = (): boolean => homing.stage === 'waiting' && homing.spent > 1;
  let most = 0;
  let seconds = 0;
  for (; seconds < 40 && !hasParked(); seconds += STEP) {
    const rider = { at: [0, Math.min(1, seconds * 3 - 2), FLOOR + Math.max(0, 2 - seconds)] as const, forward: [0, 1, 0] as const, isDown: false };
    asked = 0;
    homing = driven(homing, rigid, rider, land, STEP);
    placeOf(homing, rigid, rider);
    most = Math.max(most, asked);
  }
  assert.ok(most < MOST_IN_A_STEP, `${most} questions in one step`);
  assert.ok(hasParked(), `after ${seconds.toFixed(0)} s it is still ${homing.stage}`);
});

test('a search goes on a little in each step, and waits longer after every miss', () => {
  const takes = SEEKING.turns * 3;
  const begun: number[] = [];
  let search: Search<never> = NO_SEARCH;
  const misses = function* (): Patient<null> {
    for (let turn = 0; turn < takes; turn++) yield;
    return null;
  };
  for (let step = 0; step < 900; step++) ({ search } = soughtOn(search, true, () => (begun.push(step), misses()), STEP));
  const waits = begun.slice(1).map((step, nth) => step - begun[nth]!);
  assert.ok(waits[0]! * STEP > SEEKING.rests.first && waits.length > 2);
  assert.ok(waits.every((wait, nth) => nth === 0 || wait >= waits[nth - 1]! - 1), `waits of ${waits.join()} steps`);
});
