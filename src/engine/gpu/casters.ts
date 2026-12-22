/** @central Packs everything that casts a sun shadow into one uniform, in the order the WGSL struct in shaders/casters.wgsl.ts declares it. */
import { add, distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { fromRuinFrame, type Block, type Ruin } from '../world/ruins.ts';
import { CASTERS } from './shaders/casters.wgsl.ts';

export interface CastingCapsule {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly fromRadius: number;
  readonly toRadius: number;
}

export type CastingBody = readonly CastingCapsule[];

const VEC4 = 4;
const PAIR = 2 * VEC4;
const HEADER = 6 * VEC4;
const BLOCKS_AT = HEADER;
const GROUPS_AT = BLOCKS_AT + CASTERS.mostBlocks * PAIR;
const CAPSULES_AT = GROUPS_AT + CASTERS.mostGroups * PAIR;
export const CASTER_FLOATS = CAPSULES_AT + CASTERS.mostCapsules * PAIR;

export interface Bounds {
  readonly centre: Vec3;
  readonly radius: number;
}

export function boundsOfBody(body: CastingBody): Bounds {
  const ends = body.flatMap(({ from, to, fromRadius, toRadius }) => [{ at: from, radius: fromRadius }, { at: to, radius: toRadius }]);
  const centre = scale(ends.reduce<Vec3>((sum, { at }) => add(sum, at), [0, 0, 0]), 1 / Math.max(1, ends.length));
  return { centre, radius: ends.reduce((reach, { at, radius }) => Math.max(reach, distanceBetween(at, centre) + radius), 0) };
}

const middleOf = ({ min, max }: Block): Vec3 => scale(add(min, max), 0.5);
const halfOf = ({ min, max }: Block): Vec3 => [(max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2];

export function boundsOfRuin(ruin: Ruin): Bounds {
  const corners = ruin.blocks.flatMap((block) => [block.min, block.max]);
  const local = middleOf({
    min: [0, 1, 2].map((axis) => Math.min(...corners.map((corner) => corner[axis]!))) as unknown as Vec3,
    max: [0, 1, 2].map((axis) => Math.max(...corners.map((corner) => corner[axis]!))) as unknown as Vec3,
  });
  const radius = Math.max(...ruin.blocks.map((block) => distanceBetween(middleOf(block), local) + Math.hypot(...halfOf(block))));
  return { centre: fromRuinFrame(ruin, local), radius };
}

export function packRuinCaster(ruin: Ruin, out: Float32Array): void {
  const blocks = ruin.blocks.slice(0, CASTERS.mostBlocks);
  const bounds = boundsOfRuin(ruin);
  out[1] = blocks.length;
  out.set([...bounds.centre, bounds.radius, ...ruin.origin, 0, ...ruin.right, 0, ...ruin.up, 0, ...ruin.forward, 0], VEC4);
  blocks.forEach((block, index) => out.set([...middleOf(block), 0, ...halfOf(block), 0], BLOCKS_AT + index * PAIR));
}

export function packBodyCasters(bodies: readonly CastingBody[], out: Float32Array): void {
  let packed = 0;
  let groups = 0;
  for (const body of bodies) {
    if (groups === CASTERS.mostGroups || packed + body.length > CASTERS.mostCapsules) break;
    const bounds = boundsOfBody(body);
    out.set([...bounds.centre, bounds.radius, packed, body.length, 0, 0], GROUPS_AT + groups * PAIR);
    body.forEach((capsule, index) => out.set([...capsule.from, capsule.fromRadius, ...capsule.to, capsule.toRadius], CAPSULES_AT + (packed + index) * PAIR));
    packed += body.length;
    groups += 1;
  }
  out[0] = groups;
}
