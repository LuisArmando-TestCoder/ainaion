/** @central How a hand gets to the wall. It travels there: from one frame to the next it moves only a little way, it is never suddenly somewhere else, and a body that stands still takes its time over it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIDES } from '../src/engine/body/anatomy.ts';
import { distanceBetween, sub, type Vec3 } from '../src/engine/math/index.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createSimulation, PACES } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { EAST, type Local, ORIGIN, shapedTerrain } from './support/terrains.ts';

const TICK = 1 / 60;
const TICKS = 240;
const FASTEST = { standing: 5, walking: 7 } as const;
const LEAST_SECONDS = 0.6;
const beside: Readonly<Record<string, (at: Local) => number>> = {
  'a wall': ({ north }) => (north > 0.45 ? 6 : 0),
  'a steep slope': ({ north }) => north * 1.11,
};

for (const [name, shape] of Object.entries(beside)) for (const [gait, forward] of [['standing', 0], ['walking', PACES.walk]] as const) {
  test(`${gait} beside ${name}: a hand travels to its place`, () => {
    const bracing = createBracing();
    const touching = createTouching([bracing]);
    const simulation = createSimulation(shapedTerrain(shape), ORIGIN, EAST, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, bracing, touching);
    const handsNow = (): readonly Vec3[] => SIDES.map((side) => sub(simulation.body()[`hand${side}`], simulation.body().chest));
    let before = handsNow();
    let fastest = 0;
    let onTheWay = 0;
    let arrivedAfter = Infinity;
    for (let tick = 0; tick < TICKS; tick++) {
      simulation.step({ forward, turn: 0 }, TICK);
      const now = handsNow();
      fastest = Math.max(fastest, ...now.map((hand, index) => distanceBetween(hand, before[index]!) / TICK));
      before = now;
      const touch = touching.held('handR');
      if (touch) onTheWay += TICK;
      if (touch && touch.share >= 1 && !touch.isStepping) arrivedAfter = Math.min(arrivedAfter, onTheWay);
    }
    assert.ok(fastest < FASTEST[gait], `the hand moved at ${fastest.toFixed(1)} metres a second`);
    if (gait === 'standing') assert.ok(arrivedAfter > LEAST_SECONDS && arrivedAfter < Infinity, `it was there after ${arrivedAfter.toFixed(2)} s`);
  });
}
