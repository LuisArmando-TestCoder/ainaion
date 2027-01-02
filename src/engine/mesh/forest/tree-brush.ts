/** @central The brush that builds a forest tree. A vertex holds the point its piece hangs from and its offset from that point, so a shader can shrink, turn or swing a leaf, a frond or a whole twig about its own root without cutting any pixel away. It also holds its normal, its paint, how freely it swings, how open to the sky it is, how far along its piece it sits and, on a leaf, how far aside from the midrib, and how mossy it is. Wood has no paint of its own, so it holds its place on the bark there instead: the turn around the limb and its width, with the metres along the limb in place of the swing, and in place of the side how far its relief sinks before the next band takes over. Last, every vertex holds how many metres its root `gives` in the wind, which the brush asks of the wood of the tree for whatever does not say it. */
import type { Vec3 } from '../../math/vec3.ts';
import type { Colour } from '../../world/colour.ts';

export const TREE_MATTERS = ['wood', 'leaf', 'moss', 'strand', 'frond', 'bloom'] as const;
export type TreeMatter = (typeof TREE_MATTERS)[number];

export const TREE_VERTEX = { bytes: 36, offset: 12, normal: 20, paint: 24, traits: 28, gives: 32, offsetSpan: 5, barkSpan: 24 } as const;

export interface TreeCoat {
  readonly matter: TreeMatter;
  readonly paint: Vec3;
  readonly own: number;
  readonly open: number;
  readonly mossy?: number;
}

export interface TreePoint {
  readonly root: Vec3;
  readonly offset: Vec3;
  readonly normal: Vec3;
  readonly sinks?: number;
  readonly swing: number;
  readonly along: number;
  readonly aside?: number;
  readonly paint?: Vec3;
  readonly open?: number;
  readonly gives?: number;
}

export interface TreeMesh {
  readonly vertices: ArrayBuffer;
  readonly indices: Uint32Array;
}

export interface TreeBrush {
  readonly piece: (points: readonly TreePoint[], triangles: readonly number[], coat: TreeCoat) => void;
  readonly triangles: () => number;
  readonly finished: () => TreeMesh;
}

const FIRST_VERTICES = 1 << 13;
const SIGNED_BYTE = 127;
const SIGNED_SHORT = 32767;

const within = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const byte = (value: number): number => Math.round(within(value, 0, 1) * 255);
const signed = (value: number, most: number): number => Math.round(within(value, -1, 1) * most);

export const paintOfColour = (colour: Colour): Vec3 => [Math.sqrt(colour[0]), Math.sqrt(colour[1]), Math.sqrt(colour[2])];
export const paintOfBark = (angle: number, wide: number): Vec3 => [Math.cos(angle) * 0.5 + 0.5, Math.sin(angle) * 0.5 + 0.5, wide];

export function createTreeBrush(givesAt: (root: Vec3) => number): TreeBrush {
  let bytes = new ArrayBuffer(FIRST_VERTICES * TREE_VERTEX.bytes);
  let view = new DataView(bytes);
  let count = 0;
  const indices: number[] = [];
  let asked: { readonly root: Vec3; readonly gives: number } | undefined;
  const givesOf = (root: Vec3): number => {
    if (asked?.root !== root) asked = { root, gives: givesAt(root) };
    return asked.gives;
  };
  const makeRoom = (more: number): void => {
    while ((count + more) * TREE_VERTEX.bytes > bytes.byteLength) {
      const larger = new ArrayBuffer(bytes.byteLength * 2);
      new Uint8Array(larger).set(new Uint8Array(bytes));
      bytes = larger;
      view = new DataView(larger);
    }
  };
  const vertex = ({ root, offset, normal, swing, along, aside = 0, sinks = aside, paint: ownPaint, open: ownOpen, gives = givesOf(root) }: TreePoint, { matter, paint: sharedPaint, own, open: sharedOpen, mossy = 0 }: TreeCoat): void => {
    const [paint, open] = [ownPaint ?? sharedPaint, ownOpen ?? sharedOpen];
    const from = count * TREE_VERTEX.bytes;
    for (let axis = 0; axis < 3; axis++) {
      view.setFloat32(from + axis * 4, root[axis]!, true);
      view.setInt16(from + TREE_VERTEX.offset + axis * 2, signed(offset[axis]! / TREE_VERTEX.offsetSpan, SIGNED_SHORT), true);
      view.setInt8(from + TREE_VERTEX.normal + axis, signed(normal[axis]!, SIGNED_BYTE));
      view.setUint8(from + TREE_VERTEX.paint + axis, byte(paint[axis]!));
    }
    view.setInt8(from + TREE_VERTEX.normal + 3, signed(sinks, SIGNED_BYTE));
    view.setInt16(from + TREE_VERTEX.offset + 6, signed(swing, SIGNED_SHORT), true);
    view.setUint8(from + TREE_VERTEX.paint + 3, byte(own));
    view.setUint8(from + TREE_VERTEX.traits, TREE_MATTERS.indexOf(matter));
    view.setUint8(from + TREE_VERTEX.traits + 1, byte(open));
    view.setUint8(from + TREE_VERTEX.traits + 2, byte(along));
    view.setUint8(from + TREE_VERTEX.traits + 3, byte(mossy));
    view.setFloat32(from + TREE_VERTEX.gives, gives, true);
    count += 1;
  };
  return {
    piece: (points, triangles, coat) => {
      makeRoom(points.length);
      const first = count;
      for (const point of points) vertex(point, coat);
      for (const corner of triangles) indices.push(first + corner);
    },
    triangles: () => indices.length / 3,
    finished: () => ({ vertices: bytes.slice(0, count * TREE_VERTEX.bytes), indices: new Uint32Array(indices) }),
  };
}
