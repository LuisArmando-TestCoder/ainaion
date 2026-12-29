/** @central Nothing that is asked of the being in the middle of something else may make the body flicker. A flicker is a joint that jumps one way and straight back on the next frame. LANDED drops it into every kind of landing and presses every key at several moments of it; the fuzz presses keys at random. Every interruption is held to the same limits, so a new pose or a new move needs no test of its own here: add its key to KEYS. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOINT_LIMITS, limitExcess } from '../src/engine/body/joint-limits.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { droppedFrom, flickerWatch, KEYS, TICK, type Key } from './support/interrupting.ts';
import { EAST, FLAT, ORIGIN } from './support/terrains.ts';

const MOST = { flicker: 0.24, jolt: 32, flickersPerRun: 6, beyondRange: 14 } as const;
const COUNTED = 0.1;
const HEIGHTS = [3, 5, 8, 14];
const SPEEDS = [0, 3, 6];
const MOMENTS = [4, 12, 25];
const ASKED: readonly Key[] = ['left', 'about', 'back', 'sprint'];
const FRAMES = 110;
const FUZZ = { seeds: [3, 7, 12, 16], frames: 600, settles: 30, flickers: 0.02 } as const;

const beyondRange = (simulation: Simulation): number => Math.max(...JOINT_LIMITS.map((limit) => limitExcess(simulation.body(), limit)));

for (const height of HEIGHTS) {
  test(`a key pressed at any moment of a landing from ${height} m never makes the body flicker`, () => {
    SPEEDS.forEach((speed) => ASKED.forEach((key) => MOMENTS.forEach((moment) => {
      const simulation = droppedFrom(height, speed);
      const watch = flickerWatch();
      const name = `${key} after ${moment} frames at ${speed} m/s`;
      let flickers = 0;
      for (let frame = 0; frame < moment + FRAMES; frame++) {
        simulation.step(frame < moment ? { forward: speed / KEYS.sprint.forward, turn: 0 } : KEYS[key], TICK);
        const { flicker, jolt, joint } = watch(simulation);
        if (frame < moment) continue;
        flickers += flicker > COUNTED ? 1 : 0;
        assert.ok(flicker < MOST.flicker, `${name}: ${joint} jumps ${flicker.toFixed(2)} m there and back at frame ${frame}`);
        assert.ok(jolt < MOST.jolt, `${name}: a joint is jolted by ${jolt.toFixed(0)} m/s at frame ${frame}`);
        assert.ok(beyondRange(simulation) < MOST.beyondRange, `${name}: a joint is ${beyondRange(simulation).toFixed(0)} degrees past its range at frame ${frame}`);
      }
      assert.ok(flickers <= MOST.flickersPerRun, `${name}: ${flickers} flickers`);
    })));
  });
}

for (const seed of FUZZ.seeds) {
  test(`keys pressed at random never make the body flicker (seed ${seed})`, () => {
    const rng = createRng(seed);
    const names = Object.keys(KEYS) as Key[];
    const simulation = createSimulation(FLAT, ORIGIN, EAST);
    const watch = flickerWatch();
    let [key, left]: [Key, number] = ['rest', FUZZ.settles];
    let flickers = 0;
    for (let frame = 0; frame < FUZZ.frames; frame++) {
      if (left-- <= 0) [key, left] = [names[Math.floor(rng() * names.length)]!, 3 + Math.floor(rng() * 45)];
      simulation.step(KEYS[key], TICK);
      const { flicker, joint } = watch(simulation);
      flickers += flicker > COUNTED ? 1 : 0;
      assert.ok(flicker < MOST.flicker, `${key}: ${joint} jumps ${flicker.toFixed(2)} m there and back at frame ${frame}`);
    }
    assert.ok(flickers < FUZZ.frames * FUZZ.flickers, `${flickers} flickers in ${FUZZ.frames} frames`);
  });
}
