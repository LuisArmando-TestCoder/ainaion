/** @central The skin of a limb: a line with a girth, and the layers that stand out of it. `layLimb` lays it for one range of distances with as many corners as the pixel there asks for, and tells of every corner how far its relief will have sunk (`sinks`) before the next, coarser level takes over, so both levels share one outline where they meet and nothing jumps. `skinOn` is the same skin for whoever wants to know one spot of it: a fern that grows there, a foot or a hand. The frame of the plain limb, `across`, `over` and the metres `along`, runs on without a break and never feels the relief, so whatever paints the skin can follow the grain by it. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type LayeredForm, type LimbPlace, type Relief, reliefOf, type SeenBetween, spacingFor } from './form-grammar.ts';

export interface LimbRing {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly across: Vec3;
  readonly over: Vec3;
  readonly girth: number;
  readonly along: number;
}

export interface LimbLine {
  readonly ringAt: (share: number) => LimbRing;
  readonly metres: number;
  readonly stout: number;
  readonly own: number;
}

export interface LimbAsked {
  readonly form: LayeredForm;
  readonly seen: SeenBetween;
  readonly bends: readonly number[];
  readonly most: { readonly around: number; readonly along: number };
}

export interface LaidRing extends LimbRing {
  readonly share: number;
}

export interface LaidLimb {
  readonly rings: readonly LaidRing[];
  readonly around: number;
  readonly offsets: Float32Array;
  readonly normals: Float32Array;
  readonly sinks: Float32Array;
}

export interface SkinSpot {
  readonly at: Vec3;
  readonly normal: Vec3;
}

export const LIMB_SKIN = { thinnest: 0.2, probe: 0.02, closest: 1e-4, merges: 0.5, usual: 0.35 } as const;

const FULL_TURN = 2 * Math.PI;

const outOf = ({ across, over }: LimbRing, angle: number): Vec3 => add(scale(across, Math.cos(angle)), scale(over, Math.sin(angle)));
const placeOn = ({ stout, own }: LimbLine, { girth, along }: LimbRing, angle: number): LimbPlace => ({ angle, along, girth, stout, own });
const reachOf = (girth: number, relief: number): number => Math.max(girth * LIMB_SKIN.thinnest, girth + relief);

function sharesOf({ ringAt, metres, stout }: LimbLine, { form, seen, bends, most }: LimbAsked): readonly number[] {
  const least = metres / most.along;
  const spacingAt = (share: number): number => Math.max(least, spacingFor(form, { ...ringAt(share), stout }, seen.first).along) / metres;
  return bends.flatMap((bend, index) => {
    const next = bends[index + 1];
    if (next === undefined) return [bend];
    const shares = [bend];
    for (let share = bend + spacingAt(bend); share < next - spacingAt(share) * LIMB_SKIN.merges; share += spacingAt(share)) shares.push(share);
    return shares;
  });
}

export function layLimb(line: LimbLine, asked: LimbAsked): LaidLimb {
  const { form, seen, most } = asked;
  const usual = line.ringAt(LIMB_SKIN.usual).girth;
  const around = Math.max(3, Math.min(most.around, Math.round((FULL_TURN * usual) / spacingFor(form, { along: 0, girth: usual, stout: line.stout }, seen.first).around)));
  const rings = sharesOf(line, asked).map((share): LaidRing => ({ ...line.ringAt(share), share }));
  const relief = reliefOf(form, seen);
  const [offsets, normals, sinks] = [new Float32Array(rings.length * around * 3), new Float32Array(rings.length * around * 3), new Float32Array(rings.length * around)];
  const felt: Relief = { whole: 0, lasting: 0 };
  rings.forEach((ring, row) => {
    for (let column = 0; column < around; column++) {
      const angle = (column / around) * FULL_TURN;
      const { whole, lasting } = relief(placeOn(line, ring, angle), felt);
      const reach = reachOf(ring.girth, whole);
      const corner = row * around + column;
      offsets.set(scale(outOf(ring, angle), reach), corner * 3);
      sinks[corner] = reach - reachOf(ring.girth, lasting);
    }
  });
  const placeAt = (row: number, column: number): Vec3 => {
    const corner = (row * around + ((column + around) % around)) * 3;
    return add(rings[row]!.at, [offsets[corner]!, offsets[corner + 1]!, offsets[corner + 2]!]);
  };
  rings.forEach((ring, row) => {
    const [before, after] = [Math.max(0, row - 1), Math.min(rings.length - 1, row + 1)];
    for (let column = 0; column < around; column++) {
      const out = outOf(ring, (column / around) * FULL_TURN);
      const slope = cross(sub(placeAt(row, column + 1), placeAt(row, column - 1)), sub(placeAt(after, column), placeAt(before, column)));
      const upright = length(slope) < 1e-12 ? out : normalize(slope);
      normals.set(dot(upright, out) < 0 ? scale(upright, -1) : upright, (row * around + column) * 3);
    }
  });
  return { rings, around, offsets, normals, sinks };
}

export function trianglesOfLimb({ rings, around }: { readonly rings: { readonly length: number }; readonly around: number }): readonly number[] {
  const triangles: number[] = [];
  for (let row = 1; row < rings.length; row++) for (let side = 0; side < around; side++) {
    const [next, above, below] = [(side + 1) % around, row * around, (row - 1) * around];
    triangles.push(below + side, below + next, above + next, below + side, above + next, above + side);
  }
  return triangles;
}

const wholly = (form: LayeredForm): ReturnType<typeof reliefOf> => reliefOf(form, { first: LIMB_SKIN.closest, last: LIMB_SKIN.closest });

export function surfaceOn(line: LimbLine, form: LayeredForm): (share: number, angle: number) => Vec3 {
  const relief = wholly(form);
  const felt: Relief = { whole: 0, lasting: 0 };
  return (share, angle) => {
    const ring = line.ringAt(share);
    return add(ring.at, scale(outOf(ring, angle), reachOf(ring.girth, relief(placeOn(line, ring, angle), felt).whole)));
  };
}

export function skinOn(line: LimbLine, form: LayeredForm): (share: number, angle: number) => SkinSpot {
  const spotAt = surfaceOn(line, form);
  return (share, angle) => {
    const held = Math.min(1, Math.max(0, share));
    const [at, ring, step] = [spotAt(held, angle), line.ringAt(held), Math.min(0.5, LIMB_SKIN.probe / line.metres)];
    const slope = cross(sub(spotAt(held, angle + LIMB_SKIN.probe), spotAt(held, angle - LIMB_SKIN.probe)), sub(spotAt(Math.min(1, held + step), angle), spotAt(Math.max(0, held - step), angle)));
    const out = outOf(ring, angle);
    const normal = length(slope) < 1e-12 ? out : normalize(slope);
    return { at, normal: dot(normal, out) < 0 ? scale(normal, -1) : normal };
  };
}
