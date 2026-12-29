/** @central How the skin of each body is shared among the bones. Two neighbouring points of skin follow nearly the same bones, so no limb can tear its skin away from the trunk however far it is raised, and past the elbow the skin follows the forearm alone, so a bent arm has a corner and a straight forearm. A new body is tested here by its name in BODY_NAMES. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SIDES } from '../src/engine/body/anatomy.ts';
import { BODIES, BODY_NAMES } from '../src/engine/body/bodies.ts';
import { FIGURE_VERTEX_BYTES, parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { FIGURE_BONES } from '../src/engine/body/figure-rig.ts';
import { distanceBetween, dot, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';

const MESH_OF = { female: 'figure-female.bin', male: 'figure.bin' } as const;
const [BONES_AT, WEIGHTS_AT, INFLUENCES] = [4, 8, 4];
const MOST_UNLIKE = 0.75;
const HINGE = { over: 0.06, mostLeft: 0.05, armWithin: 0.08 } as const;

for (const name of BODY_NAMES) {
  const { indices, attributes, positions, indexCount, vertexCount } = parseFigureMesh(readFileSync(new URL(`../assets/${MESH_OF[name]}`, import.meta.url)));
  const sharesOf = (vertex: number): ReadonlyMap<number, number> => {
    const at = vertex * FIGURE_VERTEX_BYTES;
    const shares = new Map<number, number>();
    for (let k = 0; k < INFLUENCES; k++) shares.set(attributes[at + BONES_AT + k]!, (shares.get(attributes[at + BONES_AT + k]!) ?? 0) + attributes[at + WEIGHTS_AT + k]! / 255);
    return shares;
  };

  test(`${name}: neighbouring points of skin follow nearly the same bones`, () => {
    const unlike = (a: number, b: number): number => {
      const [one, other] = [sharesOf(a), sharesOf(b)];
      return [...new Set([...one.keys(), ...other.keys()])].reduce((sum, bone) => sum + Math.abs((one.get(bone) ?? 0) - (other.get(bone) ?? 0)), 0) / 2;
    };
    const torn = Array.from({ length: indexCount }, (_, k) => [indices[k]!, indices[k % 3 === 2 ? k - 2 : k + 1]!] as const)
      .filter(([a, b]) => unlike(a, b) > MOST_UNLIKE)
      .map(([a]) => Array.from(positions.subarray(a * 3, a * 3 + 3), (metres) => metres.toFixed(2)).join(' '));
    assert.deepEqual([...new Set(torn)], []);
  });

  for (const side of SIDES) {
    test(`${name}: past the ${side} elbow the skin follows the forearm alone`, () => {
      const { [`elbow${side}` as const]: elbow, [`wrist${side}` as const]: wrist } = BODIES[name].rest;
      const along = normalize(sub(wrist, elbow));
      const upperArm = FIGURE_BONES.indexOf(`elbow${side}`);
      const left = Array.from({ length: vertexCount }, (_, vertex) => vertex).filter((vertex) => {
        const point = Array.from(positions.subarray(vertex * 3, vertex * 3 + 3)) as unknown as Vec3;
        const past = dot(sub(point, elbow), along);
        const isOnForearm = past > HINGE.over && past < distanceBetween(elbow, wrist) && Math.sqrt(distanceBetween(point, elbow) ** 2 - past ** 2) < HINGE.armWithin;
        return isOnForearm && (sharesOf(vertex).get(upperArm) ?? 0) > HINGE.mostLeft;
      });
      assert.equal(left.length, 0);
    });
  }
}
