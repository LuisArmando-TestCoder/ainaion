/** @central A limb as a body, and its skin is the very skin that is drawn: `asked` is what the closest mesh of it is laid from, so every fold, every joint and even the flat faces between two corners are where the eye sees them. Rough to exact: balls round stretches of its line, which need nothing laid, then the line with its girth and the most that any corner stands out there, and then the few faces a ray from the heart of the limb could meet. It is laid only when somebody comes that near. How finely anybody sees it makes no difference to how it feels. `familyBody` is many limbs of one plant with the skin they share where others, their `children` too, grow out of them; where the children themselves are is not its business, for they may sway. */
import { add, distanceBetween, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type LaidLimb, layLimb, type LimbAsked, createLimbFamily, mostRelief, nearestAlong, type RingedLine, type SeenBetween } from '../geometry/index.ts';
import { bounded, type LayeredBody } from './body.ts';
import { together } from './joining.ts';
import { BODY_SHAPES } from './shapes.ts';
import { rayMeets } from './triangles.ts';

export const LIMB_BODY = { stretch: 4, joinsWithin: 0.5, looksRound: [[1, 1], [2, 3], [4, 8]] } as const;

const CLOSEST: SeenBetween = { first: 1e-4, last: 1e-4 };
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
  const rows = line.rings.map(({ at, girth, along }): LaidRow => ({ at, girth, least: 0, most: girth + mostRelief(form, { girth, along, stout: line.stout }) }));
  return together(stretchesOf(rows.length).map(([from, to]) => {
    const { middle, reach } = ballRound(rows, from, to);
    return { middle, reach, outside: (at) => distanceBetween(at, middle) - reach };
  }));
}

type PastSkin = (heart: Vec3, way: Vec3, metres: number, row: number) => number | undefined;

function pastSkinOf({ rings, around, offsets }: LaidLimb): PastSkin {
  const corners = Float64Array.from(offsets, (metres, index) => rings[Math.floor(index / 3 / around)]!.at[index % 3]! + metres);
  return (heart, way, metres, row) => {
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

function stoutOf(rows: readonly LaidRow[], from: number, to: number): LayeredBody {
  const nearest = nearestAlong({ rings: rows.slice(from, to + 1) });
  const most = rows.slice(from, to + 1).reduce((stoutest, row) => Math.max(stoutest, row.most), 0);
  return { ...ballRound(rows, from, to), outside: (at) => nearest(at).metres - most };
}

function laidBody(laid: LaidLimb): LayeredBody {
  const { rings, around, offsets } = laid;
  const rows = rings.map(({ at, girth }, row): LaidRow => {
    const far = Array.from({ length: around }, (_, side) => Math.hypot(...offsets.subarray((row * around + side) * 3, (row * around + side) * 3 + 3)));
    return { at, girth, least: Math.min(...far), most: Math.max(...far) };
  });
  const nearest = nearestAlong({ rings: rows });
  const roughly = together(stretchesOf(rows.length).map(([from, to]) => stoutOf(rows, from, to)));
  const pastSkin = pastSkinOf(laid);
  const { middle, reach } = ballRound(rows, 0, rows.length - 1);
  return bounded(middle, reach, (at, within) => {
    const beyond = roughly.outside(at, within);
    if (beyond > 0) return beyond;
    const { metres, piece, share } = nearest(at);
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
    return (pastSkin(heart, way, metres, piece) ?? metres - least) * BODY_SHAPES.slantsBy;
  });
}

export interface AskedLimb {
  readonly line: RingedLine;
  readonly asked: LimbAsked;
}

export function familyBody(limbs: readonly AskedLimb[], children: readonly AskedLimb[] = []): LayeredBody {
  const alone = together(limbs.map(({ line, asked }) => limbBody(line, asked)));
  let joints: ((at: Vec3, enough: number) => number) | undefined;
  const jointsAt = (at: Vec3, enough: number): number => {
    if (!joints) {
      const family = createLimbFamily();
      [...limbs, ...children].forEach(({ line, asked: { form, seen, most } }) => family.add({ line, form, seen, most }));
      joints = family.outside(() => CLOSEST, limbs[0]!.asked.most, limbs.length);
    }
    return joints(at, enough / BODY_SHAPES.slantsBy) * BODY_SHAPES.slantsBy;
  };
  return bounded(alone.middle, alone.reach, (at, within) => {
    const far = alone.outside(at, within);
    return far <= 0 || far > LIMB_BODY.joinsWithin ? far : Math.min(far, jointsAt(at, Math.min(far, within)));
  });
}

export function limbBody(line: RingedLine, asked: LimbAsked): LayeredBody {
  const rough = roughOf(line, asked);
  let known: LayeredBody | undefined;
  return {
    middle: rough.middle,
    reach: rough.reach,
    outside: (at, within = Infinity) => {
      const far = rough.outside(at, within);
      if (far > 0) return far;
      known ??= laidBody(layLimb(line, asked));
      return known.outside(at, within);
    },
  };
}
