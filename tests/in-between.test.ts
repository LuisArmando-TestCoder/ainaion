/** @central Whatever is drawn between two steps keeps pace with the body and the camera, at any rate of pictures and in slow motion. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInBetween } from '../src/app/in-between.ts';
import { createWornBody } from '../src/app/worn-body.ts';
import { notedThings, thingsBetween } from '../src/app/worn-things.ts';
import { advanceClock, MAX_STEPS_PER_FRAME, STEP_SECONDS } from '../src/engine/clock/index.ts';
import { distanceBetween, length, mix, type Vec3 } from '../src/engine/math/index.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { GLIDER_ROW } from '../src/engine/world/index.ts';
import { withWingsOpen } from './support/glider-outing.ts';

const RATES = [24, 30, 45, 60, 75, 120, 144];
const UNEVEN = 0.3;

interface Pictures {
  readonly rate: number;
  readonly seconds: number;
  readonly timeScale?: number;
  readonly step: () => void;
  readonly draw: (blend: number, steps: number) => void;
}

function showPictures({ rate, seconds, timeScale = 1, step, draw }: Pictures): void {
  const dice = createRng(rate);
  let pending = 0;
  for (let picture = 0; picture < rate * seconds; picture++) {
    const { steps, blend, pending: left } = advanceClock(pending, (1 + (dice() - 0.5) * 2 * UNEVEN) / rate, timeScale);
    pending = left;
    for (let each = 0; each < steps; each++) step();
    draw(blend, steps);
  }
}

test('what moves evenly is drawn evenly, however many steps one picture spans', () => {
  for (const timeScale of [1, 0.2]) for (const rate of RATES) {
    const pace = 9;
    const glide = createInBetween(1, { stride: 1, farthestMove: 0.5 });
    let steps = 0;
    let farthest = 0;
    showPictures({
      rate, seconds: 4, timeScale,
      step: () => { steps += 1; },
      draw: (blend) => {
        const at = steps * STEP_SECONDS;
        const [shown] = glide.mix(Float32Array.of(pace * at), 1, at, blend);
        if (steps > MAX_STEPS_PER_FRAME) farthest = Math.max(farthest, Math.abs(shown! - pace * (at - (1 - blend) * STEP_SECONDS)));
      },
    });
    assert.ok(farthest < 1e-3, `at ${rate} pictures a second it is drawn ${(farthest * 100).toFixed(1)} cm off its way`);
  }
});

test('what jumps is shown where it is, and never on the way', () => {
  const glide = createInBetween(1, { stride: 1, farthestMove: 0.5 });
  glide.mix(Float32Array.of(0), 1, 0, 0.5);
  assert.equal(glide.mix(Float32Array.of(3), 1, 2 * STEP_SECONDS, 0.5)[0], 3);
  assert.equal(glide.mix(Float32Array.of(3.2), 1, (MAX_STEPS_PER_FRAME + 4) * STEP_SECONDS, 0.5)[0], Math.fround(3.2));
});

test('the glider in flight is drawn at the same moment as the body that hangs from it', () => {
  for (const rate of [30, 60, 120]) {
    const { simulation, gliding, until, go } = withWingsOpen(60);
    until('flying', { forward: 3.3 }, undefined, 8);
    go(1, { flyer: { bank: 0, pitch: 0 } });
    const worn = createWornBody();
    let noted = notedThings(simulation, worn, simulation.body().pelvis);
    let [before, spans, slips]: [Vec3, number, number] = [gliding.placed().at, 0, 0];
    showPictures({
      rate, seconds: 2,
      step: () => {
        before = gliding.placed().at;
        noted = notedThings(simulation, worn, simulation.body().pelvis);
        go(STEP_SECONDS / 2, { flyer: { bank: 0.4, pitch: 0 } });
      },
      draw: (blend, steps) => {
        const shown = thingsBetween(noted, notedThings(simulation, worn, simulation.body().pelvis), blend).rows.staff;
        const wing: Vec3 = [shown[GLIDER_ROW.at]!, shown[GLIDER_ROW.at + 1]!, shown[GLIDER_ROW.at + 2]!];
        if (steps > 0 && spans > 0) slips = Math.max(slips, distanceBetween(wing, mix(before, gliding.placed().at, blend)));
        spans = Math.max(spans, steps);
      },
    });
    assert.ok(gliding.isFlying() && length(gliding.flight()!.velocity) > 4, 'it flies');
    if (rate <= 60) assert.ok(spans > 1, 'some picture spans several steps');
    assert.ok(slips < 0.01, `at ${rate} pictures a second it slips ${(slips * 100).toFixed(1)} cm`);
  }
});
