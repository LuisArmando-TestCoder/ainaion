/** @central Small works of sticks, blocks and turned things (work-shapes.ts) for hands and feet: the very triangles that are drawn, felt through the near mesh in the frame they are drawn in. They are made when somebody first comes near, never before. */
import { once } from '../math/made-once.ts';
import { cross, distanceBetween, dot, sub, type Vec3 } from '../math/vec3.ts';
import { ballOf, createNearMesh, type LayeredBody, type StandingMesh, type Tally, treeOver } from '../mappings/collision/index.ts';
import { WORK_VERTEX_FLOATS } from './work-shapes.ts';

const NORMAL = 3;
const same = (at: Vec3): Vec3 => at;

const threeAt = (mesh: Float32Array, corner: number, offset = 0): Vec3 => [mesh[corner * WORK_VERTEX_FLOATS + offset]!, mesh[corner * WORK_VERTEX_FLOATS + offset + 1]!, mesh[corner * WORK_VERTEX_FLOATS + offset + 2]!];

function woundOutward(mesh: Float32Array, first: number): readonly number[] {
  const [one, other, third] = [threeAt(mesh, first), threeAt(mesh, first + 1), threeAt(mesh, first + 2)];
  return dot(cross(sub(other, one), sub(third, one)), threeAt(mesh, first, NORMAL)) < 0 ? [first, first + 2, first + 1] : [first, first + 1, first + 2];
}

function standing(mesh: Float32Array): StandingMesh {
  const corners = Array.from({ length: mesh.length / WORK_VERTEX_FLOATS }, (_, corner) => corner);
  const places = Float64Array.from(corners.flatMap((corner) => threeAt(mesh, corner)));
  const triangles = Uint32Array.from(corners.filter((corner) => corner % 3 === 0).flatMap((first) => woundOutward(mesh, first)));
  const felt = treeOver(places, triangles);
  return { felt, reaches: ballOf(felt), shrinks: 1, back: same, forth: same };
}

export function feltWorks(draw: () => Float32Array, tally?: Tally): Pick<LayeredBody, 'outside'> {
  const drawn = once(() => standing(draw()));
  return createNearMesh((middle, within) => {
    const { middle: heart, reach } = drawn().reaches;
    return distanceBetween(middle, heart) - reach < within ? [drawn()] : [];
  }, tally);
}
