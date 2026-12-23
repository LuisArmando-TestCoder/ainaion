import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { dunes } from '../src/engine/world/terrain.ts';
import { TERRAIN } from '../src/engine/world/terrain-params.ts';

const WIND = [TERRAIN.windX, TERRAIN.windY, TERRAIN.windZ] as const;
const STEP_METRES = 0.5;

function slopesAlongTheWind(seed: number): { readonly lee: number[]; readonly windward: number[] } {
  const random = createRng(seed);
  const lee: number[] = [];
  const windward: number[] = [];
  for (let line = 0; line < 160; line++) {
    const start = [0, 0, 0].map(() => random() * 800 - 400);
    for (let step = 0; step < 160; step++) {
      const at = (offset: number): number => {
        const along = step * STEP_METRES + offset;
        return dunes(start[0]! + WIND[0] * along, start[1]! + WIND[1] * along, start[2]! + WIND[2] * along, 7);
      };
      const grade = (at(STEP_METRES / 2) - at(-STEP_METRES / 2)) / STEP_METRES;
      (grade < 0 ? lee : windward).push(Math.abs(grade));
    }
  }
  return { lee, windward };
}

function percentile(values: readonly number[], share: number): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length * share)]!;
}

test('dunes rise gently into the wind and fall steeply on their lee slip face', () => {
  const { lee, windward } = slopesAlongTheWind(11);
  const leeSteep = percentile(lee, 0.95);
  const windwardSteep = percentile(windward, 0.95);
  assert.ok(leeSteep > windwardSteep * 1.2, `lee p95 grade ${leeSteep.toFixed(3)} vs windward ${windwardSteep.toFixed(3)}`);
  assert.ok(lee.length < windward.length, 'the lee is not the shorter side of the dunes');
});

test('the slip face adds no cliffs on the windward side', () => {
  const { windward } = slopesAlongTheWind(12);
  const steepest = percentile(windward, 0.999);
  assert.ok(steepest < 0.85, `windward p99.9 grade ${steepest.toFixed(3)}`);
});
