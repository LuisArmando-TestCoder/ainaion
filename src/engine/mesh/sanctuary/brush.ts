/** @central The brush that builds a sanctuary's triangles. Everything is either a solid face or a dab, a small flat stroke of paint that the shader gives bristles and lets move. A vertex holds its place, the middle of the stroke it belongs to, its normal, how far it sways, its paint, a number of its own, where it sits on its stroke, its matter, and the moment of growth it is born. A corner of a limb has no stroke and never sways, so it keeps its place in the frame of the limb there instead: the turn round its heart, and the metres along. Those metres are held in two parts, coarse where a stroke keeps its sway and fine where it keeps its mark, because one byte of them is as long as a hand and would tear the bark into blocks. What of a limb lies wholly under its `floor` is not sewn, because nobody can see it. */
import type { Vec3 } from '../../math/vec3.ts';
import type { Colour } from '../../world/colour.ts';
import { type JointPatch, layLimb, pixelFrom, type RingedLine, trianglesOfLimb, WOOD_FORMS, type WoodForm } from '../../mappings/geometry/index.ts';
import type { Loft } from '../../world/loft.ts';
import { degrees, neededPoints } from '../curve.ts';
import { loftSurface, stitchedRings } from '../solid-mesh.ts';

export const STUFFS = ['stone', 'inlay', 'plant', 'bark', 'canopy', 'fall', 'spray', 'shoot', 'sprout', 'ember', 'petal', 'turf'] as const;
export type Stuff = (typeof STUFFS)[number];

export const SANCTUARY_VERTEX = { bytes: 36, middle: 12, normal: 24, paint: 28, stroke: 32 } as const;

export const LIMB_SPAN = 24;

export const PETAL_MARK = 16;

const COARSE_STEPS = 254;
const STEPS_ALONG = COARSE_STEPS * PETAL_MARK - 1;

export interface AlongLimb {
  readonly coarse: number;
  readonly fine: number;
}

export function alongLimb(metres: number): AlongLimb {
  const steps = Math.round(Math.min(1, Math.max(0, metres / LIMB_SPAN)) * STEPS_ALONG);
  return { coarse: Math.floor(steps / PETAL_MARK) - COARSE_STEPS / 2, fine: steps % PETAL_MARK };
}

export const ALONG_LIMB_WGSL = `
fn alongLimb(coarse: f32, fine: u32) -> f32 {
  return (round(coarse * 127.0) * ${PETAL_MARK}.0 + ${(COARSE_STEPS / 2) * PETAL_MARK}.0 + f32(fine)) * ${(LIMB_SPAN / STEPS_ALONG).toFixed(8)};
}
`;

export const stuffIn = (marked: number): Stuff => STUFFS[marked % PETAL_MARK]!;

export interface Coat {
  readonly colour: Colour;
  readonly stuff: Stuff;
  readonly own?: number;
  readonly born?: number;
  readonly isPetal?: boolean;
}

interface Marked extends Coat {
  readonly mark?: number;
}

export interface Limb {
  readonly line: RingedLine;
  readonly form: WoodForm;
  readonly bornAt: (share: number) => number;
  readonly closest: number;
  readonly floor?: number;
  readonly most?: { readonly around: number; readonly along: number };
}

export const LIMB_LAID = { most: { around: 16, along: 20 }, turn: degrees(14), until: 60, tipLong: 1.2 } as const;

export interface Dab {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly along: Vec3;
  readonly wide: number;
  readonly tall: number;
  readonly sway?: number;
}

export interface SanctuaryMesh {
  readonly vertices: ArrayBuffer;
  readonly indices: Uint32Array;
  readonly dabs: number;
}

export interface Brush {
  readonly face: (corners: readonly Vec3[], normal: Vec3, coat: Coat) => void;
  readonly solid: (loft: Loft, coat: Coat) => void;
  readonly limb: (limb: Limb, coat: Coat) => void;
  readonly joints: (patches: readonly JointPatch[], floor?: number) => void;
  readonly dab: (dab: Dab, coat: Coat) => void;
  readonly curtain: (top: readonly [Vec3, Vec3], bottom: readonly [Vec3, Vec3], normal: Vec3, coat: Coat) => void;
  readonly finished: () => SanctuaryMesh;
}

export type Strokes = Pick<Brush, 'dab'>;

const FIRST_VERTICES = 1 << 15;
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
const byte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);
const signed = (value: number): number => Math.round(Math.min(1, Math.max(-1, value)) * 127);

export const crossOf = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function unitOf(v: Vec3): Vec3 {
  const size = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  return size < 1e-9 ? [0, 1, 0] : [v[0] / size, v[1] / size, v[2] / size];
}

export function createBrush(): Brush {
  let bytes = new ArrayBuffer(FIRST_VERTICES * SANCTUARY_VERTEX.bytes);
  let view = new DataView(bytes);
  let count = 0;
  let dabs = 0;
  const indices: number[] = [];
  const worn = new Map<RingedLine, { readonly coat: Coat; readonly bornAt: Limb['bornAt'] }>();
  const makeRoom = (): void => {
    if ((count + 1) * SANCTUARY_VERTEX.bytes <= bytes.byteLength) return;
    const larger = new ArrayBuffer(bytes.byteLength * 2);
    new Uint8Array(larger).set(new Uint8Array(bytes));
    bytes = larger;
    view = new DataView(larger);
  };
  const vertex = (at: Vec3, middle: Vec3, normal: Vec3, sway: number, { colour, stuff, own = 0, born = 0, isPetal = false, mark = Number(isPetal) }: Marked, u: number, v: number): void => {
    makeRoom();
    const from = count * SANCTUARY_VERTEX.bytes;
    for (let axis = 0; axis < 3; axis++) {
      view.setFloat32(from + axis * 4, at[axis]!, true);
      view.setFloat32(from + SANCTUARY_VERTEX.middle + axis * 4, middle[axis]!, true);
      view.setInt8(from + SANCTUARY_VERTEX.normal + axis, signed(normal[axis]!));
      view.setUint8(from + SANCTUARY_VERTEX.paint + axis, byte(Math.sqrt(Math.max(0, colour[axis]!))));
    }
    view.setInt8(from + SANCTUARY_VERTEX.normal + 3, signed(sway));
    view.setUint8(from + SANCTUARY_VERTEX.paint + 3, byte(own));
    view.setUint8(from + SANCTUARY_VERTEX.stroke, byte(u));
    view.setUint8(from + SANCTUARY_VERTEX.stroke + 1, byte(v));
    view.setUint8(from + SANCTUARY_VERTEX.stroke + 2, STUFFS.indexOf(stuff) + mark * PETAL_MARK);
    view.setUint8(from + SANCTUARY_VERTEX.stroke + 3, byte(born));
    count += 1;
  };
  const sew = (first: number, triangles: readonly number[], floor = -Infinity): void => {
    const isSeen = (corner: number): boolean => view.getFloat32((first + corner) * SANCTUARY_VERTEX.bytes + 4, true) > floor;
    for (let face = 0; face < triangles.length; face += 3) {
      const corners = triangles.slice(face, face + 3);
      if (corners.some(isSeen)) indices.push(...corners.map((corner) => first + corner));
    }
  };
  const quad = (first: number): void => void indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  return {
    face: (corners, normal, coat) => {
      const first = count;
      corners.forEach((corner) => vertex(corner, corner, normal, 0, coat, 0.5, 0.5));
      for (let corner = 2; corner < corners.length; corner++) indices.push(first, first + corner - 1, first + corner);
    },
    solid: (loft, coat) => {
      const first = count;
      const { points, normals } = loftSurface(loft);
      points.forEach((point, index) => vertex(point, point, normals[index]!, 0, coat, 0.5, 0.5));
      for (const index of stitchedRings(loft, first)) indices.push(index);
    },
    limb: ({ line, form, bornAt, closest, floor, most = LIMB_LAID.most }, coat) => {
      const first = count;
      const bends = neededPoints({ points: line.rings.map(({ at }) => at), girths: line.rings.map(({ girth }) => girth) }, LIMB_LAID.turn).map((ring) => ring / (line.rings.length - 1));
      const { rings, around, offsets, normals } = layLimb(line, { form: WOOD_FORMS[form], seen: { first: pixelFrom(closest), last: pixelFrom(LIMB_LAID.until) }, bends, most });
      rings.forEach(({ at, along, share }, row) => {
        const { coarse, fine } = alongLimb(along);
        for (let side = 0; side < around; side++) {
          const turn = (side / around) * 2 * Math.PI;
          const [x, y, z] = [0, 1, 2].map((axis) => (row * around + side) * 3 + axis) as [number, number, number];
          vertex([at[0] + offsets[x]!, at[1] + offsets[y]!, at[2] + offsets[z]!], at, [normals[x]!, normals[y]!, normals[z]!], coarse / 127, { ...coat, born: bornAt(share), mark: fine }, 0.5 + 0.5 * Math.cos(turn), 0.5 + 0.5 * Math.sin(turn));
        }
      });
      sew(first, trianglesOfLimb({ rings, around }), floor);
      const [end, rim] = [rings[rings.length - 1]!, count - around];
      const { coarse, fine } = alongLimb(end.along);
      vertex([0, 1, 2].map((axis) => end.at[axis]! + end.heading[axis]! * end.girth * LIMB_LAID.tipLong) as unknown as Vec3, end.at, end.heading, coarse / 127, { ...coat, born: bornAt(1), mark: fine }, 0.5, 0.5);
      for (let side = 0; side < around; side++) indices.push(rim + side, rim + ((side + 1) % around), rim + around);
      worn.set(line, { coat, bornAt });
    },
    joints: (patches, floor) => patches.forEach(({ line, corners, triangles }) => {
      const first = count;
      const { coat, bornAt } = worn.get(line)!;
      corners.forEach(({ at, normal, heart, angle, along }) => {
        const { coarse, fine } = alongLimb(along);
        vertex(at, heart, normal, coarse / 127, { ...coat, born: bornAt(along / line.metres), mark: fine }, 0.5 + 0.5 * Math.cos(angle), 0.5 + 0.5 * Math.sin(angle));
      });
      sew(first, triangles, floor);
    }),
    dab: ({ at, normal, along, wide, tall, sway = 0 }, coat) => {
      const first = count;
      const across = unitOf(crossOf(along, normal));
      const upward = unitOf(along);
      for (const [u, v] of CORNERS) {
        const [aside, ahead] = [(u - 0.5) * wide, (v - 0.5) * tall];
        vertex([at[0] + across[0] * aside + upward[0] * ahead, at[1] + across[1] * aside + upward[1] * ahead, at[2] + across[2] * aside + upward[2] * ahead], at, normal, sway, coat, u, v);
      }
      quad(first);
      dabs += 1;
    },
    curtain: ([topFrom, topTo], [bottomFrom, bottomTo], normal, coat) => {
      const first = count;
      vertex(topFrom, topFrom, normal, 0, coat, 0, 0);
      vertex(topTo, topTo, normal, 0, coat, 1, 0);
      vertex(bottomTo, topTo, normal, 0, coat, 1, 1);
      vertex(bottomFrom, topFrom, normal, 0, coat, 0, 1);
      quad(first);
    },
    finished: () => ({ vertices: bytes.slice(0, count * SANCTUARY_VERTEX.bytes), indices: new Uint32Array(indices), dabs }),
  };
}
