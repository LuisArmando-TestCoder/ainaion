/** @central Holds the place where limbs grow out of each other: every root of every tree of the meadow wears one skin with its trunk, that skin is closed but for a rim that lies under plain bark, its light never jumps from one knot to the next, a hand meets it where the eye does, and the roots of a sanctuary tree end out of sight. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { besideLimb, type JointPatch, pixelFrom } from '../src/engine/mappings/geometry/index.ts';
import { add, cross, distanceBetween, dot, length, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { woodBody } from '../src/engine/mesh/forest/tree-flesh.ts';
import { closestAsked, growWood, type GrownWood } from '../src/engine/mesh/forest/tree-model.ts';
import { rootsFrom } from '../src/engine/mesh/sanctuary/growth-rules.ts';
import { SANCTUARY_ROOTS } from '../src/engine/mesh/sanctuary/tree.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { TREE_KINDS } from '../src/engine/world/forest.ts';

const SEED = 7;
const JOINED = { mostTurn: 75, rarely: 0.002, thin: 0.2, thinRarely: 0.06, rimOver: 0.02, overlaps: 0.03, felt: 0.03 } as const;
const MOST = { around: 32, along: 48 } as const;
const CLOSE = { first: pixelFrom(2.5), last: pixelFrom(2.5) };

interface Joined {
  readonly wood: GrownWood;
  readonly patches: readonly JointPatch[];
}

const joined = TREE_KINDS.map((kind): readonly [string, Joined] => {
  const wood = growWood(kind, 0, SEED);
  return [kind, { wood, patches: hurried(wood.family.joints(() => CLOSE, MOST)) }];
});

const placeOf = (at: Vec3): string => at.map((metres) => metres.toFixed(5)).join(' ');

interface Edge {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly normals: readonly [Vec3, Vec3];
  faces: number;
}

function edgesOf(patches: readonly JointPatch[]): readonly Edge[] {
  const edges = new Map<string, Edge>();
  patches.forEach(({ corners, triangles }) => {
    for (let face = 0; face < triangles.length; face += 3) for (let side = 0; side < 3; side++) {
      const [one, other] = [corners[triangles[face + side]!]!, corners[triangles[face + ((side + 1) % 3)]!]!];
      const name = [placeOf(one.at), placeOf(other.at)].sort().join('/');
      const known = edges.get(name) ?? { from: one.at, to: other.at, normals: [one.normal, other.normal], faces: 0 };
      known.faces++;
      edges.set(name, known);
    }
  });
  return [...edges.values()];
}

const rarelyIn = ({ trunks }: GrownWood): number => (trunks.every(({ line }) => line.stout < JOINED.thin) ? JOINED.thinRarely : JOINED.rarely);

const facesOf = (patches: readonly JointPatch[]): readonly (readonly Vec3[])[] => patches.flatMap(({ corners, triangles }) => Array.from({ length: triangles.length / 3 }, (_, face) => [0, 1, 2].map((side) => corners[triangles[face * 3 + side]!]!.at)));

function metresTo([a, b, c]: readonly Vec3[], at: Vec3): number {
  const reach = Math.max(distanceBetween(a!, b!), distanceBetween(a!, c!));
  if (distanceBetween(a!, at) > reach + JOINED.overlaps) return Infinity;
  const upright = cross(sub(b!, a!), sub(c!, a!));
  return Math.abs(dot(upright, sub(at, a!))) / Math.max(1e-12, length(upright));
}

test('every root wears one skin with its trunk', () => {
  for (const [kind, { wood: { roots }, patches }] of joined) for (const root of roots) assert.ok(patches.some(({ line }) => line === root.line), `a root of ${kind} stands beside its trunk`);
});

test('the skin of a joint is closed, and its rim lies under plain bark', () => {
  for (const [kind, { wood, patches }] of joined) {
    const { trunks, boughs, roots } = wood;
    const skins = [...trunks, ...boughs, ...roots].map(({ line, form }) => besideLimb(line, form, () => CLOSE));
    const outsideAll = (at: Vec3): number => Math.min(...skins.map((skin) => skin.exactly(at, skin.nearest(at)).outside));
    const faces = facesOf(patches);
    const isOpen = ({ from, to }: Edge): boolean => [from, to].some((at) => outsideAll(at) > JOINED.rimOver && !faces.some((face) => !face.includes(at) && metresTo(face, at) < JOINED.overlaps));
    const edges = edgesOf(patches);
    const open = edges.filter((edge) => edge.faces === 1 && isOpen(edge)).length;
    assert.ok(open <= edges.length * JOINED.rarely, `${kind}: ${open} of ${edges.length} edges are open`);
    assert.ok(edges.filter(({ faces: count }) => count > 2).length <= edges.length * rarelyIn(wood), `${kind} is torn`);
  }
});

test('the light of a joint never jumps', () => {
  for (const [kind, { wood, patches }] of joined) {
    const turns = edgesOf(patches).map(({ normals: [one, other] }) => (Math.acos(Math.min(1, dot(one, other))) * 180) / Math.PI);
    const hard = turns.filter((turn) => turn > JOINED.mostTurn).length;
    assert.ok(hard <= turns.length * rarelyIn(wood), `${kind}: ${hard} of ${turns.length} edges are hard`);
  }
});

test('a hand meets a joint where the eye does', () => {
  for (const [kind, { wood: { trunks, boughs, roots }, patches }] of joined.slice(0, 2)) {
    const body = woodBody([...trunks, ...roots, ...boughs].map((tube) => ({ line: tube.line, asked: closestAsked(tube), gives: tube.gives })));
    const gaps = patches.flatMap(({ corners }) => corners.filter((_, index) => index % 9 === 0).map(({ at }) => body.outside(at, Infinity)));
    assert.ok(gaps.every((metres) => Math.abs(metres) < JOINED.felt), `${kind}: ${Math.min(...gaps)} to ${Math.max(...gaps)}`);
  }
});

test('the roots of a sanctuary tree fork inside each other and are under the floor before they end', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const roots = rootsFrom(SANCTUARY_ROOTS, 1, SANCTUARY_ROOTS.rises, diceOf(seed, 101));
    const forks = roots.filter((root) => root[0]!.born > 0);
    assert.ok(forks.length >= SANCTUARY_ROOTS.count[0], `${forks.length} forks`);
    assert.ok(forks.every(([first]) => roots.some((root) => root.some(({ at, wide }) => wide > first!.wide && distanceBetween(at, first!.at) < 1e-6))), 'a fork starts beside its root');
    const tips = roots.map((root) => root.at(-1)!).map(({ at, wide }) => at[1] + wide);
    assert.ok(Math.max(...tips) < 0, `a tip stands ${Math.max(...tips)} over the floor`);
  }
});

test('whoever asks no farther than some metres hears the joined skin itself within them, and past them never more than the truth', () => {
  const steps = [0.02, 0.1, 0.3, 0.6];
  joined.forEach(([kind, { wood, patches }]) => {
    const outside = wood.family.outside(() => CLOSE, MOST);
    let spared = 0;
    patches.flatMap(({ corners }) => corners.filter((_, index) => index % 23 === 0)).forEach(({ at, normal }) => steps.forEach((out) => {
      const from = add(at, scale(normal, out));
      const truth = outside(from);
      steps.forEach((enough) => {
        const heard = outside(from, enough);
        spared += Number(heard !== truth);
        assert.ok(heard === truth || (heard > enough && heard <= truth), `${kind}: ${heard} for ${truth}, asked within ${enough}`);
      });
    }));
    assert.ok(spared > 0, `${kind} is never spared the exact skin`);
  });
});
