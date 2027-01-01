/** @central The form of thin things, such as a leaf or a petal: an outline, a fold along the rib, a bow towards the tip and a ripple at the rim, all of them formulas of the place on the sheet. `sheetOf` lays one of length one for a pixel's width, with as many rows as its bow needs, and whoever grows leaves turns and sizes it. Near the lens a leaf is a bent blade on a stalk; where its bow is too low to be seen it is the two triangles it always was. */
import { normalize, cross, sub, type Vec3 } from '../../math/vec3.ts';
import { cornersPerBow } from './corners-for.ts';

export interface SheetForm {
  readonly like: string;
  readonly widest: number;
  readonly tapers: number;
  readonly folds: number;
  readonly bows: number;
  readonly ripples: { readonly waves: number; readonly stands: number };
  readonly stalk: { readonly long: number; readonly wide: number };
  readonly rows: readonly [least: number, most: number];
}

export interface SheetCorner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly along: number;
  readonly aside: number;
}

export interface Sheet {
  readonly corners: readonly SheetCorner[];
  readonly triangles: readonly number[];
}

export interface SheetAsked {
  readonly slim: number;
  readonly metres: number;
  readonly pixel: number;
  readonly own: number;
}

const FULL_TURN = 2 * Math.PI;
const SHEETS_STRAY = 3;
const SIDES = [-1, 0, 1] as const;

export function outlineAt({ widest, tapers }: SheetForm, share: number): number {
  if (share <= 0 || share >= 1) return 0;
  const warped = share ** (Math.log(0.5) / Math.log(widest));
  return Math.sin(Math.PI * warped) ** tapers;
}

const placeOf = (form: SheetForm, { slim, own }: SheetAsked) => (share: number, side: number): Vec3 => {
  const half = (slim / 2) * outlineAt(form, share);
  const bow = form.bows * (0.5 + own) * share * share;
  const ripple = form.ripples.stands * Math.sin(FULL_TURN * (form.ripples.waves * share + own * 3 + side * 0.17)) * Math.abs(side) * half;
  return [share * (1 - bow * 0.35), side * half * Math.cos(form.folds), Math.abs(side) * half * Math.sin(form.folds) + ripple - bow];
};

function normalOf(at: ReturnType<typeof placeOf>, share: number, side: number): Vec3 {
  const inside = Math.min(0.9, Math.max(0.1, share));
  const normal = normalize(cross(sub(at(inside + 0.05, side), at(inside - 0.05, side)), sub(at(inside, Math.min(1, side + 0.5)), at(inside, Math.max(-1, side - 0.5)))));
  return normal[2] < 0 ? [-normal[0], -normal[1], -normal[2]] : normal;
}

export function sheetOf(form: SheetForm, asked: SheetAsked): Sheet {
  const [least, most] = form.rows;
  const rows = Math.max(least, Math.min(most, Math.round(cornersPerBow(form.bows * asked.metres, asked.pixel * SHEETS_STRAY, 2) / 2)));
  const at = placeOf(form, asked);
  const corner = (share: number, side: number): SheetCorner => ({ at: at(share, side), normal: normalOf(at, share, side), along: share, aside: side });
  const { long, wide } = form.stalk;
  const foot = corner(0, 0);
  const stalk = [-1, 1].map((side): SheetCorner => ({ ...foot, at: [-long, (side * wide) / 2, long * 0.25] }));
  const blade = Array.from({ length: rows }, (_, row) => SIDES.map((side) => corner((row + 0.75) / (rows + 0.5), side))).flat();
  const first = stalk.length + 1;
  const tip = first + blade.length;
  const between = Array.from({ length: rows - 1 }, (_, row) => [0, 1].flatMap((side) => {
    const here = first + row * 3 + side;
    return [here, here + 1, here + 4, here, here + 4, here + 3];
  })).flat();
  return {
    corners: [...stalk, foot, ...blade, corner(1, 0)],
    triangles: [0, 1, 2, 2, first + 1, first, 2, first + 2, first + 1, ...between, tip - 3, tip - 2, tip, tip - 2, tip - 1, tip],
  };
}
