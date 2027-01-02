/** @central How a block of furniture is given its shape. What is sawn, cast or cut has its edges broken, what is stuffed swells, what hangs on a wall in a frame gets that frame, and a pattern that needs a flat face, such as a page or a carpet, keeps its plain block. The blocks themselves stay what the body meets and what throws a shade. */
import { type Cushion, cushionFaces, easedFaces, type SettlingCorner, thinnestOf } from '../../mappings/geometry/index.ts';
import { dot, sub, type Vec3 } from '../../math/vec3.ts';
import type { Block } from '../../world/burrow/index.ts';
import type { HotelFinish, HotelPaint, Solid } from '../../world/hotel/index.ts';
import { diceAt, type Emit, type Face, facesSeen, grained, grainOf } from './hotel-corners.ts';
import { dressFace, type Dressing, framedFaces } from './hotel-joinery.ts';

export const HOTEL_SOLIDS = {
  eased: { round: 0.006, share: 0.2, least: 0.012 },
  cushion: { round: 0.055, share: 0.34, swells: 0.16, most: 0.03, least: 0.05 },
  sharp: 0.02,
} as const;

const EASED: ReadonlySet<HotelFinish> = new Set<HotelPaint>(['wood', 'darkwood', 'wainscot', 'marble', 'carved', 'slate', 'brass', 'gilt', 'lacquer', 'pottery', 'mosaic']);
const STUFFED: ReadonlySet<HotelFinish> = new Set<HotelPaint>(['velvet', 'plush', 'quilt', 'linen', 'silk']);

export const HELD: ReadonlySet<HotelFinish> = new Set<HotelFinish>(['books', 'bottles']);

const towards = (at: Vec3, normal: Vec3, middle: Vec3): number => dot(sub(middle, at), normal);
const thinnestAxis = ({ low, high }: Block): 0 | 1 | 2 => ([0, 1, 2] as const).reduce((least, axis) => (high[axis] - low[axis] < high[least] - low[least] ? axis : least));

const cushionOf = (thin: number): Cushion => {
  const { round, share, swells, most } = HOTEL_SOLIDS.cushion;
  return { round: Math.min(round, thin * share), swells: Math.min(most, thin * swells) };
};

type SolidDressing = Omit<Dressing, 'isCell' | 'hasCoffers' | 'floor' | 'ceiling'>;

export const flatFace = (face: Face, solid: Solid, dressing: SolidDressing, emit: Emit): void => dressFace(face, solid.paint, { ...dressing, floor: solid.low[1], ceiling: solid.high[1], isCell: false, hasCoffers: false }, grainOf(solid), emit);

export function solidFaces(air: Block, solid: Solid, dressing: SolidDressing, emit: Emit): void {
  const { paint, framed } = solid;
  const thin = thinnestOf(solid);
  const dice = grained(diceAt(solid.low), grainOf(solid));
  const lay = (corners: readonly SettlingCorner[]): void => emit(corners.map(({ at }) => at), corners.map(({ normal }) => normal), paint as HotelPaint, dice, corners);
  const isSeen = ({ axis, sign }: { readonly axis: 0 | 1 | 2; readonly sign: number }): boolean => (sign < 0 ? solid.low[axis] - HOTEL_SOLIDS.sharp > air.low[axis] : solid.high[axis] + HOTEL_SOLIDS.sharp < air.high[axis]);
  if (framed !== undefined) {
    const faces = facesSeen(air, solid).filter(({ normal }) => Math.abs(normal[thinnestAxis(solid)]) > 0.5);
    const front = faces.reduce((best, face) => (towards(face.corners[0], face.normal, dressing.middle) > towards(best.corners[0], best.normal, dressing.middle) ? face : best));
    if (thin > HOTEL_SOLIDS.sharp) for (const { corners, normal } of facesSeen(air, solid)) if (dot(normal, front.normal) < 0.5) emit(corners, normal, framed, dice);
    framedFaces(front, framed, paint === 'picture' ? 'canvas' : (paint as HotelPaint), emit);
  } else if (STUFFED.has(paint) && thin >= HOTEL_SOLIDS.cushion.least) cushionFaces(solid, cushionOf(thin), lay, isSeen, dressing.fineness);
  else if (dressing.fineness === 'near' && EASED.has(paint) && thin >= HOTEL_SOLIDS.eased.least) easedFaces(solid, Math.min(HOTEL_SOLIDS.eased.round, thin * HOTEL_SOLIDS.eased.share), lay, isSeen);
  else for (const face of facesSeen(air, solid).filter(({ normal }) => !HELD.has(paint) || Math.abs(normal[thinnestAxis(solid)]) > 0.5)) flatFace(face, solid, dressing, emit);
}
