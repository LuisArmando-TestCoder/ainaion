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
import { type GiantKind, JUNGLE_TREES, planTree } from '../src/engine/world/roots/jungle-trees.ts';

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

test('no limb, root, vine or strangler of a giant bends with a hard edge', () => {
  for (const kind of Object.keys(JUNGLE_TREES) as readonly GiantKind[]) for (let form = 0; form < JUNGLE_TREES[kind].forms; form++) for (const detail of ['whole', 'spare'] as const) {
    const plan = planTree(kind, form);
    const trunk = trunkOf(plan);
    const limbs = growLimbs(plan, trunk);
    const grown = { foot: createBody(), limbs: createBody(), dress: createBody() };
    growFoot(grown.foot, plan, detail);
    coverLimbs(grown.limbs, limbs, detail);
    dressTree(grown.dress, plan, trunk, limbs, detail);
    for (const part of ['foot', 'limbs', 'dress'] as const) {
      const sharpest = Math.max(...grown[part].bends);
      assert.ok(sharpest < MOST[detail][part], `${part} of ${kind} ${form} ${detail}: ${((sharpest * 180) / Math.PI).toFixed(0)} degrees`);
    }
  }
});

test('the wood of the meadow trees bends round too', () => {
  for (const kind of TREE_KINDS) {
    const sharpest = Math.max(...growTree(kind, 0, 7).tubes.map(({ rings }) => sharpestTurn(rings.map(({ at }) => at))));
    assert.ok(sharpest < degrees(32), `${kind}: ${((sharpest * 180) / Math.PI).toFixed(0)} degrees`);
  }
});
