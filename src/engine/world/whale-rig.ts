/** @central Reads assets/whale.bin, the modelled space whale: its bones, its mesh and its picture. Space is one whale long, nose towards +z, back towards +y. Every bone stands unturned at rest, so a bone's rest is only its place. The first SPINE_BONES bones run evenly from the snout to the tail. */
import type { Vec3 } from '../math/vec3.ts';

export const WHALE_LIMBS = ['body', 'fin', 'fluke', 'ridge'] as const;
export type WhaleLimb = (typeof WHALE_LIMBS)[number];
export const WHALE_THREADS = { threaded: ['fin', 'fluke', 'ridge'], carries: {}, tip: '', runsOn: { fluke: 'body' } } as const;
export const SPINE_BONES = 18;
export const WHALE_BONES = 46;
export const WHALE_VERTEX_BYTES = 24;
export const WHALE_RIM_REACH = 0.08;

export interface WhaleBone {
  readonly name: string;
  readonly limb: WhaleLimb;
  readonly parent: number;
  readonly at: Vec3;
  readonly middle: Vec3;
  readonly girth: number;
}

export interface WhaleAsset {
  readonly bones: readonly WhaleBone[];
  readonly vertices: Uint8Array;
  readonly indices: Uint16Array;
  readonly colour: Uint8Array;
}

interface Header {
  readonly bones: readonly WhaleBone[];
  readonly blocks: Readonly<Record<'vertices' | 'indices' | 'colour', readonly [start: number, length: number]>>;
}

export function parseWhale(bytes: Uint8Array): WhaleAsset {
  const { buffer } = bytes.slice();
  const headerLength = new Uint32Array(buffer, 0, 1)[0]!;
  const { bones, blocks } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength))) as Header;
  if (bones.length !== WHALE_BONES) throw new Error(`the whale has ${bones.length} bones, not ${WHALE_BONES}`);
  const placed = ([start, length]: readonly [number, number]): Uint8Array => new Uint8Array(buffer, 4 + headerLength + start, length);
  const indices = placed(blocks.indices);
  return { bones, vertices: placed(blocks.vertices), indices: new Uint16Array(buffer, indices.byteOffset, indices.byteLength / 2), colour: placed(blocks.colour) };
}
