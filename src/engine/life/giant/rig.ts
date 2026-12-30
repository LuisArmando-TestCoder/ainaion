/** @central Reads assets/giant.bin: the mesh in its levels of detail, the pictures, and the bones. In the rig one unit is the giant's height, +x is ahead, +y is up and +z is its right. At rest no bone is turned, so a bone's turn in the world is also how far the skin on it has turned. */
import { sub, type Vec3 } from '../../math/vec3.ts';

export const GIANT_LIMBS = ['body', 'leg', 'tail', 'wing', 'feather', 'plume', 'ribbon', 'end'] as const;
export type GiantLimb = (typeof GIANT_LIMBS)[number];

export const GIANT_THREADS = { threaded: ['wing', 'feather', 'plume', 'ribbon'], carries: { wing: 'feather' }, tip: 'end' } as const;

export interface GiantBone {
  readonly name: string;
  readonly parent: number;
  readonly limb: GiantLimb;
  readonly at: Vec3;
}

export interface GiantLevel {
  readonly first: number;
  readonly count: number;
  readonly error: number;
  readonly plain: boolean;
}

export interface GiantAsset {
  readonly bones: readonly GiantBone[];
  readonly offsets: readonly Vec3[];
  readonly levels: readonly GiantLevel[];
  readonly vertices: Uint8Array;
  readonly indices: Uint32Array;
  readonly colour: Uint8Array;
  readonly relief: Uint8Array;
}

interface Header {
  readonly bones: readonly GiantBone[];
  readonly levels: readonly GiantLevel[];
  readonly blocks: Readonly<Record<string, readonly [start: number, length: number]>>;
}

export function parseGiant(bytes: Uint8Array): GiantAsset {
  const buffer = bytes.slice().buffer;
  const headerLength = new Uint32Array(buffer, 0, 1)[0]!;
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength))) as Header;
  const raw = (name: string): Uint8Array => {
    const [start, length] = header.blocks[name]!;
    return new Uint8Array(buffer, 4 + headerLength + start, length);
  };
  const indices = raw('indices');
  return {
    bones: header.bones,
    offsets: header.bones.map(({ at, parent }) => (parent < 0 ? at : sub(at, header.bones[parent]!.at))),
    levels: header.levels,
    vertices: raw('vertices'),
    indices: new Uint32Array(buffer, indices.byteOffset, indices.length / 4),
    colour: raw('colour'),
    relief: raw('relief'),
  };
}

export function giantBone(asset: Pick<GiantAsset, 'bones'>, name: string): number {
  const bone = asset.bones.findIndex((each) => each.name === name);
  if (bone < 0) throw new Error(`the giant has no bone called ${name}`);
  return bone;
}
