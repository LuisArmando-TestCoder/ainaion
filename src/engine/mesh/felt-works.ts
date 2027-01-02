/** @central Small works of sticks, blocks and turned things (work-shapes.ts) for hands and feet: the very triangles that are drawn, felt through the near mesh in the frame they are drawn in. They are made when somebody first comes near, never before. */
import { once } from '../math/made-once.ts';
import { cross, distanceBetween, dot, sub, type Vec3 } from '../math/vec3.ts';
import { ballOf, type BoxTree, createNearMesh, type LayeredBody, type StandingMesh, type Tally, treeOver } from '../mappings/collision/index.ts';
import { matterOf, WORK_VERTEX_FLOATS, type WorkMatter } from './work-shapes.ts';

const NORMAL = 3;
const TRIANGLE = 3;
const same = (at: Vec3): Vec3 => at;

const threeAt = (mesh: Float32Array, corner: number, offset = 0): Vec3 => [mesh[corner * WORK_VERTEX_FLOATS + offset]!, mesh[corner * WORK_VERTEX_FLOATS + offset + 1]!, mesh[corner * WORK_VERTEX_FLOATS + offset + 2]!];

function woundOutward(mesh: Float32Array, first: number): readonly number[] {
  const [one, other, third] = [threeAt(mesh, first), threeAt(mesh, first + 1), threeAt(mesh, first + 2)];
  return dot(cross(sub(other, one), sub(third, one)), threeAt(mesh, first, NORMAL)) < 0 ? [first, first + 2, first + 1] : [first, first + 1, first + 2];
}

export function treeOfWorks(meshes: readonly Float32Array[], isFelt: (matter: WorkMatter) => boolean = () => true): BoxTree {
  const places: number[] = [];
  const triangles: number[] = [];
  for (const mesh of meshes) for (let first = 0; first < mesh.length / WORK_VERTEX_FLOATS; first += TRIANGLE) {
    const matter = matterOf(mesh[(first + 1) * WORK_VERTEX_FLOATS - 1]!);
    if (matter && !isFelt(matter)) continue;
    woundOutward(mesh, first).forEach((corner) => {
      triangles.push(places.length / TRIANGLE);
      places.push(...threeAt(mesh, corner));
    });
  }
  return treeOver(Float32Array.from(places), Uint32Array.from(triangles));
}

export const standingStill = (felt: BoxTree): StandingMesh => ({ felt, reaches: ballOf(felt), shrinks: 1, back: same, forth: same });

export function feltWorks(draw: () => Float32Array, tally?: Tally): Pick<LayeredBody, 'outside'> {
  const drawn = once(() => standingStill(treeOfWorks([draw()])));
  return createNearMesh((middle, within) => {
    const { middle: heart, reach } = drawn().reaches;
    return distanceBetween(middle, heart) - reach < within ? [drawn()] : [];
  }, tally);
}
