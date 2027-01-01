/** @central The stem or bough of a tree that is built as a loft (loft.ts): a limb of layered geometry, laid once for eyes near by, whose relief each ring carries with it. `coarseLoft` lays it plainer for afar, as it does every loft. What stands in the ground runs on under its foot by `sunk` metres, so its flare lies on the ground and no slope shows where it ends. */
import { PLACELESS, type Place } from '../mappings/places/index.ts';
import { formIn, limbLine, layLimb, pixelFrom, WOOD_FORMS, type WoodForm } from '../mappings/geometry/index.ts';
import { add, length, scale, type Vec3 } from '../math/vec3.ts';
import type { Loft, Ring } from './loft.ts';

export const LIMB_LOFT = { closest: 1.5, until: 26, most: { around: 13, along: 26 }, least: 1e-4 } as const;

export interface LoftedLimb {
  readonly points: readonly Vec3[];
  readonly girths: readonly number[];
  readonly form: WoodForm;
  readonly own: number;
  readonly sunk?: number;
  readonly place?: Place;
}

export function limbLoft({ points, girths, form, own, sunk = 0, place = PLACELESS }: LoftedLimb): Loft {
  const bends = points.map((_, index) => index / (points.length - 1));
  const { rings, around, offsets } = layLimb(limbLine({ points, girths }, own), { form: formIn(WOOD_FORMS[form], place), seen: { first: pixelFrom(LIMB_LOFT.closest), last: pixelFrom(LIMB_LOFT.until) }, bends, most: LIMB_LOFT.most });
  const laid = rings.map(({ at, across, over, girth }, row): Ring => {
    const stout = Math.max(girth, LIMB_LOFT.least);
    const reliefAt = (_: unknown, side: number): number => {
      const corner = (row * around + side) * 3;
      return length([offsets[corner]!, offsets[corner + 1]!, offsets[corner + 2]!]) / stout;
    };
    return { at, wide: scale(across, stout), tall: scale(over, stout), relief: Array.from({ length: around }, reliefAt) };
  });
  const [foot, tip] = [laid[0]!, laid[laid.length - 1]!];
  const shut = (ring: Ring): Ring => ({ at: ring.at, wide: [0, 0, 0], tall: [0, 0, 0] });
  const under: Ring = { ...foot, at: add(foot.at, scale(rings[0]!.heading, -sunk)) };
  return { rings: [shut(under), ...(sunk > 0 ? [under] : []), ...laid, shut(tip)], sides: around };
}
