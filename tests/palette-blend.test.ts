import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toOklab, type Colour } from '../src/engine/world/colour.ts';
import { dayStateShares, sunOver, type StateShares } from '../src/engine/world/day-state.ts';
import { FLOWER_KINDS, litColour, paintsOf } from '../src/engine/world/flora.ts';
import { meltedPaint, PALETTE_BLEND, roleOf, rulerLab, type BiomeShares } from '../src/engine/world/palette-blend.ts';
import { DAY_STATES, FLORA_BIOMES, type FloraBiome } from '../src/engine/world/palettes.ts';
import { sunDirection, DAY_SECONDS } from '../src/engine/world/sky.ts';

const only = (biome: FloraBiome): BiomeShares => Object.fromEntries(FLORA_BIOMES.map((each) => [each, each === biome ? 1 : 0])) as BiomeShares;
const shared = (a: FloraBiome, b: FloraBiome, share: number): BiomeShares => Object.fromEntries(FLORA_BIOMES.map((each) => [each, (each === a ? 1 - share : 0) + (each === b ? share : 0)])) as BiomeShares;
const state = (name: (typeof DAY_STATES)[number]): StateShares => DAY_STATES.map((each) => (each === name ? 1 : 0)) as unknown as StateShares;
const apart = (a: Colour, b: Colour): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const labApart = (a: Colour, b: Colour): number => apart(toOklab(a), toOklab(b));
const EVERY_PAINT = FLOWER_KINDS.flatMap((kind) => paintsOf(kind).map((paint) => ({ biome: kind.biome, name: `${kind.name}.${paint}`, lit: litColour(kind.biome, paint) })));
const SMALLEST_STEP_SEEN = 0.01;
const SMOOTH_STEP = 0.035;

test('the states of the day always share the whole of a place between them', () => {
  for (let second = 0; second < DAY_SECONDS; second += 7) {
    for (const up of [[1, 0, 0], [0, 0.6, 0.8], [-0.6, -0.3, 0.742]] as const) {
      const { elevation, rising } = sunOver(sunDirection(second), up);
      const shares = dayStateShares(elevation, rising);
      assert.ok(Math.abs(shares.reduce((sum, share) => sum + share, 0) - 1) < 1e-9);
      shares.forEach((share) => assert.ok(share >= 0 && share <= 1));
    }
  }
});

test('a high sun is day, a sunk sun is midnight, and the horizon is dawn while the sun climbs and dusk while it sinks', () => {
  assert.deepEqual(dayStateShares(0.9, 0), [0, 1, 0, 0]);
  assert.deepEqual(dayStateShares(-0.9, 0), [0, 0, 0, 1]);
  assert.deepEqual(dayStateShares(0, 0.5), [1, 0, 0, 0]);
  assert.deepEqual(dayStateShares(0, -0.5), [0, 0, 1, 0]);
});

test('the sun is climbing over a place at its dawn and sinking at its dusk', () => {
  const up = [1, 0, 0] as const;
  const elevationAt = (second: number): number => sunOver(sunDirection(second), up).elevation;
  for (let second = 0; second < DAY_SECONDS; second += 5) {
    const { elevation, rising } = sunOver(sunDirection(second), up);
    if (Math.abs(elevation) > 0.2 || Math.abs(rising) < 0.2) continue;
    assert.equal(rising > 0, elevationAt(second + 1) > elevationAt(second), `second ${second}`);
  }
});

test('by day in its own biome every flower paint is exactly the paint it was given', () => {
  EVERY_PAINT.forEach(({ biome, name, lit }) => assert.ok(apart(meltedPaint(biome, lit, only(biome), state('day')), lit) < 1e-6, name));
});

test('a paint moves by the step its role takes when another state of the day rules', () => {
  for (const { biome, name, lit } of EVERY_PAINT) {
    const role = roleOf(biome, lit);
    for (const [index, each] of DAY_STATES.entries()) {
      const roleStep = apart(rulerLab(biome, index, role), rulerLab(biome, 1, role)) * PALETTE_BLEND.follows;
      const paintStep = labApart(meltedPaint(biome, lit, only(biome), state(each)), lit);
      assert.ok(paintStep <= roleStep + 1e-6, `${name} at ${each} moves further than its role`);
    }
  }
});

test('midnight and dusk are seen on the flowers of every biome', () => {
  for (const biome of FLORA_BIOMES) {
    for (const each of ['dusk', 'midnight'] as const) {
      const moved = EVERY_PAINT.filter((paint) => paint.biome === biome).map(({ lit }) => labApart(meltedPaint(biome, lit, only(biome), state(each)), lit));
      assert.ok(Math.max(...moved) > SMALLEST_STEP_SEEN, `${biome} looks the same at ${each} as by day`);
    }
  }
});

test('palettes melt without a jump through the day and across a border', () => {
  const up = [0.8, 0.2, 0.566] as const;
  for (const { biome, name, lit } of EVERY_PAINT) {
    const neighbour = FLORA_BIOMES[(FLORA_BIOMES.indexOf(biome) + 1) % FLORA_BIOMES.length]!;
    let before = meltedPaint(biome, lit, only(biome), dayStateShares(...Object.values(sunOver(sunDirection(0), up)) as [number, number]));
    for (let second = 4; second <= DAY_SECONDS; second += 4) {
      const now = meltedPaint(biome, lit, only(biome), dayStateShares(...Object.values(sunOver(sunDirection(second), up)) as [number, number]));
      assert.ok(labApart(before, now) < SMOOTH_STEP, `${name} jumps at second ${second}`);
      before = now;
    }
    for (let share = 0; share < 0.5; share += 0.02) {
      const here = meltedPaint(biome, lit, shared(biome, neighbour, share), state('day'));
      const next = meltedPaint(biome, lit, shared(biome, neighbour, share + 0.02), state('day'));
      assert.ok(labApart(here, next) < SMOOTH_STEP, `${name} jumps toward ${neighbour} at share ${share.toFixed(2)}`);
    }
  }
});
