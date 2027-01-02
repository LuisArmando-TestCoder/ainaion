/** @central Which faces of the temple are laid stones, read from the mesh the temple is drawn by, so what a stone stands on is the very wall that is seen from afar. A flat face of `ashlar` is a wall in courses: `bedSpot` says where a point of it lies on its bond, by the same rule here and on the card. A flat face of `stone` is one piece, a step or a cap, as large as the face itself. Every face is marked with its colour, packed in CODE_BITS fewer bits than a word. Round and carved shapes are left alone: they are their own stone already. */
import { distanceBetween, dot, normalize, type Vec3 } from '../math/vec3.ts';
import { type BondedStone, singleStone } from '../mappings/geometry/index.ts';
import { STONE_ORDER } from './bridges/index.ts';
import { WALL_QUAD, type WallFaces } from './laid-cells.ts';
import { matterOf, type Paint, WORK_VERTEX_FLOATS } from './work-shapes.ts';

export const TEMPLE_STONES = { level: 0.8, least: 0.08, same: 1e-4 } as const;

const TRIANGLE = 3 * WORK_VERTEX_FLOATS;
const QUAD_CORNERS = [0, 1, 2, 5] as const;
const OPEN_SKY = 1;
const SHADES = 255;

export function bedSpot(at: Vec3, [x, y, z]: Vec3): readonly [along: number, up: number] {
  if (Math.abs(y) > TEMPLE_STONES.level) return [at[2], at[0]];
  return [dot(at, normalize([-z, 0, x])), at[1]];
}

export const BED_SPOT_WGSL = `
fn bedSpot(at: vec3f, n: vec3f) -> vec2f {
  if (abs(n.y) > ${TEMPLE_STONES.level}) {
    return at.zx;
  }
  return vec2f(dot(at.xz, normalize(vec2f(-n.z, n.x))), at.y);
}
`;

export const packedPaint = (paint: Paint): number => paint.reduce((packed, share, channel) => packed + Math.round(Math.sqrt(share) * SHADES) * 256 ** channel, 0);

export const UNPACKED_PAINT_WGSL = `
fn unpackedPaint(mark: u32) -> vec3f {
  let root = vec3f(vec3u(mark, mark >> 8u, mark >> 16u) & vec3u(255u)) / ${SHADES}.0;
  return root * root;
}
`;

const vectorAt = (mesh: Float32Array<ArrayBuffer>, at: number): Vec3 => [mesh[at]!, mesh[at + 1]!, mesh[at + 2]!];
const areSame = (mesh: Float32Array<ArrayBuffer>, one: number, other: number): boolean => distanceBetween(vectorAt(mesh, one), vectorAt(mesh, other)) < TEMPLE_STONES.same;

function isFlatQuad(mesh: Float32Array<ArrayBuffer>, first: number): boolean {
  if (first + 2 * TRIANGLE > mesh.length) return false;
  if (!areSame(mesh, first, first + TRIANGLE) || !areSame(mesh, first + 2 * WORK_VERTEX_FLOATS, first + TRIANGLE + WORK_VERTEX_FLOATS)) return false;
  return Array.from({ length: 5 }, (_, nth) => first + (nth + 1) * WORK_VERTEX_FLOATS).every((corner) => areSame(mesh, first + 3, corner + 3));
}

interface LaidQuad {
  readonly first: number;
  readonly isOnePiece: boolean;
  readonly long: number;
  readonly deep: number;
}

function laidQuads(mesh: Float32Array<ArrayBuffer>): readonly LaidQuad[] {
  const found: LaidQuad[] = [];
  for (let first = 0; first < mesh.length;) {
    if (!isFlatQuad(mesh, first)) {
      first += TRIANGLE;
      continue;
    }
    const matter = matterOf(mesh[first + WORK_VERTEX_FLOATS - 1]!);
    const [a, b, c, d] = QUAD_CORNERS.map((corner) => vectorAt(mesh, first + corner * WORK_VERTEX_FLOATS)) as [Vec3, Vec3, Vec3, Vec3];
    const [long, deep] = [(distanceBetween(a, b) + distanceBetween(d, c)) / 2, (distanceBetween(a, d) + distanceBetween(b, c)) / 2];
    if ((matter === 'ashlar' || matter === 'stone') && Math.min(long, deep) > TEMPLE_STONES.least) found.push({ first, isOnePiece: matter === 'stone', long, deep });
    first += 2 * TRIANGLE;
  }
  return found;
}

const ON_PIECE = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const;

export function templeStones(mesh: Float32Array<ArrayBuffer>): WallFaces {
  const quads = laidQuads(mesh);
  const faces = new Float32Array(quads.length * WALL_QUAD);
  const stones = new Map<number, BondedStone>();
  const marks = new Map<number, number>();
  quads.forEach(({ first, isOnePiece, long, deep }, nth) => {
    const quad = nth * WALL_QUAD;
    marks.set(quad, packedPaint(vectorAt(mesh, first + 6)));
    if (isOnePiece) stones.set(quad, singleStone(long, deep, 0.5));
    ON_PIECE.forEach(([across, over], corner) => {
      const from = first + corner * WORK_VERTEX_FLOATS;
      const [at, normal] = [vectorAt(mesh, from), vectorAt(mesh, from + 3)];
      const on = isOnePiece ? [across * long, over * deep] : bedSpot(at, normal);
      faces.set([...at, ...normal, ...on, OPEN_SKY, STONE_ORDER.indexOf(isOnePiece ? 'paving' : 'ashlar')], quad + corner * WORK_VERTEX_FLOATS);
    });
  });
  return { mesh: faces, stones, marks };
}
