/** @central Every platform of the temple stands on the ground: no post ends in the air, on any world that has the great mountain. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { courtMasses, type Post, underframeOf } from '../src/engine/mesh/temple-courts.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { buildPlanet, levelsOf, surfaceRadius, type Temple, templeOn, WORLD_SEED } from '../src/engine/world/index.ts';

const SEEDS = [WORLD_SEED, 2, 3];
const inWorld = ({ foot, up, ahead, aside }: Temple, [x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));
const postsOf = (temple: Temple): readonly Post[] => levelsOf(temple).flatMap((level) => {
  const { rim, inner } = underframeOf(level);
  return [...rim.map(([post]) => post), ...inner];
});

test('every post under the temple reaches into the ground', () => {
  for (const seed of SEEDS) {
    const planet = buildPlanet(seed);
    const temple = templeOn(planet)!;
    const posts = postsOf(temple);
    assert.ok(posts.length > 200, `${posts.length} posts`);
    for (const { foot } of posts) {
      const at = inWorld(temple, foot);
      const above = length(at) - surfaceRadius(planet, normalize(at));
      assert.ok(above < 0, `world ${seed}: a post ends ${above.toFixed(2)} m over the ground`);
    }
  }
});

test('the posts are drawn down to where they stand', () => {
  const temple = templeOn(buildPlanet(WORLD_SEED))!;
  const drawn = courtMasses(temple);
  const corners = Array.from({ length: drawn.length / WORK_VERTEX_FLOATS }, (_, index) => drawn.subarray(index * WORK_VERTEX_FLOATS, index * WORK_VERTEX_FLOATS + 3));
  for (const { foot } of postsOf(temple).filter((_, index) => index % 9 === 0)) {
    assert.ok(corners.some(([x, y, z]) => Math.hypot(x! - foot[0], y! - foot[1], z! - foot[2]) < 0.2), `no post drawn at ${foot.map((value) => value.toFixed(1)).join(', ')}`);
  }
});
