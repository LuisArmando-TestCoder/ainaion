/** @central The garden gate, a torii of the myojin kind: two round pillars that lean in towards each other on stone feet with black collars, a tie beam pinned through them with wedges, a tablet on its strut, and a double lintel that sweeps up at both ends under a dark roof. A twisted straw rope with folded paper streamers hangs across it. */
import type { Vec3 } from '../math/index.ts';
import { gardenPart, ownPaint, type GardenPart } from './garden-part.ts';
import { along, beam, block, lathe, type Strip } from './loft.ts';

export const TORII = {
  footApart: 1.66,
  leanInPerMetre: 0.055,
  pillarHeight: 3.25,
  pillarRadius: 0.15,
  tieHeight: 2.62,
  lintelHeight: 3.2,
  lintelHalf: 2.2,
  roofHalf: 2.6,
  sweepMetres: 0.42,
  sweepPower: 2.4,
  ropeHeight: 2.52,
  ropeSag: 0.17,
  streamers: 4,
} as const;

export const TORII_PAINT = {
  vermilion: [0.6, 0.062, 0.022],
  black: [0.018, 0.016, 0.02],
  stone: [0.3, 0.29, 0.28],
  straw: [0.62, 0.46, 0.2],
  paper: [0.9, 0.89, 0.85],
  gold: [0.75, 0.48, 0.12],
} as const;

const T = TORII;
const sweep = (z: number): number => T.sweepMetres * (Math.abs(z) / T.roofHalf) ** T.sweepPower;
const inside = (height: number): number => T.footApart - T.leanInPerMetre * height;
const vermilion = ownPaint(TORII_PAINT.vermilion, 0.9, 'accent');
const black = ownPaint(TORII_PAINT.black, 0.9);
const stone = ownPaint(TORII_PAINT.stone, 0.7);

function pillar(side: 1 | -1): readonly GardenPart[] {
  const foot: Vec3 = [0, 0, side * T.footApart];
  const lean = [0, -side * T.leanInPerMetre] as const;
  const r = T.pillarRadius;
  const wedge = (x: 1 | -1): GardenPart => gardenPart(block([0.035, 0.03, 0.17], [x * 0.03, T.tieHeight + 0.13, side * inside(T.tieHeight)]), black, { faceted: true });
  return [
    gardenPart(lathe([[-0.5, 0.3], [0, 0.3], [0.05, 0.29], [0.1, 0.24], [0.12, 0.2]], 20, foot, lean), stone),
    gardenPart(lathe([[0.08, r * 1.24], [0.38, r * 1.2], [0.41, r * 1.12], [0.42, r]], 20, foot, lean), black, { matter: 'painted post' }),
    gardenPart(lathe([[0.3, r], [1.2, r * 0.98], [2.2, r * 0.9], [T.pillarHeight - 0.08, r * 0.82]], 20, foot, lean), vermilion, { matter: 'painted post' }),
    gardenPart(lathe([[T.pillarHeight - 0.16, r * 0.9], [T.pillarHeight - 0.13, r * 1.25], [T.pillarHeight - 0.07, r * 1.32], [T.pillarHeight - 0.02, r * 1.25]], 20, foot, lean), vermilion, { matter: 'painted post' }),
    wedge(1),
  ];
}

const ropeHalf = inside(T.ropeHeight) - T.pillarRadius * 0.7;
const ropeAt = (z: number): number => T.ropeHeight - T.ropeSag * (1 - (z / ropeHalf) ** 2);

function rope(): GardenPart {
  const steps = 44;
  const strips = Array.from({ length: steps + 1 }, (_, index): Strip => {
    const share = (index / steps) * 2 - 1;
    const z = share * ropeHalf;
    return { at: [0, ropeAt(z), z], wide: 0.03 + 0.045 * (1 - share * share), twist: index * 0.42 };
  });
  return gardenPart(along(strips, 12), ownPaint(TORII_PAINT.straw, 0.9, 'light'));
}

function streamer(index: number): GardenPart {
  const z = ((index + 0.5) / T.streamers - 0.5) * 2 * ropeHalf * 0.86;
  const top = ropeAt(z) - 0.05;
  const folds = [0, 0.045, -0.01, 0.055, 0];
  const rings = folds.flatMap((aside, fold) => [0, 1].map((end) => ({ at: [0.012 * (fold % 2), top - (fold + end * 0.96) * 0.068, z + aside + end * 0.022] as Vec3, wide: [0, 0, 0.042] as Vec3, tall: [0.004, 0, 0] as Vec3, square: 1 })));
  return gardenPart({ rings, sides: 8 }, ownPaint(TORII_PAINT.paper, 0.95, 'light'), { faceted: true });
}

export const TORII_PARTS: readonly GardenPart[] = [
  ...pillar(-1),
  ...pillar(1),
  gardenPart(beam(inside(T.tieHeight) + 0.42, 0.06, 0.1, () => T.tieHeight, 2), vermilion, { faceted: true, matter: 'painted beam' }),
  gardenPart(beam(T.lintelHalf, 0.12, 0.085, (z) => T.lintelHeight + sweep(z), 18, 0.5), vermilion, { faceted: true, matter: 'painted beam' }),
  gardenPart(beam(T.lintelHalf + 0.16, 0.16, 0.085, (z) => T.lintelHeight + 0.17 + sweep(z), 18, 0.9), vermilion, { faceted: true, matter: 'painted beam' }),
  gardenPart(beam(T.roofHalf, 0.25, 0.032, (z) => T.lintelHeight + 0.285 + sweep(z), 22, 1.6), black, { faceted: true, matter: 'painted beam' }),
  gardenPart(beam(T.roofHalf - 0.05, 0.11, 0.03, (z) => T.lintelHeight + 0.345 + sweep(z), 22, 1.6), black, { faceted: true, matter: 'painted beam' }),
  gardenPart(block([0.05, 0.21, 0.08], [0, T.tieHeight + 0.29, 0]), vermilion, { faceted: true, matter: 'painted post' }),
  gardenPart(block([0.075, 0.21, 0.16], [0, T.tieHeight + 0.3, 0]), ownPaint(TORII_PAINT.gold, 0.9, 'accent'), { faceted: true }),
  gardenPart(block([0.082, 0.175, 0.125], [0, T.tieHeight + 0.3, 0]), black, { faceted: true }),
  rope(),
  ...Array.from({ length: T.streamers }, (_, index) => streamer(index)),
];
