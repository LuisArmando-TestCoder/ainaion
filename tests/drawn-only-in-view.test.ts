/** @central Space rocks and giant footprints are left out of a picture only when they could not have shown in it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { familyPlaces, meteoritesSeen, rockFamilies } from '../src/engine/gpu/meteorite-lists.ts';
import { HIDDEN, runsWhere } from '../src/engine/gpu/runs.ts';
import { sidePlanes, sphereTouches } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { distanceBetween, length, type Vec3 } from '../src/engine/math/vec3.ts';
import { farRockAt, farRocks } from '../src/engine/world/far-rocks.ts';
import { METEORITE_COUNT, METEORITES } from '../src/engine/world/meteorites.ts';
import { isOverHorizon } from '../src/engine/world/over-horizon.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const MOMENTS = [0, 130, 900, 4000, 20000];
const ROCKS = farRocks();
const FAMILIES = rockFamilies();
const eyes: readonly { readonly camera: Vec3; readonly towards: Vec3 }[] = [
  { camera: [0, 424, 0], towards: [300, 600, 0] },
  { camera: [0, 424, 0], towards: [0, 500, 400] },
  { camera: [300, 300, 60], towards: [0, 0, 0] },
  { camera: [900, 700, 200], towards: [-400, 900, -300] },
];
const lookFrom = (camera: Vec3, towards: Vec3): ReturnType<typeof multiply> => multiply(perspectiveReversedInfinite(1, 1.7, 0.1), lookAt(camera, towards, [0.1, 1, 0.2]));

test('neighbours of one level become one draw, and a short gap is drawn over', () => {
  const levels = [0, 0, HIDDEN, 0, 1, HIDDEN, HIDDEN, HIDDEN, 1];
  assert.deepEqual(runsWhere(levels.length, (index) => levels[index]!, 1), [{ first: 0, count: 4, level: 0 }, { first: 4, count: 1, level: 1 }, { first: 8, count: 1, level: 1 }]);
});

test('every rock stays inside the ball its family is judged by', () => {
  for (const seconds of MOMENTS) {
    ROCKS.forEach((rock, index) => {
      const family = FAMILIES[Math.floor(index / METEORITES.familyOf)]!;
      const at = farRockAt(rock, seconds);
      const away = Math.min(...familyPlaces(family, seconds).map((middle) => distanceBetween(at, middle))) + rock.radius;
      assert.ok(away <= family.reach, `rock ${index} at ${seconds}s is ${away.toFixed(0)} m out of ${family.reach.toFixed(0)}`);
    });
  }
});

test('no rock that could show is left out, none is drawn twice, and from the ground a picture needs few of them', () => {
  for (const { camera, towards } of eyes) {
    for (const seconds of MOMENTS) {
      const viewProjection = lookFrom(camera, towards);
      const runs = meteoritesSeen(FAMILIES, { camera, viewProjection, seconds });
      const drawn = new Set(runs.flatMap(({ first, count }) => Array.from({ length: count }, (_, index) => first + index)));
      assert.equal(drawn.size, runs.reduce((sum, { count }) => sum + count, 0));
      const planes = sidePlanes(viewProjection);
      ROCKS.forEach((rock, index) => {
        const at = farRockAt(rock, seconds);
        const shows = sphereTouches(planes, at, rock.radius) && isOverHorizon(camera, at, rock.radius);
        assert.ok(!shows || drawn.has(index), `rock ${index}`);
      });
      assert.ok(length(camera) > PLANET.radius + 10 || drawn.size < METEORITE_COUNT * 0.35, `${drawn.size} rocks in ${runs.length} draws`);
    }
  }
});
