import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { biomeAt, type Biome, type Point } from '../src/engine/world/biome.ts';
import { surfaceHeight } from '../src/engine/world/terrain.ts';
import { BIOME, PLANET } from '../src/engine/world/terrain-params.ts';

const SEED = 7;
const STEP_METRES = 0.5;
const PROBE = BIOME.slopeSpan;
const WEIGHTS = ['rock', 'snow', 'meadow', 'sand'] as const;

const normalise = (v: Point): Point => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};

const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function ground(direction: Point): Point {
  const r = PLANET.radius + surfaceHeight(direction[0] * PLANET.radius, direction[1] * PLANET.radius, direction[2] * PLANET.radius, SEED);
  return [direction[0] * r, direction[1] * r, direction[2] * r];
}

function biomeOnGround(direction: Point): Biome {
  const helper: Point = Math.abs(direction[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const east = normalise(cross(helper, direction));
  const north = cross(direction, east);
  const nudge = (axis: Point, sign: number): Point => ground(normalise([0, 1, 2].map((k) => direction[k]! + (sign * axis[k]! * PROBE) / PLANET.radius) as unknown as Point));
  const across = [0, 1, 2].map((k) => nudge(east, 1)[k]! - nudge(east, -1)[k]!) as unknown as Point;
  const along = [0, 1, 2].map((k) => nudge(north, 1)[k]! - nudge(north, -1)[k]!) as unknown as Point;
  let normal = normalise(cross(across, along));
  if (normal[0] * direction[0] + normal[1] * direction[1] + normal[2] * direction[2] < 0) normal = [-normal[0], -normal[1], -normal[2]];
  return biomeAt(ground(direction), normal, SEED);
}

function walk(random: () => number, steps: number): Point[] {
  const z = random() * 2 - 1;
  const a = random() * Math.PI * 2;
  const start: Point = [Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z];
  const axis = normalise(cross(start, normalise([random() - 0.5, random() - 0.5, random() - 0.5])));
  const tangent = cross(axis, start);
  const angle = STEP_METRES / PLANET.radius;
  return Array.from({ length: steps }, (_, i) => normalise([0, 1, 2].map((k) => start[k]! * Math.cos(i * angle) + tangent[k]! * Math.sin(i * angle)) as unknown as Point));
}

test('rock, snow, meadow and sand weights always share the ground exactly', () => {
  const random = createRng(4);
  for (const direction of walk(random, 2000)) {
    const biome = biomeOnGround(direction);
    const total = WEIGHTS.reduce((sum, name) => sum + biome[name], 0);
    assert.ok(Math.abs(total - 1) < 1e-9, `weights sum to ${total}`);
    WEIGHTS.forEach((name) => assert.ok(biome[name] >= 0 && biome[name] <= 1, `${name} ${biome[name]}`));
  }
});

const greenShare = (biome: Biome): number | undefined => (biome.meadow + biome.sand > 0.5 ? biome.meadow / (biome.meadow + biome.sand) : undefined);

test('climate biomes melt into each other: meadow and sand trade places by under 5% per half metre', () => {
  const random = createRng(11);
  let steepest = 0;
  for (let path = 0; path < 12; path++) {
    const shares = walk(random, 1200).map((d) => greenShare(biomeOnGround(d)));
    shares.slice(1).forEach((share, i) => {
      const before = shares[i];
      if (share !== undefined && before !== undefined) steepest = Math.max(steepest, Math.abs(share - before));
    });
  }
  assert.ok(steepest < 0.05, `meadow share jumped by ${steepest.toFixed(3)} over ${STEP_METRES} m`);
});

test('rock and snow soften in over metres, never at a line', () => {
  const random = createRng(13);
  let steepest = 0;
  for (let path = 0; path < 12; path++) {
    const samples = walk(random, 1200).map(biomeOnGround);
    samples.slice(1).forEach((biome, i) => {
      (['rock', 'snow'] as const).forEach((name) => (steepest = Math.max(steepest, Math.abs(biome[name] - samples[i]![name]))));
    });
  }
  assert.ok(steepest < 0.2, `a rock or snow weight jumped by ${steepest.toFixed(3)} over ${STEP_METRES} m`);
});

test('meadow gives way to sand over tens of metres, not at a line', () => {
  const random = createRng(23);
  const widths: number[] = [];
  for (let path = 0; path < 40 && widths.length < 6; path++) {
    let lushAt = -1;
    walk(random, 4000).forEach((direction, i) => {
      const share = greenShare(biomeOnGround(direction));
      if (share === undefined) return;
      if (share > 0.9) lushAt = i;
      if (share < 0.1 && lushAt >= 0) {
        widths.push((i - lushAt) * STEP_METRES);
        lushAt = -1;
      }
    });
  }
  assert.ok(widths.length > 0, 'no meadow-to-sand crossing found');
  const narrowest = Math.min(...widths);
  assert.ok(narrowest > 15, `a meadow turned to sand within ${narrowest.toFixed(1)} m`);
});

test('snow only ever borders tundra or rock: no meadow or sand touches it', () => {
  const random = createRng(23);
  let closest = 0;
  for (let path = 0; path < 16; path++) {
    for (const direction of walk(random, 1200)) {
      const biome = biomeOnGround(direction);
      closest = Math.max(closest, Math.min(biome.snow, biome.meadow + biome.sand));
    }
  }
  assert.ok(closest < 0.02, `snow and soft ground overlap by ${closest.toFixed(3)}`);
});

test('the tundra band between meadow and snow is wide enough to walk through', () => {
  assert.ok(BIOME.tundraBand - BIOME.tundraGap >= 0.15);
  assert.ok(BIOME.tundraGap > 0);
});
