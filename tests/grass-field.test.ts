import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { FACES, type Direction } from '../src/engine/world/cube-sphere.ts';
import {
  bladeDirection,
  BLADES,
  CLUMPS,
  layoutOf,
  cellOf,
  GRASS,
  grassPatches,
  ownsBlade,
  PATCH_SIDE,
  patchKey,
  projectOntoFace,
  REACH_METRES,
  scatteredShare,
  SNAP_METRES,
  STRANDS,
  type GrassLayer,
  thickness,
} from '../src/engine/world/grass-field.ts';
import { bladeVertices, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { WORLD_SEED } from '../src/engine/world/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';
import { ALL_GRASS } from '../src/engine/world/sand-grass.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const randomDirection = (random: () => number): Direction => {
  const z = random() * 2 - 1;
  const angle = random() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(angle), r * Math.sin(angle), z];
};

const arcMetres = (a: Direction, b: Direction): number => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * PLANET.radius;

const offsetBy = (direction: Direction, metres: number, heading: number): Direction => {
  const helper: Direction = Math.abs(direction[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = normalise(cross(helper, direction));
  const e2 = cross(direction, e1);
  const angle = metres / PLANET.radius;
  const tangent = [0, 1, 2].map((k) => e1[k]! * Math.cos(heading) + e2[k]! * Math.sin(heading));
  return normalise([0, 1, 2].map((k) => direction[k]! * Math.cos(angle) + tangent[k]! * Math.sin(angle)) as unknown as Direction);
};

function cross(a: Direction, b: Direction): Direction {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalise(v: Direction): Direction {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
}

const covered = (direction: Direction, point: Direction): boolean =>
  grassPatches(direction).some((patch) => {
    if (!ownsBlade(patch.face, point)) return false;
    const uv = projectOntoFace(patch.face, point)!;
    const x = cellOf(uv.s) - patch.cellX;
    const y = cellOf(uv.t) - patch.cellY;
    return x >= 0 && x < PATCH_SIDE && y >= 0 && y < PATCH_SIDE;
  });

test('every ground point within reach of the walker lies in exactly one owned patch cell, even at face seams and corners', () => {
  const random = createRng(41);
  const seams: Direction[] = [normalise([1, 1, 0.0001]), normalise([1, 1, 1]), normalise([1, 0.02, -0.01])];
  const walkers = [...seams, ...Array.from({ length: 60 }, () => randomDirection(random))];
  for (const walker of walkers) {
    for (let k = 0; k < 40; k++) {
      const point = offsetBy(walker, random() * REACH_METRES, random() * Math.PI * 2);
      assert.ok(covered(walker, point), `point ${arcMetres(walker, point).toFixed(1)} m from walker not covered`);
      const owners = FACES.filter((_, face) => ownsBlade(face, point));
      assert.equal(owners.length, 1);
    }
  }
});

test('the patch origin only changes after the walker crosses a snap cell, so the scatter is rebuilt rarely', () => {
  const random = createRng(3);
  let rebuilds = 0;
  let key = '';
  let walker = randomDirection(random);
  const heading = random() * Math.PI * 2;
  const metresWalked = 100;
  const stride = 0.05;
  for (let walked = 0; walked < metresWalked; walked += stride) {
    walker = offsetBy(walker, stride, heading);
    const next = patchKey(grassPatches(walker));
    if (next !== key) rebuilds++;
    key = next;
  }
  assert.ok(rebuilds <= (2 * metresWalked) / SNAP_METRES + 4, `rebuilt ${rebuilds} times over ${metresWalked} m`);
});

test('neighbouring blades sit about one spacing apart anywhere on the planet', () => {
  const random = createRng(12);
  for (let i = 0; i < 200; i++) {
    const face = Math.floor(random() * 6);
    const range = Math.floor(2 / (GRASS.spacing / (PLANET.radius * Math.PI / 4)));
    const x = Math.floor(random() * (range - 1));
    const y = Math.floor(random() * (range - 1));
    const here = bladeDirection(face, x, y, 0, 0);
    const gap = Math.max(arcMetres(here, bladeDirection(face, x + 1, y, 0, 0)), arcMetres(here, bladeDirection(face, x, y + 1, 0, 0)));
    assert.ok(gap > GRASS.spacing * 0.6 && gap < GRASS.spacing * 1.05, `gap ${gap.toFixed(3)} m`);
  }
});

test('far clumps take over where single blades thin out, so the meadow has no visible edge', () => {
  assert.ok(CLUMPS.growsFrom < BLADES.fadeStart && CLUMPS.grownBy <= BLADES.fadeEnd, 'clumps must be fully grown before the blades are gone');
  assert.ok(CLUMPS.fadeEnd >= BLADES.fadeEnd * 3, 'clumps reach at least three times further than blades');
  assert.ok(CLUMPS.width >= CLUMPS.spacing, 'clump cards must be wide enough to close the gaps between them');
});

test('every layer covers its whole ring around the walker with a bounded number of blades', () => {
  const random = createRng(8);
  for (const layer of ALL_GRASS) {
    const layout = layoutOf(layer, PLANET.radius);
    assert.ok(layout.innerMetres <= Math.max(0, layer.growsFrom - layout.snapMetres), `${layer.name} leaves a hole`);
    assert.ok(layout.maxBlades < 145_000, `${layer.name} may scatter ${layout.maxBlades} blades`);
    for (let k = 0; k < 200; k++) {
      const walker = randomDirection(random);
      const point = offsetBy(walker, layer.growsFrom + random() * (layout.reachMetres - layer.growsFrom), random() * Math.PI * 2);
      const held = grassPatches(walker, layout).some((patch) => {
        if (!ownsBlade(patch.face, point)) return false;
        const uv = projectOntoFace(patch.face, point)!;
        const x = cellOf(uv.s, layout) - patch.cellX;
        const y = cellOf(uv.t, layout) - patch.cellY;
        return x >= 0 && x < layout.patchSide && y >= 0 && y < layout.patchSide;
      });
      assert.ok(held, `${layer.name}: point ${arcMetres(walker, point).toFixed(1)} m away not covered`);
    }
  }
});

test('there is room for every blade even at a corner of the cube, where the cells crowd closest', () => {
  const corner = normalise([1, 1, 1]);
  for (const layout of [layoutOf(BLADES, PLANET.radius), layoutOf(CLUMPS, PLANET.radius)]) {
    const patches = grassPatches(corner, layout);
    const { patchSide, reachMetres, innerMetres, maxBlades, layer } = layout;
    let grown = 0;
    for (const { face, cellX, cellY } of patches) {
      for (let cell = 0; cell < patchSide * patchSide; cell++) {
        const root = bladeDirection(face, cellX + (cell % patchSide), cellY + Math.floor(cell / patchSide), 0.5, 0.5, layout);
        const away = arcMetres(corner, root);
        if (away < reachMetres && away > innerMetres && ownsBlade(face, root)) grown += scatteredShare(layout, away);
      }
    }
    assert.ok(grown <= maxBlades, `${layer.name}: ${Math.round(grown)} blades can grow, room for ${maxBlades}`);
    assert.ok(grown > maxBlades * 0.8, `${layer.name}: room for ${maxBlades} is far more than the ${Math.round(grown)} that can grow`);
  }
});

test('far blades stand fewer and wider, and cover as much ground as the near ones', () => {
  const { thinning, width } = BLADES;
  assert.ok(thinning);
  const covered = (away: number): number => thickness(BLADES, away) * width * (away >= thinning.to ? thinning.widens : 1);
  assert.equal(thickness(BLADES, 0), 1);
  assert.ok(thickness(BLADES, thinning.to) < 0.5);
  assert.ok(covered(thinning.to) > covered(0) * 0.85, 'the meadow turns bald where the blades thin out');
});

test('a blade is scattered before the walker is near enough to see it stand, so none pops up', () => {
  for (const layer of ALL_GRASS) {
    const layout = layoutOf(layer, PLANET.radius);
    for (let away = 0; away < layout.reachMetres; away += 0.25) {
      const nearestBeforeNextScatter = Math.max(0, away - layout.snapMetres * Math.SQRT2);
      assert.ok(scatteredShare(layout, away) >= Math.min(1, thickness(layer, nearestBeforeNextScatter)), `${layer.name} at ${away} m`);
    }
  }
});

test('the fine strands are drawn with fewer points than a blade, and thin out where the crowns of a wood shut the sky', () => {
  assert.ok(bladeVertices(STRANDS) < bladeVertices(BLADES));
  const called = VOLUNA_OF_THE_WORLD.clearings!.called;
  const scatterOf = (layer: GrassLayer): string => grassScatterWgsl({ recipe: VOLUNA_OF_THE_WORLD, seed: WORLD_SEED }, layoutOf(layer, VOLUNA_OF_THE_WORLD.shape.radius));
  const thinsOut = new RegExp(`> mix\\([\\d.]+, 1\\.0, ${called}\\(direction\\)\\)\\) \\{\\s+return;`);
  assert.match(scatterOf(STRANDS), thinsOut);
  assert.doesNotMatch(scatterOf(BLADES), thinsOut);
});
