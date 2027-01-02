/** @central Turns one level of a rock's skin into triangles, a few columns at a time so that laying a close one never holds up a picture. Every corner also knows where it lies on the next, coarser level and which way that one faces (`settled`), so a rock goes over into it without a jump. How `deep` a corner lies among the layers of the stone travels beside each normal, and its `course` last, so paint finds the ledges for nothing. */
import type { Patient } from '../math/patience.ts';
import { cross, type Vec3 } from '../math/vec3.ts';
import { courseIn, deepIn, outIn, riseIn, type SkinLevel } from '../world/rock-skin.ts';
import { FULL_TURN } from '../world/turns.ts';

export const ROCK_SURFACE = { bytes: 36, columnsAtOnce: 4, at: 0, normal: 12, settled: 16, settledNormal: 28, course: 32 } as const;

export interface RockSurface {
  readonly vertices: ArrayBuffer;
  readonly triangles: Uint32Array<ArrayBuffer>;
}

interface Corner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly deep: number;
}

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
const mixed = (a: Vec3, b: Vec3, share: number): Vec3 => [mix(a[0], b[0], share), mix(a[1], b[1], share), mix(a[2], b[2], share)];
const signed = (value: number): number => Math.round(Math.max(-1, Math.min(1, value)) * 127);

function cornerOn({ around, rings, columnAt }: SkinLevel, ring: number, segment: number): Corner {
  const placeAt = (row: number, side: number): Vec3 => {
    const turned = (side + around) % around;
    const [column, angle] = [columnAt(turned), (turned / around) * FULL_TURN];
    return [Math.cos(angle) * outIn(column, row), riseIn(column, row), Math.sin(angle) * outIn(column, row)];
  };
  const last = rings.length - 1;
  const column = columnAt(segment % around);
  if (ring === last) return { at: placeAt(ring, segment), normal: [0, 1, 0], deep: deepIn(column, ring) };
  const [before, after] = [placeAt(ring, segment - 1), placeAt(ring, segment + 1)];
  const [below, above] = [placeAt(Math.max(0, ring - 1), segment), placeAt(ring + 1, segment)];
  const facing = cross([above[0] - below[0], above[1] - below[1], above[2] - below[2]], [after[0] - before[0], after[1] - before[1], after[2] - before[2]]);
  const long = Math.hypot(...facing) || 1;
  return { at: placeAt(ring, segment), normal: [facing[0] / long, facing[1] / long, facing[2] / long], deep: deepIn(column, ring) };
}

function settledOn(next: SkinLevel): (share: number, turn: number) => Corner {
  const known = new Map<number, Corner>();
  const cornerAt = (ring: number, segment: number): Corner => {
    const key = ring * next.around + (segment % next.around);
    const found = known.get(key) ?? cornerOn(next, ring, segment % next.around);
    known.set(key, found);
    return found;
  };
  const between = (a: Corner, b: Corner, share: number): Corner => ({ at: mixed(a.at, b.at, share), normal: mixed(a.normal, b.normal, share), deep: mix(a.deep, b.deep, share) });
  return (share, turn) => {
    const above = Math.max(1, next.rings.findIndex((each) => each >= share));
    const along = (share - next.rings[above - 1]!) / (next.rings[above]! - next.rings[above - 1]!);
    const side = Math.floor(turn * next.around);
    const round = turn * next.around - side;
    const [low, lowBeside, high, highBeside] = [cornerAt(above - 1, side), cornerAt(above - 1, side + 1), cornerAt(above, side), cornerAt(above, side + 1)];
    if (along + round <= 1) return between(between(low, lowBeside, along < 1 ? round / (1 - along) : 0), high, along);
    return between(between(high, highBeside, along > 0 ? 1 - (1 - round) / along : 0), lowBeside, 1 - along);
  };
}

export function* rockSurfacePatiently(level: SkinLevel, next: SkinLevel | undefined): Patient<RockSurface> {
  const { around, rings, columnAt } = level;
  const vertices = new ArrayBuffer(rings.length * around * ROCK_SURFACE.bytes);
  const view = new DataView(vertices);
  const settled = next && settledOn(next);
  const writeFacing = (offset: number, { normal, deep }: Corner): void => [...normal, deep].forEach((value, index) => view.setInt8(offset + index, signed(value)));
  const writePlace = (offset: number, { at }: Corner): void => at.forEach((value, index) => view.setFloat32(offset + index * 4, value, true));
  for (let segment = 0; segment < around; segment++) {
    for (let ring = 0; ring < rings.length; ring++) {
      const start = (segment * rings.length + ring) * ROCK_SURFACE.bytes;
      const corner = cornerOn(level, ring, segment);
      const after = settled?.(rings[ring]!, segment / around) ?? corner;
      writePlace(start + ROCK_SURFACE.at, corner);
      writeFacing(start + ROCK_SURFACE.normal, corner);
      writePlace(start + ROCK_SURFACE.settled, after);
      writeFacing(start + ROCK_SURFACE.settledNormal, after);
      view.setFloat32(start + ROCK_SURFACE.course, courseIn(columnAt(segment), ring), true);
    }
    if (segment % ROCK_SURFACE.columnsAtOnce === ROCK_SURFACE.columnsAtOnce - 1) yield;
  }
  return { vertices, triangles: trianglesOf(around, rings.length) };
}

export function trianglesOf(around: number, rings: number): Uint32Array<ArrayBuffer> {
  const triangles = new Uint32Array(around * (2 * (rings - 1) - 1) * 3);
  let at = 0;
  for (let segment = 0; segment < around; segment++) {
    const [own, beside] = [segment * rings, ((segment + 1) % around) * rings];
    for (let ring = 0; ring + 1 < rings; ring++) {
      triangles.set([own + ring, own + ring + 1, beside + ring], at);
      at += 3;
      if (ring + 2 === rings) continue;
      triangles.set([beside + ring, own + ring + 1, beside + ring + 1], at);
      at += 3;
    }
  }
  return triangles;
}
