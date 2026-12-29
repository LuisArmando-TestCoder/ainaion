import assert from 'node:assert/strict';
import { test } from 'node:test';
import { degrees, neededPoints, roundedLine, sharpestTurn } from '../src/engine/mesh/curve.ts';
import { growTree } from '../src/engine/mesh/forest/tree-model.ts';
import { createBody } from '../src/engine/mesh/roots/plant-body.ts';
import { dressTree } from '../src/engine/mesh/roots/tree-dress.ts';
import { coverLimbs, growLimbs } from '../src/engine/mesh/roots/tree-limbs.ts';
import { growFoot, trunkOf } from '../src/engine/mesh/roots/tree-trunk.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { TREE_KINDS } from '../src/engine/world/forest.ts';
import { type GiantKind, JUNGLE_TREES, planTree, type TreePlan } from '../src/engine/world/roots/jungle-trees.ts';
import { lightTreePlan } from '../src/engine/world/roots/light-tree.ts';

const CORNERED: readonly Vec3[] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [2, 1, 0]];
const MOST = {
  whole: { foot: degrees(28), limbs: degrees(36), dress: degrees(28) },
  spare: { foot: degrees(28), limbs: degrees(45), dress: degrees(28) },
} as const;

test('a rounded line passes through its points and turns gently between them', () => {
  const { points } = roundedLine({ points: CORNERED, girths: [1, 1, 1, 1] }, 12);
  CORNERED.forEach((corner, index) => assert.ok(points[index * 12]!.every((value, axis) => Math.abs(value - corner[axis]!) < 1e-9)));
  assert.ok(sharpestTurn(CORNERED) > degrees(89) && sharpestTurn(points) < degrees(25));
});

test('a straight line needs only its ends, and a bend keeps what it needs to stay round', () => {
  const straight = Array.from({ length: 40 }, (_, step): Vec3 => [step, 0, 0]);
  const round = Array.from({ length: 200 }, (_, step): Vec3 => [Math.cos(step / 60), Math.sin(step / 60), 0]);
  const even = (points: readonly Vec3[]): readonly number[] => points.map(() => 1);
  assert.deepEqual(neededPoints({ points: straight, girths: even(straight) }, degrees(8)), [0, 39]);
  const kept = neededPoints({ points: round, girths: even(round) }, degrees(8)).map((index) => round[index]!);
  assert.ok(kept.length < 40 && sharpestTurn(kept) < degrees(12));
});

const GIANTS: readonly (readonly [name: string, plan: TreePlan])[] = [
  ...(Object.keys(JUNGLE_TREES) as readonly GiantKind[]).flatMap((kind) => Array.from({ length: JUNGLE_TREES[kind].forms }, (_, form) => [`${kind} ${form}`, planTree(kind, form)] as const)),
  ['tree of light', lightTreePlan],
];

test('no limb, root, vine or strangler of a giant bends with a hard edge', () => {
  for (const [name, plan] of GIANTS) for (const detail of ['whole', 'spare'] as const) {
    const trunk = trunkOf(plan);
    const limbs = growLimbs(plan, trunk);
    const body = createBody();
    const grow = { foot: () => growFoot(body, plan, detail), limbs: () => coverLimbs(body, limbs, detail, plan.recipe.skin), dress: () => dressTree(body, plan, trunk, limbs, detail) } as const;
    for (const part of ['foot', 'limbs', 'dress'] as const) {
      const before = body.bends.length;
      grow[part]();
      const sharpest = Math.max(...body.bends.slice(before));
      assert.ok(sharpest < MOST[detail][part], `${part} of ${name} ${detail}: ${((sharpest * 180) / Math.PI).toFixed(0)} degrees`);
    }
  }
});

test('the wood of the meadow trees bends round too', () => {
  for (const kind of TREE_KINDS) {
    const sharpest = Math.max(...growTree(kind, 0, 7).tubes.map(({ rings }) => sharpestTurn(rings.map(({ at }) => at))));
    assert.ok(sharpest < degrees(32), `${kind}: ${((sharpest * 180) / Math.PI).toFixed(0)} degrees`);
  }
});
