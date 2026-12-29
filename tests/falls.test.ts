import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fallsWithinHearing, FALLS_HEARD, hearingOf } from '../src/app/audio/fall-voices.ts';
import { FALL_MIST, fallMistWgsl, mistScaleOf } from '../src/engine/gpu/shaders/fall-mist.wgsl.ts';
import { add, distanceBetween, normalize, scale } from '../src/engine/math/index.ts';
import { buildPlanet, createWoods, FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { assertShortSteps } from './support/short-steps.ts';
import { banksOf, banksPatiently, FALL_BANKS, RIVER_BANKS } from '../src/engine/world/rivers/index.ts';
import { RIVER_MESH, riverBody } from '../src/engine/mesh/river-mesh.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const FAR = 99;
const rivers = VOLUNA_OF_THE_WORLD.rivers!;
const falls = rivers.fallsOf(WORLD_SEED);
const banks = banksOf(rivers, WORLD_SEED);
const { radius } = VOLUNA_OF_THE_WORLD.shape;

test('water lands below its lip, at the level of its pool', () => {
  falls.forEach(({ lip, foot, drop, pool }) => {
    assert.ok(Math.abs(Math.hypot(...foot) - radius - pool.level) < 1e-3);
    assert.ok(Math.abs(Math.hypot(...lip) - Math.hypot(...foot) - drop) < 1e-3);
  });
});

test('every fall has rocks and ferns on its banks, and none of them stands in the stream', () => {
  falls.forEach(({ foot, drop }) => {
    const reach = FALL_BANKS.reach.from + FALL_BANKS.reach.perDrop * drop + 1;
    const beside = banks.filter(({ up }) => distanceBetween(scale(up, Math.hypot(...foot)), foot) < reach);
    (['wetStone', 'fern'] as const).forEach((kind) => assert.ok(beside.filter((one) => one.kind === kind).length > 12));
  });
  const deepest = (kind: string) => Math.min(...[FALL_BANKS.dressed, RIVER_BANKS.along].flatMap((kinds) => Object.entries(kinds).filter(([one]) => one === kind).map(([, { toBank }]) => toBank[0])));
  banks.forEach(({ kind, up }) => assert.ok(rivers.riverAt(up, WORLD_SEED)!.toBank >= deepest(kind)));
});

test('the woods set the rocks of a fall down in the ground of Voluna', () => {
  const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
  const woods = createWoods(planet, { isClear: () => true, pathMetres: () => FAR });
  const { foot } = falls[0]!;
  const stones = woods.plotsNear(normalize(foot), 12).flatMap((plot) => woods.plotAt(plot, 'standing').plants).filter(({ kind, foot: at }) => kind === 'wetStone' && distanceBetween(at, foot) < 24);
  assert.ok(stones.length >= 6, `${stones.length} stones`);
});

test('moss is thick beside a fall and gone where the river runs quietly', () => {
  const { foot, toward, pool } = falls[0]!;
  const aside = normalize([foot[1] * toward[2] - foot[2] * toward[1], foot[2] * toward[0] - foot[0] * toward[2], foot[0] * toward[1] - foot[1] * toward[0]]);
  assert.ok(rivers.mossed.measure(normalize(add(foot, scale(aside, pool.half + 1))), WORLD_SEED) > 0.6);
  assert.equal(rivers.mossed.measure(normalize(add(foot, scale(aside, 70))), WORLD_SEED), 0);
});

test('every fall has its own spray where it lands', () => {
  const written = fallMistWgsl({ recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED })!;
  assert.ok(falls.length > 0);
  assert.equal(Number(/array<Fall, (\d+)>/.exec(written)![1]), falls.length);
  falls.forEach(({ foot }) => assert.ok(written.includes(foot.map((metres) => metres.toFixed(4)).join(', '))));
});

test('falling water is several sheets, one before the other, each rounded towards whoever looks at it', () => {
  const { corners } = riverBody(rivers, WORLD_SEED);
  const falling = Array.from({ length: corners.length / RIVER_MESH.floats }, (_, corner) => corner * RIVER_MESH.floats).filter((first) => corners[first + 10]! < 0);
  assert.equal(new Set(falling.map((first) => corners[first + 13])).size, RIVER_MESH.sheets.length);
  RIVER_MESH.sheets.slice(1).forEach(({ ahead, wide }, before) => {
    assert.ok(ahead > RIVER_MESH.sheets[before]!.ahead);
    assert.ok(wide < RIVER_MESH.sheets[before]!.wide);
  });
  assert.ok(RIVER_MESH.bulges > 0);
});

test('a small fall throws less mist than a great one, and a planet without rivers has none', () => {
  assert.ok(mistScaleOf({ drop: 3, half: 1.5 }) < mistScaleOf({ drop: 20, half: 1.5 }));
  assert.ok(mistScaleOf({ drop: 0.1, half: 0.1 }) >= FALL_MIST.measured.least);
  assert.equal(fallMistWgsl({ recipe: FIRST_PLANET, seed: WORLD_SEED }), undefined);
});

test('only the nearest falls are heard, and one that sounds is kept a little longer than one that starts', () => {
  const [first] = falls;
  const far = (metres: number) => add(first!.foot, scale(normalize(first!.foot), metres));
  assert.ok(fallsWithinHearing(falls, first!.foot, () => false).length <= FALLS_HEARD.atOnce);
  assert.equal(fallsWithinHearing(falls, first!.foot, () => false)[0], first);
  const between = hearingOf(first!) * (1 + FALLS_HEARD.leftAt) / 2;
  assert.equal(fallsWithinHearing([first!], far(between), () => false).length, 0);
  assert.equal(fallsWithinHearing([first!], far(between), () => true).length, 1);
  assert.ok(hearingOf({ half: 1.2, drop: 3 }) < 130, 'a small fall in a cave is heard on the plateau above it');
});

test('what grows beside the falls is worked out in steps so short that no picture waits for them', () => {
  assertShortSteps('banks of the falls', () => banksPatiently(rivers, WORLD_SEED), 900);
});
