import { readFileSync } from 'node:fs';
import type { Side } from '../../src/engine/body/anatomy.ts';
import { BODIES, type BodyName } from '../../src/engine/body/bodies.ts';
import { createFitting, createHandsFitting } from '../../src/engine/body/fitted-body.ts';
import { FIGURE_VERTEX_BYTES, parseFigureMesh } from '../../src/engine/body/figure-mesh.ts';
import { DRAWN_BONES } from '../../src/engine/body/hand-rig.ts';
import { createSkinning, skinVertex } from '../../src/engine/body/skinning.ts';
import { foundIn } from '../../src/engine/math/pose.ts';
import type { Vec3 } from '../../src/engine/math/vec3.ts';
import type { Simulation } from '../../src/engine/physics/index.ts';

const SKIN = { female: 'assets/figure-female.bin', male: 'assets/figure.bin' } as const;
const ARM_BONES = /^(elbow|wrist)[LR]$/;

export type DrawnEdge = readonly [Vec3, Vec3];

export function armEdgesInBook(name: BodyName, side: Side): (simulation: Simulation) => readonly DrawnEdge[] {
  const mesh = parseFigureMesh(new Uint8Array(readFileSync(SKIN[name])));
  const [fit, fitHands, { boneDualQuaternions }] = [createFitting(BODIES[name]), createHandsFitting(BODIES[name]), createSkinning(BODIES[name])];
  const attribute = (vertex: number, at: number): number => mesh.attributes[vertex * FIGURE_VERTEX_BYTES + at]!;
  const isOnArm = (vertex: number): boolean => {
    const heaviest = [0, 1, 2, 3].reduce((most, each) => (attribute(vertex, 8 + each) > attribute(vertex, 8 + most) ? each : most));
    const bone = DRAWN_BONES[attribute(vertex, 4 + heaviest)]!;
    return ARM_BONES.test(bone) && bone.endsWith(side);
  };
  const edges = new Map<string, readonly [number, number]>();
  for (let at = 0; at < mesh.indexCount; at += 3) for (const [from, to] of [[0, 1], [1, 2], [2, 0]] as const) {
    const pair = [mesh.indices[at + from]!, mesh.indices[at + to]!].sort((a, b) => a - b) as [number, number];
    if (pair.every(isOnArm)) edges.set(pair.join(), pair);
  }
  const vertices = [...new Set([...edges.values()].flat())];
  return (simulation) => {
    const hands = simulation.hands();
    const pose = fit(simulation.body(), { hands: { L: hands.L.held, R: hands.R.held }, feet: 1, pinching: hands });
    const bones = boneDualQuaternions(pose, simulation.headTurn(), simulation.chestSwell(), fitHands(hands));
    const book = simulation.book.placed();
    const placed = new Map(vertices.map((vertex) => {
      const [k, v] = [vertex * FIGURE_VERTEX_BYTES, vertex * 3];
      const hung = { bones: mesh.attributes.subarray(k + 4, k + 8), weights: Array.from(mesh.attributes.subarray(k + 8, k + 12), (weight) => weight / 255) };
      return [vertex, foundIn(book, skinVertex(bones, hung, [mesh.positions[v]!, mesh.positions[v + 1]!, mesh.positions[v + 2]!]))] as const;
    }));
    return [...edges.values()].map(([from, to]) => [placed.get(from)!, placed.get(to)!] as const);
  };
}
