/** @central What the eye may never see on running water again: a border drawn by a triangle, foam that is switched on at a line, a river that goes white before its lip, a fall with ruled sides, mist of another white than its fall, and a rainbow of three stripes. The bow is worked out here from the same numbers the shader has. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FALL_MIST, fallMistWgsl } from '../src/engine/gpu/shaders/fall-mist.wgsl.ts';
import { RIFT_STREAM_WGSL } from '../src/engine/gpu/shaders/rift-stream.wgsl.ts';
import { RIVER_WATER } from '../src/engine/gpu/shaders/river-water.wgsl.ts';
import { riverWgsl } from '../src/engine/gpu/shaders/river.wgsl.ts';
import { RIVER_MESH } from '../src/engine/mesh/river-mesh.ts';
import { RAINBOW, WATERFALL_LOOK } from '../src/engine/techniques/index.ts';
import { RIVER_BANKS } from '../src/engine/world/rivers/index.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const plan = { recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED };
const waters = { river: riverWgsl(plan), brook: RIFT_STREAM_WGSL };

test('water is gone where no metre of it lies over the ground, and long before its strip of triangles ends', () => {
  const { from, stripEnds } = RIVER_WATER.shore;
  assert.ok(from > 0);
  assert.ok(stripEnds[1] < RIVER_MESH.over);
  for (const [name, code] of Object.entries(waters)) {
    const covers = [...code.matchAll(/let covers = [^;]+;/g)].map(([line]) => line);
    assert.equal(covers.length, 2, name);
    assert.ok(covers.some((line) => line.includes('* shore.covers')), name);
    assert.ok(covers.some((line) => line.includes('* againstGround(')), name);
  }
});

test('a bank holds the water back, and the water ends at a line that darkens its bed', () => {
  const { shore, holds, film } = RIVER_WATER;
  assert.ok(shore.over <= 0.03, 'the edge is a haze again');
  assert.ok(holds.least < 0.1 && film.darkens < 0.5);
  for (const [name, code] of Object.entries(waters)) ['let speed = heldByBank(', 'lippedBy(', '* filmDarkens(hides)', '* shore.mirrors'].forEach((part) => assert.ok(code.includes(part), `${name}: ${part}`));
});

test('no river goes white before its lip: only the water that has landed is', () => {
  const { lines } = VOLUNA_OF_THE_WORLD.rivers!.netOf(WORLD_SEED);
  const calm = lines.flatMap((line) => line.filter(({ level }, index) => {
    const before = line.slice(Math.max(0, index - 4), index + 1);
    return level - (line[index + 1]?.level ?? level) > 3 && before[0]!.level - level < 0.2;
  }));
  assert.ok(calm.length > 0);
  calm.forEach(({ white }) => assert.ok(white <= RIVER_BANKS.quiet.white, `${white}`));
});

test('the sides of a fall come loose in tongues as it falls, and stay on its strip', () => {
  const { reach, most } = WATERFALL_LOOK.tongues;
  assert.ok(reach[1] >= 4 * reach[0]);
  assert.ok(1 + most / 2 < RIVER_MESH.over);
});

test('a fall, its pool and its mist share one white', () => {
  assert.equal(waters.river.split('whiteInLight(').length - 1, 3);
  assert.match(fallMistWgsl(plan)!, /let glow = .*whiteInLight\(/);
  assert.deepEqual(FALL_MIST.droplets, [0.8, 0.85, 0.86]);
});

const band = (inside: number, { blurs, inward }: { readonly blurs: number; readonly inward: number }): number => 1 / (1 + Math.exp(-inside / blurs)) / (1 + Math.max(inside, 0) / inward) ** 1.5;
const bowAt = (away: number): readonly number[] => RAINBOW.first.edges.map((edge, channel) => band(edge - away, RAINBOW.first) * RAINBOW.first.gain + band(away - RAINBOW.second.edges[channel]!, RAINBOW.second) * RAINBOW.second.gain);
const sum = (color: readonly number[]): number => color.reduce((all, one) => all + one, 0);

test('the rainbow has no stripes: its colors overlap, red lies outside, and the sky is paler inside than outside', () => {
  const across = Array.from({ length: 600 }, (_, step) => bowAt(30 + step * 0.05));
  for (const channel of [0, 1, 2]) {
    const steps = across.slice(1).map((color, index) => Math.abs(color[channel]! - across[index]![channel]!));
    assert.ok(Math.max(...steps) < 0.05, `a step of ${Math.max(...steps)}`);
  }
  const between = Array.from({ length: 40 }, (_, step) => sum(bowAt(40 + step * 0.05)));
  assert.ok(Math.min(...between) > 0.5, 'the bow is dark between two of its colors');
  const [red, , violet] = bowAt(42.6);
  assert.ok(red! > 2 * violet!);
  assert.ok(sum(bowAt(35)) > 3 * sum(bowAt(46.5)));
  const [redder, , bluer] = bowAt(50.2);
  assert.ok(redder! > bluer!);
});
