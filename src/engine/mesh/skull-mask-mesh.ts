/** @central The mask of skull-mask.ts as meshes for the card, one for each of `MASK_LEVELS`: `fine` for an eye within reach, `proud` across a table, `plain` across a hall and `rough`, a filled block without a hollow back, for the rest. `maskLevelAt` says which one a pixel can still tell apart. Nobody sees the side that lies on the face, so it is left out. A corner keeps what the paint asks of its place: how `open` to the sky it lies, how `hollow`, which is how far it lies in a socket, the nose or under a cheekbone, how `rubbed`, which is how sharply the bone bends away round it, and how much of it is `tooth` or `cloth`. */
import { carved, type CarvedCorner, carvedLitUntil, facedOutward, LAID_SPAN, type Skin, skinFacing, softSolid } from '../mappings/geometry/index.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, dot, scale, type Vec3 } from '../math/vec3.ts';
import { filledSkull, metresFromFace, SKULL_MASK, SKULL_MASK_CARVING } from './skull-mask.ts';

export const MASK_LEVELS = ['rough', 'plain', 'proud', 'fine'] as const;
export type MaskLevel = (typeof MASK_LEVELS)[number];

export const MASK_MESH = { roughCell: 0.1, plainUntil: 9, hollow: [0.05, -0.025], rubs: 0.07, rubbed: [0.22, 0.75], onFace: 0.02, bytes: 32 } as const;

export interface MaskMesh {
  readonly vertices: ArrayBuffer;
  readonly indices: Uint32Array<ArrayBuffer>;
}

export function maskLevelAt(metres: number): MaskLevel {
  if (metres < carvedLitUntil('fine') * SKULL_MASK.worn) return 'fine';
  if (metres < carvedLitUntil('proud') * SKULL_MASK.worn) return 'proud';
  return metres < MASK_MESH.plainUntil ? 'plain' : 'rough';
}

type Corner = Pick<CarvedCorner, 'at' | 'rests' | 'normal' | 'open'> & Partial<Pick<CarvedCorner, 'proud' | 'over' | 'fine'>>;

const carving = carved(SKULL_MASK_CARVING);

function roughCorners(): readonly Corner[] {
  const { low, high } = SKULL_MASK_CARVING;
  return facedOutward(softSolid(filledSkull, low, high, MASK_MESH.roughCell).corners.map(([at, normal]) => ({ at, normal, rests: normal, open: carving.openAt(at, normal, filledSkull) })));
}

const cornersOf = (level: MaskLevel): readonly Corner[] => {
  if (level === 'rough') return roughCorners();
  return level === 'plain' ? carving.plain() : carving.corners(level);
};

const faceSkin: Skin = (x, y, z) => metresFromFace([x, y, z]);
const liesOnFace = ({ at, normal }: Corner): boolean => metresFromFace(at) < MASK_MESH.onFace && dot(normal, skinFacing(faceSkin, at, 0.02)) < 0;

function seenFromOutside(corners: readonly Corner[]): readonly Corner[] {
  const hidden = new Map(corners.map((corner) => [corner, false]));
  for (const corner of hidden.keys()) hidden.set(corner, liesOnFace(corner));
  return corners.filter((_, place) => {
    const first = place - (place % 3);
    return ![0, 1, 2].every((next) => hidden.get(corners[first + next]!));
  });
}

interface Lies {
  readonly open: number;
  readonly hollow: number;
  readonly rubbed: number;
  readonly tooth: number;
  readonly cloth: number;
}

function liesAt({ at, rests, open }: Corner): Lies {
  const parts = SKULL_MASK_CARVING.partsAt(at);
  const { rubs, rubbed, hollow } = MASK_MESH;
  const under = -carving.body(...add(at, scale(rests, -rubs))) / rubs;
  return {
    open,
    hollow: smoothstep(hollow[0], hollow[1], parts.hollow),
    rubbed: smoothstep(rubbed[0], rubbed[1], 1 - under) * open,
    tooth: smoothstep(-0.01, 0.01, parts.bone - parts.teeth),
    cloth: smoothstep(-0.006, 0.006, Math.min(parts.bone, parts.teeth) - parts.cloth),
  };
}

const signed = (share: number): number => Math.round(Math.max(-1, Math.min(1, share)) * 127);
const whole = (share: number, most: number): number => Math.round(Math.max(0, Math.min(1, share)) * most);

export function skullMaskMesh(level: MaskLevel): MaskMesh {
  const corners = seenFromOutside(cornersOf(level));
  const places = new Map<Corner, number>();
  const indices = Uint32Array.from(corners, (corner) => places.get(corner) ?? (places.set(corner, places.size), places.size - 1));
  const vertices = new ArrayBuffer(places.size * MASK_MESH.bytes);
  const view = new DataView(vertices);
  const turned = (from: number, way: Vec3, share: number): void => [...way, share].forEach((each, nth) => view.setInt8(from + nth, signed(each)));
  for (const [corner, place] of places) {
    const from = place * MASK_MESH.bytes;
    const { open, hollow, rubbed, tooth, cloth } = liesAt(corner);
    corner.at.forEach((each, axis) => view.setFloat32(from + 4 * axis, each, true));
    turned(from + 12, corner.normal, cloth);
    turned(from + 16, corner.rests, tooth);
    turned(from + 20, corner.proud ?? corner.normal, 0);
    [open, hollow, rubbed, 0].forEach((each, nth) => view.setUint8(from + 24 + nth, whole(each, 255)));
    [corner.over ?? 0, corner.fine ?? 0].forEach((each, nth) => view.setUint16(from + 28 + 2 * nth, whole(each / LAID_SPAN, 65535), true));
  }
  return { vertices, indices };
}

