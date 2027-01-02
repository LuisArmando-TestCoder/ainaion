/** @central What the things of a lantern room are made of. A thing is a short list of parts in its own frame, x ahead, y up and z aside, in metres: a part is turned on a lathe, sawn and eased, woven of laths, bent from a rod or raised from a face. That one list is all there is: the mesh lays it, `bodyOf` makes of it what hands and feet meet, and `surface` says where a thing can be put down on it, so no lamp is drawn where it cannot be touched. A new thing is a new list. */
import { boxOf, bounded, type LayeredBody, type Outline, postOf, together, turnedOf } from '../../mappings/collision/index.ts';
import { fitsThrough, type LatticeForm } from '../../mappings/geometry/index.ts';
import { FIRE_KINDS } from '../../mappings/fire/index.ts';
import type { Vec3 } from '../../math/vec3.ts';

export const LANTERN_PAINTS = ['brass', 'timber', 'lava', 'pile', 'cassette', 'plastic', 'pottery', 'iron', 'paper', 'ember', 'wax', 'lens', 'tin', 'glass', 'lattice'] as const;
export type LanternPaint = (typeof LANTERN_PAINTS)[number];

export const LANTERN_THINGS = ['rug', 'low table', 'lava lamp', 'oil lamp', 'lattice screen', 'lattice lantern', 'cassette', 'ashtray', 'incense holder', 'laser projector'] as const;
export type LanternThing = (typeof LANTERN_THINGS)[number];

export interface TurnedPart {
  readonly made: 'turned';
  readonly paint: LanternPaint;
  readonly outline: Outline;
  readonly curves?: boolean;
  readonly lies?: { readonly at: Vec3; readonly along: 'ahead' };
}

export interface SawnPart {
  readonly made: 'sawn';
  readonly paint: LanternPaint;
  readonly low: Vec3;
  readonly high: Vec3;
  readonly round: number;
}

export interface WovenPart {
  readonly made: 'woven';
  readonly paint: LanternPaint;
  readonly form: LatticeForm;
  readonly middle: Vec3;
  readonly half: readonly [across: number, up: number];
  readonly faces: 'ahead' | 'aside' | 'up';
}

export interface BentPart {
  readonly made: 'bent';
  readonly paint: LanternPaint;
  readonly points: readonly Vec3[];
  readonly girth: number;
}

export interface RaisedPart {
  readonly made: 'raised';
  readonly paint: LanternPaint;
  readonly outline: readonly Vec3[];
  readonly out: Vec3;
  readonly rise: number;
  readonly bevel: number;
}

export type ThingPart = TurnedPart | SawnPart | WovenPart | BentPart | RaisedPart;

export interface ThingForm {
  readonly parts: readonly ThingPart[];
  readonly wide: number;
  readonly tall: number;
  readonly surface?: { readonly up: number; readonly half: number };
}

export const SCREEN_LATTICE = { pitch: 0.125, lath: 0.027, deep: 0.022, turned: Math.PI / 4 } as const satisfies LatticeForm;
export const LANTERN_LATTICE = { pitch: 0.046, lath: 0.012, deep: 0.01, turned: Math.PI / 4 } as const satisfies LatticeForm;
export const SCREEN_SIZE = { half: [0.64, 0.93], up: 1.03, post: 0.045 } as const;
export const CAGE = { half: 0.12, up: 0.15, post: 0.011, flame: 0.13 } as const;
export const LAVA_GLASS = { from: 0.105, belly: 0.215, to: 0.42, radii: [0.049, 0.068, 0.034] } as const;
export const OIL_FLAME = { low: 0.212, tall: FIRE_KINDS.lamp.tall, half: FIRE_KINDS.lamp.wide } as const;
export const CASSETTE = { long: 0.1004, wide: 0.0638, thick: 0.0088, foot: 0.0016 } as const;
export const BURNING_TIPS = { ashtray: [-0.092, 0.041, 0.012], 'incense holder': [0.05, 0.236, 0] } as const satisfies Partial<Record<LanternThing, Vec3>>;
const PROJECTOR_LENS = 0.075;

const [halfWide, halfTall] = SCREEN_SIZE.half;
const { post, up: screenUp } = SCREEN_SIZE;

const beam = (paint: LanternPaint, low: Vec3, high: Vec3, round = 0.004): SawnPart => ({ made: 'sawn', paint, low, high, round });
const screenPosts = [-1, 1].map((side): SawnPart => {
  const [near, far] = [side * halfWide, side * (halfWide + post)].toSorted((one, other) => one - other);
  return beam('timber', [-post / 2, -0.14, near!], [post / 2, screenUp + halfTall + post, far!], 0.005);
});
const screenRails = [screenUp - halfTall - post, screenUp + halfTall].map((low) => beam('timber', [-post * 0.42, low, -halfWide], [post * 0.42, low + post, halfWide], 0.005));
const screenFeet = [-1, 1].map((side) => beam('timber', [-0.17, -0.05, side * (halfWide + post / 2) - 0.03], [0.17, 0.035, side * (halfWide + post / 2) + 0.03], 0.006));

const { half: cageHalf, up: cageUp, post: cagePost } = CAGE;
const cagePosts = [-1, 1].flatMap((x) => [-1, 1].map((z) => beam('iron', [x * cageHalf - cagePost / 2, 0, z * cageHalf - cagePost / 2], [x * cageHalf + cagePost / 2, cageUp + cageHalf, z * cageHalf + cagePost / 2], 0.002)));
const cageRims = [cageUp - cageHalf, cageUp + cageHalf].flatMap((up) => [-1, 1].flatMap((side) => [
  beam('iron', [-cageHalf, up - cagePost / 2, side * cageHalf - cagePost / 2], [cageHalf, up + cagePost / 2, side * cageHalf + cagePost / 2], 0.002),
  beam('iron', [side * cageHalf - cagePost / 2, up - cagePost / 2, -cageHalf], [side * cageHalf + cagePost / 2, up + cagePost / 2, cageHalf], 0.002),
]));
const cageSide = (middle: Vec3, faces: WovenPart['faces']): WovenPart => ({ made: 'woven', paint: 'iron', form: LANTERN_LATTICE, middle, half: [cageHalf, cageHalf], faces });

const arc = (middle: Vec3, radius: number, from: number, to: number, steps: number): readonly Vec3[] => Array.from({ length: steps + 1 }, (_, step): Vec3 => {
  const turn = from + ((to - from) * step) / steps;
  return [middle[0] + radius * Math.cos(turn), middle[1] + radius * Math.sin(turn), middle[2]];
});

const { long, wide, thick, foot } = CASSETTE;
const footOutline = (up: number): readonly Vec3[] => ([[wide / 2 - 0.0005, 0.034], [wide / 2 - 0.016, 0.029], [wide / 2 - 0.016, -0.029], [wide / 2 - 0.0005, -0.034]] as const).map(([ahead, aside]): Vec3 => [ahead, up, aside]);
const [glassLow, glassBelly, glassTop] = LAVA_GLASS.radii;

export const THING_FORMS: Readonly<Record<Exclude<LanternThing, 'rug'>, ThingForm>> = {
  'low table': {
    wide: 0.29, tall: 0.45, surface: { up: 0.436, half: 0.25 },
    parts: [
      { made: 'turned', paint: 'timber', curves: true, outline: [[0.001, -0.09], [0.175, -0.09], [0.175, 0.015], [0.15, 0.04], [0.06, 0.075], [0.034, 0.13], [0.062, 0.215], [0.036, 0.31], [0.05, 0.375], [0.13, 0.41], [0.001, 0.413]] },
      { made: 'turned', paint: 'brass', outline: [[0.001, 0.41], [0.235, 0.413], [0.272, 0.428], [0.288, 0.452], [0.281, 0.455], [0.262, 0.44], [0.24, 0.436], [0.001, 0.436]] },
    ],
  },
  'lava lamp': {
    wide: 0.072, tall: 0.51,
    parts: [
      { made: 'turned', paint: 'brass', curves: true, outline: [[0.001, 0], [0.07, 0], [0.072, 0.012], [0.052, 0.05], [0.042, 0.085], [glassLow + 0.002, LAVA_GLASS.from + 0.003], [0.001, LAVA_GLASS.from + 0.003]] },
      { made: 'turned', paint: 'lava', curves: true, outline: [[glassLow, LAVA_GLASS.from], [0.061, 0.155], [glassBelly, LAVA_GLASS.belly], [0.056, 0.3], [glassTop, LAVA_GLASS.to]] },
      { made: 'turned', paint: 'brass', outline: [[0.001, LAVA_GLASS.to - 0.004], [glassTop + 0.002, LAVA_GLASS.to - 0.004], [0.03, 0.455], [0.019, 0.502], [0.012, 0.51], [0.001, 0.511]] },
    ],
  },
  'oil lamp': {
    wide: 0.075, tall: 0.42,
    parts: [
      { made: 'turned', paint: 'brass', curves: true, outline: [[0.001, 0], [0.066, 0], [0.068, 0.009], [0.034, 0.026], [0.021, 0.052], [0.048, 0.076], [0.071, 0.106], [0.06, 0.136], [0.03, 0.152], [0.027, 0.166], [0.001, 0.167]] },
      { made: 'turned', paint: 'brass', outline: [[0.02, 0.164], [0.041, 0.168], [0.042, 0.186], [0.037, 0.188], [0.03, 0.178], [0.001, 0.178]] },
      { made: 'bent', paint: 'brass', girth: 0.0036, points: arc([-0.083, 0.1, 0], 0.029, -2.2, 2.2, 9) },
      { made: 'bent', paint: 'brass', girth: 0.0022, points: [[0, 0.16, 0.02], [0, 0.16, 0.05]] },
      { made: 'turned', paint: 'brass', lies: { at: [0, 0.16, 0.05], along: 'ahead' }, outline: [[0.001, -0.002], [0.0095, -0.002], [0.0095, 0.002], [0.001, 0.002]] },
      { made: 'turned', paint: 'tin', lies: { at: [-0.062, 0.25, 0], along: 'ahead' }, outline: [[0.001, 0], [0.04, 0.003], [0.07, 0.012], [0.078, 0.018], [0.08, 0.016], [0.07, 0.009], [0.04, 0], [0.001, -0.003]] },
      { made: 'bent', paint: 'tin', girth: 0.002, points: [[-0.04, 0.178, 0], [-0.06, 0.19, 0], [-0.065, 0.25, 0]] },
      { made: 'turned', paint: 'glass', curves: true, outline: [[0.035, 0.184], [0.049, 0.226], [0.043, 0.268], [0.027, 0.325], [0.024, 0.42]] },
    ],
  },
  'lattice screen': {
    wide: halfWide + post, tall: screenUp + halfTall + post, surface: { up: screenUp + halfTall + post, half: 0.05 },
    parts: [...screenPosts, ...screenRails, ...screenFeet, { made: 'woven', paint: 'timber', form: SCREEN_LATTICE, middle: [0, screenUp, 0], half: SCREEN_SIZE.half, faces: 'ahead' }],
  },
  'lattice lantern': {
    wide: 0.17, tall: 0.37,
    parts: [
      ...cagePosts, ...cageRims,
      cageSide([cageHalf, cageUp, 0], 'ahead'), cageSide([-cageHalf, cageUp, 0], 'ahead'), cageSide([0, cageUp, cageHalf], 'aside'), cageSide([0, cageUp, -cageHalf], 'aside'), cageSide([0, cageUp + cageHalf, 0], 'up'),
      { made: 'turned', paint: 'iron', outline: [[0.001, 0.022], [0.075, 0.022], [0.08, 0.034], [0.001, 0.034]] },
      { made: 'turned', paint: 'wax', outline: [[0.001, 0.034], [0.026, 0.034], [0.026, 0.095], [0.02, 0.1], [0.001, 0.097]] },
      { made: 'bent', paint: 'iron', girth: 0.003, points: arc([0, cageUp + cageHalf, 0], 0.085, 0, Math.PI, 10) },
    ],
  },
  cassette: {
    wide: 0.06, tall: thick + foot, surface: { up: thick + foot, half: 0.03 },
    parts: [
      { made: 'sawn', paint: 'cassette', low: [-wide / 2, foot, -long / 2], high: [wide / 2, thick + foot, long / 2], round: 0.0011 },
      { made: 'raised', paint: 'plastic', outline: footOutline(thick + foot), out: [0, 1, 0], rise: foot, bevel: 0.0005 },
      { made: 'raised', paint: 'plastic', outline: footOutline(foot), out: [0, -1, 0], rise: foot, bevel: 0.0005 },
    ],
  },
  ashtray: {
    wide: 0.07, tall: 0.045,
    parts: [
      { made: 'turned', paint: 'pottery', curves: true, outline: [[0.001, 0], [0.048, 0], [0.063, 0.01], [0.07, 0.03], [0.066, 0.034], [0.058, 0.026], [0.05, 0.012], [0.001, 0.009]] },
      { made: 'bent', paint: 'paper', girth: 0.004, points: [[-0.01, 0.022, 0.012], [-0.05, 0.03, 0.012], [-0.088, 0.04, 0.012]] },
      { made: 'bent', paint: 'ember', girth: 0.0039, points: [[-0.088, 0.04, 0.012], BURNING_TIPS.ashtray] },
    ],
  },
  'incense holder': {
    wide: 0.035, tall: 0.236,
    parts: [
      { made: 'turned', paint: 'brass', curves: true, outline: [[0.001, 0], [0.033, 0], [0.034, 0.006], [0.014, 0.012], [0.013, 0.024], [0.006, 0.03], [0.001, 0.03]] },
      { made: 'bent', paint: 'timber', girth: 0.0013, points: [[0, 0.02, 0], [0.024, 0.13, 0], [0.049, 0.231, 0]] },
      { made: 'bent', paint: 'ember', girth: 0.0015, points: [[0.049, 0.231, 0], BURNING_TIPS['incense holder']] },
    ],
  },
  'laser projector': {
    wide: 0.09, tall: 0.08,
    parts: [
      beam('iron', [-0.075, 0.008, -0.05], [0.06, 0.078, 0.05], 0.004),
      ...Array.from({ length: 5 }, (_, fin) => beam('iron', [-0.065 + fin * 0.024, 0.076, -0.044], [-0.059 + fin * 0.024, 0.084, 0.044], 0.001)),
      { made: 'turned', paint: 'iron', lies: { at: [0.058, 0.045, 0], along: 'ahead' }, outline: [[0.001, 0], [0.024, 0], [0.024, 0.016], [0.018, 0.016], [0.016, 0.006], [0.001, 0.006]] },
      { made: 'turned', paint: 'lens', lies: { at: [0.063, 0.045, 0], along: 'ahead' }, outline: [[0.016, 0.001], [0.012, 0.006], [0.001, 0.009]] },
      beam('iron', [-0.02, -0.004, -0.02], [0.02, 0.012, 0.02], 0.002),
    ],
  },
};
export const BEAM_LEAVES_AT: Vec3 = [PROJECTOR_LENS, 0.045, 0];

const swapped = ([x, y, z]: Vec3): Vec3 => [y, x, z];
const reswung = (body: LayeredBody, middle: Vec3, back: (at: Vec3) => Vec3): LayeredBody => bounded(middle, body.reach, (at, within) => body.outside(back(at), within));

const onFace = (faces: WovenPart['faces'], [x, y, z]: Vec3): Vec3 => (faces === 'ahead' ? [z, y, x] : faces === 'aside' ? [x, y, z] : [x, z, y]);

function wovenBody({ form, middle, half, faces }: WovenPart): LayeredBody {
  const slab = boxOf([0, 0, 0], [half[0], half[1], form.deep / 2]);
  return bounded(middle, slab.reach, (at, within) => {
    const [across, up, out] = onFace(faces, [at[0] - middle[0], at[1] - middle[1], at[2] - middle[2]]);
    const toSlab = slab.outside([across, up, out], within);
    const clears = form.pitch / 2 - form.lath / 2;
    return fitsThrough(form, [across, up]) ? Math.max(toSlab, Math.min(...[0, 1].map((family) => {
      const turn = form.turned + (family * Math.PI) / 2;
      const aside = (up * Math.cos(turn) - across * Math.sin(turn)) / form.pitch;
      return Math.min(clears, Math.abs(aside - Math.round(aside)) * form.pitch - form.lath / 2);
    }))) : toSlab;
  });
}

function bodyOfPart(part: ThingPart): LayeredBody {
  if (part.made === 'sawn') {
    const { low, high, round } = part;
    return boxOf([(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2], [(high[0] - low[0]) / 2, (high[1] - low[1]) / 2, (high[2] - low[2]) / 2], round);
  }
  if (part.made === 'woven') return wovenBody(part);
  if (part.made === 'bent') return together(part.points.slice(1).map((point, nth) => postOf(part.points[nth]!, point, part.girth)));
  if (part.made === 'raised') {
    const spans = [0, 1, 2].map((axis) => part.outline.map((corner) => corner[axis]!)).map((values) => [Math.min(...values), Math.max(...values)] as const);
    const middle = spans.map(([least, most], axis) => (least + most) / 2 + (part.out[axis]! * part.rise) / 2) as unknown as Vec3;
    return boxOf(middle, spans.map(([least, most], axis) => (most - least) / 2 + Math.abs(part.out[axis]! * part.rise) / 2) as unknown as Vec3);
  }
  const body = turnedOf(part.outline);
  const { lies } = part;
  if (!lies) return body;
  const [x, y, z] = swapped(body.middle);
  return reswung(body, [x + lies.at[0], y + lies.at[1], z + lies.at[2]], (at) => swapped([at[0] - lies.at[0], at[1] - lies.at[1], at[2] - lies.at[2]]));
}

export const bodyOf = ({ parts }: ThingForm): LayeredBody => together(parts.map(bodyOfPart));
export const laidOnFace = onFace;
export const laidAhead = swapped;
