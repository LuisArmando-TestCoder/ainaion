/** @central The ceiling of the great hall holds still for whoever looks up: seen from the floor and from the galleries, no two faces of different make lie in one place, where they would flicker, and no timber is open from below, where one would look through it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import type { GiantSkin } from '../src/engine/mesh/giant-statue.ts';
import { hallWork } from '../src/engine/mesh/temple-hall.ts';
import { matterOf, WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';

const OVERHEAD = 8.6;
const APART = 0.003;
const LOOKS = 2000;
const EYES: readonly Vec3[] = [[0, 1.6, 0], [-5, 1.6, 3], [7, 1.6, -8], [8, 6.6, 3], [-3, 6.6, 11], [7, 6.6, -11]];
const TIMBER_CHORES = 5;

interface Face {
  readonly corner: Vec3;
  readonly edges: readonly [Vec3, Vec3];
  readonly normal: Vec3;
  readonly isFlat: boolean;
  readonly make: string;
}

interface Hit {
  readonly face: Face;
  readonly metres: number;
}

function facesOverhead(): readonly Face[] {
  const work = hallWork({} as GiantSkin);
  work.chores.slice(0, TIMBER_CHORES).forEach((chore) => chore());
  const data = work.finished();
  const vec = (start: number): Vec3 => [data[start]!, data[start + 1]!, data[start + 2]!];
  return Array.from({ length: data.length / (3 * WORK_VERTEX_FLOATS) }, (_, index): Face => {
    const starts = [0, 1, 2].map((corner) => (index * 3 + corner) * WORK_VERTEX_FLOATS) as [number, number, number];
    const [a, b, c] = starts.map(vec) as [Vec3, Vec3, Vec3];
    const [normal, ...others] = starts.map((start) => vec(start + 3)) as [Vec3, Vec3, Vec3];
    const paint = data.subarray(starts[0] + 6, starts[0] + WORK_VERTEX_FLOATS);
    return { corner: a, edges: [sub(b, a), sub(c, a)], normal, isFlat: others.every((other) => dot(other, normal) > 0.9999), make: `${matterOf(paint[3]!)} ${paint.join(' ')}` };
  }).filter(({ corner, edges }) => corner[1] + Math.max(0, edges[0][1], edges[1][1]) > OVERHEAD);
}

function metresTo({ corner, edges: [first, second] }: Face, eye: Vec3, look: Vec3): number {
  const beside = cross(look, second);
  const size = dot(first, beside);
  if (Math.abs(size) < 1e-12) return Infinity;
  const from = sub(eye, corner);
  const along = dot(from, beside) / size;
  if (along < 0 || along > 1) return Infinity;
  const over = cross(from, first);
  const across = dot(look, over) / size;
  if (across < 0 || along + across > 1) return Infinity;
  const metres = dot(second, over) / size;
  return metres > 0 ? metres : Infinity;
}

const looksUp: readonly Vec3[] = Array.from({ length: LOOKS }, (_, index) => {
  const up = 0.15 + (0.85 * (index + 0.5)) / LOOKS;
  const turn = index * Math.PI * (3 - Math.sqrt(5));
  const flat = Math.sqrt(1 - up * up);
  return normalize([flat * Math.cos(turn), up, flat * Math.sin(turn)]);
});

function hitsAlong(faces: readonly Face[], eye: Vec3, look: Vec3): readonly Hit[] {
  let nearest = Infinity;
  const hits: Hit[] = [];
  for (const face of faces) {
    const metres = metresTo(face, eye, look);
    if (metres === Infinity || metres > nearest + 1) continue;
    nearest = Math.min(nearest, metres);
    hits.push({ face, metres });
  }
  return hits.sort((a, b) => a.metres - b.metres);
}

test('looking up in the great hall, nothing flickers and no timber is hollow', () => {
  const faces = facesOverhead();
  const [fighting, hollow] = [new Set<string>(), new Set<string>()];
  let seen = 0;
  for (const eye of EYES) {
    for (const look of looksUp) {
      const [first, ...behind] = hitsAlong(faces, eye, look);
      if (!first) continue;
      seen += 1;
      const { face: { normal, make, isFlat }, metres } = first;
      const spot = add(eye, scale(look, metres));
      if (spot[1] < OVERHEAD) continue;
      const at = spot.map((value) => value.toFixed(2)).join(', ');
      const fights = behind.find(({ face, metres: further }) => isFlat && face.isFlat && face.make !== make && Math.abs(dot(face.normal, normal)) > 0.999 && (further - metres) * Math.abs(dot(look, normal)) < APART);
      if (fights) fighting.add(`${make} and ${fights.face.make} at ${at}`);
      if (isFlat && dot(normal, look) > 1e-6) hollow.add(`${make} at ${at}`);
    }
  }
  assert.ok(seen > EYES.length * LOOKS * 0.5, `${seen}`);
  assert.deepEqual([...fighting], []);
  assert.deepEqual([...hollow], []);
});
