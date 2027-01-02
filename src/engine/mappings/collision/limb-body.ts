/** @central A limb as a body, and its skin is the very skin that is drawn: `asked` is what the closest mesh of it is laid from, so every fold, every joint and even the flat faces between two corners are where the eye sees them. Rough to exact: balls round stretches of its line, which need nothing laid, then the line with its girth and the most that any corner stands out there, and then the few faces a ray from the heart of the limb could meet. It is laid only when somebody comes that near. With a `fine` pixel the relief sinks away as it does in the picture. */
import { smoothstep } from '../../math/smoothstep.ts';
import { add, distanceBetween, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type LaidLimb, layLimb, type LimbAsked, mostSpread, mostRelief, nearestOn, type RingedLine, type SeenBetween } from '../geometry/index.ts';
import { bounded, type LayeredBody } from './body.ts';
import { together } from './joining.ts';
import { BODY_SHAPES } from './shapes.ts';

export const LIMB_BODY = { stretch: 4, sinksFrom: 0.55, sinksBy: 8, edges: 1e-6, looksRound: [[1, 1], [2, 3], [4, 8]] } as const;

const FULL_TURN = 2 * Math.PI;

interface LaidRow {
  readonly at: Vec3;
  readonly girth: number;
  readonly least: number;
  readonly most: number;
}

const stretchesOf = (count: number): readonly (readonly [from: number, to: number])[] => Array.from({ length: Math.ceil((count - 1) / LIMB_BODY.stretch) }, (_, index) => [index * LIMB_BODY.stretch, Math.min(count - 1, (index + 1) * LIMB_BODY.stretch)]);

function ballRound(rows: readonly LaidRow[], from: number, to: number): Pick<LayeredBody, 'middle' | 'reach'> {
  const middle = rows[Math.floor((from + to) / 2)]!.at;
  return { middle, reach: rows.slice(from, to + 1).reduce((reach, { at, most }) => Math.max(reach, distanceBetween(at, middle) + most), 0) };
}

function roughOf(line: RingedLine, { form }: LimbAsked): LayeredBody {
  const rows = line.rings.map(({ at, girth, along }): LaidRow => ({ at, girth, least: 0, most: girth + mostRelief(form, { girth, along, stout: line.stout }) + mostSpread(girth) }));
  return together(stretchesOf(rows.length).map(([from, to]) => {
    const { middle, reach } = ballRound(rows, from, to);
    return { middle, reach, outside: (at) => distanceBetween(at, middle) - reach };
  }));
}

function rayMeets(corners: Float64Array, from: Vec3, way: Vec3, one: number, other: number, third: number): number {
  const [x, y, z] = [corners[one]!, corners[one + 1]!, corners[one + 2]!];
  const [sideX, sideY, sideZ] = [corners[other]! - x, corners[other + 1]! - y, corners[other + 2]! - z];
  const [edgeX, edgeY, edgeZ] = [corners[third]! - x, corners[third + 1]! - y, corners[third + 2]! - z];
  const acrossX = way[1] * edgeZ - way[2] * edgeY;
  const acrossY = way[2] * edgeX - way[0] * edgeZ;
  const acrossZ = way[0] * edgeY - way[1] * edgeX;
  const turned = sideX * acrossX + sideY * acrossY + sideZ * acrossZ;
  if (Math.abs(turned) < 1e-14) return 0;
  const [awayX, awayY, awayZ] = [from[0] - x, from[1] - y, from[2] - z];
  const aside = (awayX * acrossX + awayY * acrossY + awayZ * acrossZ) / turned;
  if (aside < -LIMB_BODY.edges || aside > 1 + LIMB_BODY.edges) return 0;
  const overX = awayY * sideZ - awayZ * sideY;
  const overY = awayZ * sideX - awayX * sideZ;
  const overZ = awayX * sideY - awayY * sideX;
  const along = (way[0] * overX + way[1] * overY + way[2] * overZ) / turned;
  if (along < -LIMB_BODY.edges || aside + along > 1 + LIMB_BODY.edges) return 0;
  const metres = (edgeX * overX + edgeY * overY + edgeZ * overZ) / turned;
  if (metres <= 0) return 0;
  return turned < 0 ? metres : -metres;
}

type PastSkin = (heart: Vec3, way: Vec3, metres: number, row: number, fine: number) => number | undefined;

function pastSkinOf({ rings, around, offsets, sinks }: LaidLimb, last: number): PastSkin {
  const known = new Map<number, Float64Array>();
  const sunkTo = (level: number): Float64Array => {
    const before = known.get(level);
    if (before) return before;
    const corners = Float64Array.from(offsets, (metres, index) => {
      const corner = Math.floor(index / 3);
      const stays = level === 0 ? 1 : 1 - (sinks[corner]! * level) / (LIMB_BODY.sinksBy * Math.hypot(...offsets.subarray(corner * 3, corner * 3 + 3)));
      return rings[Math.floor(corner / around)]!.at[index % 3]! + metres * stays;
    });
    known.set(level, corners);
    return corners;
  };
  return (heart, way, metres, row, fine) => {
    const corners = sunkTo(fine === 0 ? 0 : Math.round(smoothstep(last * LIMB_BODY.sinksFrom, last, fine) * LIMB_BODY.sinksBy));
    const { across, over } = rings[row]!;
    const column = Math.floor((Math.atan2(dot(way, over), dot(way, across)) / FULL_TURN) * around) + around;
    let past: number | undefined;
    const meet = (one: number, other: number, third: number): void => {
      const met = rayMeets(corners, heart, way, one * 3, other * 3, third * 3);
      const gap = metres - Math.abs(met);
      if (met === 0 || (past !== undefined && Math.abs(gap) >= Math.abs(past))) return;
      past = met > 0 ? gap : -gap;
    };
    for (const [rows, columns] of LIMB_BODY.looksRound) {
      const wide = Math.min(columns, Math.floor((around - 1) / 2));
      for (let low = Math.max(0, row - rows); low <= Math.min(rings.length - 2, row + rows); low++) for (let side = column - wide; side <= column + wide; side++) {
        const [below, beside] = [low * around + (side % around), low * around + ((side + 1) % around)];
        meet(below, beside, below + around);
        meet(beside, beside + around, below + around);
      }
      if (past !== undefined) return past;
    }
    return undefined;
  };
}

function laidBody(laid: LaidLimb, lasting: number): LayeredBody {
  const { rings, around, offsets } = laid;
  const rows = rings.map(({ at, girth }, row): LaidRow => {
    const far = Array.from({ length: around }, (_, side) => Math.hypot(...offsets.subarray((row * around + side) * 3, (row * around + side) * 3 + 3)));
    return { at, girth, least: Math.min(...far), most: Math.max(...far) };
  });
  const line = { rings: rows };
  const pastSkin = pastSkinOf(laid, lasting);
  const stretches = stretchesOf(rows.length).map(([from, to]) => ({ from, to, most: Math.max(...rows.slice(from, to + 1).map(({ most }) => most)) }));
  const { middle, reach } = ballRound(rows, 0, rows.length - 1);
  return bounded(middle, reach, (at, fine) => {
    const near = stretches.map(({ from, to, most }) => ({ most, ...nearestOn(line, at, from, to) }));
    const beyond = Math.min(...near.map(({ metres, most }) => metres - most));
    if (beyond > 0) return beyond;
    const { metres, piece, share } = near.reduce((nearest, one) => (one.metres < nearest.metres ? one : nearest));
    const [low, high] = [rows[piece]!, rows[piece + 1]!];
    const least = Math.min(low.least, high.least);
    if (metres < 1e-9) return -least * BODY_SHAPES.slantsBy;
    const heart = add(low.at, scale(sub(high.at, low.at), share));
    const way = scale(sub(at, heart), 1 / metres);
    if ((piece === 0 && share === 0) || (piece + 2 === rows.length && share === 1)) {
      const on = scale(sub(high.at, low.at), (share === 0 ? -1 : 1) / distanceBetween(high.at, low.at));
      const past = dot(way, on) * metres;
      if (past > 1e-6) return past;
    }
    return (pastSkin(heart, way, metres, piece, fine) ?? metres - least) * BODY_SHAPES.slantsBy;
  });
}

export function limbBody(line: RingedLine, asked: LimbAsked): LayeredBody {
  const rough = roughOf(line, asked);
  const seenAt = (at: Vec3): SeenBetween => (typeof asked.seen === 'function' ? asked.seen(at) : asked.seen);
  let known: LayeredBody | undefined;
  return {
    middle: rough.middle,
    reach: rough.reach,
    outside: (at, fine = 0, within = Infinity) => {
      const far = rough.outside(at, fine, within);
      if (far > 0) return far;
      known ??= laidBody(layLimb(line, asked), seenAt(rough.middle).last);
      return known.outside(at, fine, within);
    },
  };
}
