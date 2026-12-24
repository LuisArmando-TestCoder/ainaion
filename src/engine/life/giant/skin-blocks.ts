/** @central The space a giant's body really takes up, feather by feather. Every bone gets the smallest box, at the angle that suits it, that holds all the skin hanging mostly on that bone, so wings, ribbons and plumes are as solid as the legs. The boxes are fitted once to the model at rest and then ride on the moving bones. */
import { rotateByQuaternion } from '../../math/dual-quaternion.ts';
import type { Block } from '../../math/blocks.ts';
import { add, anyPerpendicular, cross, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { PlacedGiant } from './body.ts';
import { GIANT } from './plan.ts';
import type { GiantAsset } from './rig.ts';

const VERTEX = { bytes: 24, positionScale: 32767, joints: 16, weights: 20, influences: 4 } as const;
const AXIS_ROUNDS = 40;

interface BoneBlock extends Omit<Block, 'centre'> {
  readonly bone: number;
  readonly fromBone: Vec3;
}

function skinByBone({ bones, vertices }: GiantAsset): readonly (readonly Vec3[])[] {
  const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
  const skin = bones.map((): Vec3[] => []);
  const metres = GIANT.height / VERTEX.positionScale;
  for (let at = 0; at < vertices.length; at += VERTEX.bytes) {
    let heaviest = 0;
    for (let slot = 1; slot < VERTEX.influences; slot++) if (vertices[at + VERTEX.weights + slot]! > vertices[at + VERTEX.weights + heaviest]!) heaviest = slot;
    skin[vertices[at + VERTEX.joints + heaviest]!]!.push([view.getInt16(at, true) * metres, view.getInt16(at + 2, true) * metres, view.getInt16(at + 4, true) * metres]);
  }
  return skin;
}

function longestAxis(offsets: readonly Vec3[]): Vec3 {
  const spread = [0, 1, 2].map((row) => [0, 1, 2].map((column) => offsets.reduce((sum, offset) => sum + offset[row]! * offset[column]!, 0)) as unknown as Vec3);
  let axis = normalize([1, 0.7, 0.4]);
  for (let round = 0; round < AXIS_ROUNDS; round++) axis = normalize([dot(spread[0]!, axis), dot(spread[1]!, axis), dot(spread[2]!, axis)]);
  return axis;
}

function widestAxis(offsets: readonly Vec3[], along: Vec3): Vec3 {
  const across = anyPerpendicular(along);
  const over = cross(along, across);
  let [aa, oo, ao] = [0, 0, 0];
  offsets.forEach((offset) => {
    const [a, o] = [dot(offset, across), dot(offset, over)];
    aa += a * a;
    oo += o * o;
    ao += a * o;
  });
  const turn = Math.atan2(2 * ao, aa - oo) / 2;
  return add(scale(across, Math.cos(turn)), scale(over, Math.sin(turn)));
}

function blockRound(points: readonly Vec3[], bone: number, seat: Vec3): BoneBlock {
  const middle = scale(points.reduce(add), 1 / points.length);
  const offsets = points.map((point) => sub(point, middle));
  const along = longestAxis(offsets);
  const wide = widestAxis(offsets, along);
  const axes = [along, wide, cross(along, wide)] as const;
  const ends = axes.map((axis) => offsets.reduce(([least, most], offset) => [Math.min(least, dot(offset, axis)), Math.max(most, dot(offset, axis))] as const, [Infinity, -Infinity] as const));
  const centre = axes.reduce((sum, axis, index) => add(sum, scale(axis, (ends[index]![0] + ends[index]![1]) / 2)), middle);
  return { bone, fromBone: sub(centre, scale(seat, GIANT.height)), axes, half: ends.map(([least, most]) => (most - least) / 2) as unknown as Vec3, round: 0 };
}

export function createSkinBlocks(asset: GiantAsset): (placed: PlacedGiant) => readonly Block[] {
  const fitted = skinByBone(asset).flatMap((points, bone) => (points.length > 0 ? [blockRound(points, bone, asset.bones[bone]!.at)] : []));
  return ({ places, turns }) => fitted.map(({ bone, fromBone, axes, half, round }) => {
    const turned = (axis: Vec3): Vec3 => rotateByQuaternion(turns[bone]!, axis);
    return { centre: add(places[bone]!, turned(fromBone)), axes: [turned(axes[0]), turned(axes[1]), turned(axes[2])], half, round };
  });
}
