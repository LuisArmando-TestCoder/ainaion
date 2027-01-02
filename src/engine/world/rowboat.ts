/** @central The rowing boat in metres: z runs from stern to bow, x to port and y up from the waterline. The hull is one curved surface given by its stations; seats, floor, rails and oars are lofts. The floor lies above the waterline all along, so no water is ever seen inside. Shape, paints, oar lengths and where the rower sits are decided here, and the mesh, the physics and the pose all read them. */
import type { Vec3 } from '../math/vec3.ts';
import { along, block, lathe, type Loft } from './loft.ts';

export const ROWBOAT = {
  stern: -1.85,
  bow: 2.15,
  halfBeam: 0.7,
  transomHalfBeam: 0.5,
  draft: 0.17,
  strakes: 7,
  plank: 0.013,
  floorAbove: 0.075,
  floorRises: 0.075,
  thwartTop: 0.24,
  rowerAt: 0.12,
  stretcherAt: -0.62,
} as const;

export const OAR = {
  lockAcross: 0.74,
  lockHeight: 0.5,
  lockAlong: -0.2,
  inboard: 0.68,
  grip: 0.6,
  handle: 0.018,
  outboard: 1.95,
  bladeFrom: 1.3,
  bladeCentre: 1.65,
  bladeHalfWide: 0.085,
  shaft: 0.021,
} as const;

export const BOAT_PAINTS = {
  hull: { color: [0.02, 0.105, 0.125], gloss: 0.5, grain: 0.12 },
  sheer: { color: [0.62, 0.5, 0.31], gloss: 0.55, grain: 0.3 },
  oak: { color: [0.34, 0.15, 0.052], gloss: 0.6, grain: 0.75 },
  cedar: { color: [0.42, 0.2, 0.08], gloss: 0.25, grain: 0.8 },
  floor: { color: [0.29, 0.165, 0.082], gloss: 0.08, grain: 0.9 },
  spruce: { color: [0.56, 0.35, 0.155], gloss: 0.5, grain: 0.55 },
  blade: { color: [0.62, 0.5, 0.31], gloss: 0.45, grain: 0.25 },
  bronze: { color: [0.33, 0.17, 0.05], gloss: 1, grain: 0 },
  spout: { color: [0.33, 0.17, 0.05], gloss: 1, grain: 0 },
  lodestone: { color: [0.045, 0.05, 0.062], gloss: 0.8, grain: 0 },
} as const satisfies Record<string, { readonly color: Vec3; readonly gloss: number; readonly grain: number }>;

export type BoatPaint = keyof typeof BOAT_PAINTS;

export interface SeatBoard {
  readonly middle: Vec3;
  readonly half: Vec3;
  readonly up: Vec3;
  readonly along?: Vec3;
}

export interface BoatPart {
  readonly paint: BoatPaint;
  readonly shape: Loft;
  readonly board?: SeatBoard;
  readonly worn?: number;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const eased = (value: number): number => clamp01(value) ** 2 * (3 - 2 * clamp01(value));
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;

const WIDEST_AT = -0.15;

export function halfBeamAt(z: number): number {
  const { stern, bow, halfBeam, transomHalfBeam } = ROWBOAT;
  if (z < WIDEST_AT) return mixed(halfBeam, transomHalfBeam, ((WIDEST_AT - z) / (WIDEST_AT - stern)) ** 2);
  return Math.max(0.018, halfBeam * (1 - ((z - WIDEST_AT) / (bow - WIDEST_AT)) ** 2.3));
}

export function sheerAt(z: number): number {
  return z > 0 ? 0.42 + 0.26 * (z / ROWBOAT.bow) ** 2 : 0.42 + 0.1 * (z / ROWBOAT.stern) ** 2;
}

export function keelAt(z: number): number {
  const rocker = -ROWBOAT.draft + 0.09 * clamp01(-z / -ROWBOAT.stern) ** 2;
  const stem = clamp01((z - 1.35) / (ROWBOAT.bow - 1.35));
  return rocker + 0.42 * stem ** 2.4 + (z > 0 ? 0.03 * (z / ROWBOAT.bow) ** 2 : 0);
}

export function floorboardAt(z: number): number {
  return ROWBOAT.floorAbove + ROWBOAT.floorRises * (z / 1.4) ** 2;
}

export function sectionPoint(z: number, up: number): readonly [x: number, y: number] {
  const angle = (clamp01(up) * Math.PI) / 2;
  const fine = eased((z - 0.5) / 1.5);
  const across = halfBeamAt(z) * Math.sin(angle) ** mixed(0.8, 1.25, fine);
  return [across, keelAt(z) + (sheerAt(z) - keelAt(z)) * (1 - Math.cos(angle)) ** mixed(1.12, 0.9, fine)];
}

export function insideAt(z: number, height: number): number {
  let [low, high] = [0, 1];
  for (let halving = 0; halving < 24; halving++) {
    const middle = (low + high) / 2;
    if (sectionPoint(z, middle)[1] < height) low = middle;
    else high = middle;
  }
  return Math.max(0.005, sectionPoint(z, low)[0] - ROWBOAT.plank * 1.6);
}

const span = (from: number, to: number, steps: number): number[] => Array.from({ length: steps + 1 }, (_, step) => mixed(from, to, step / steps));
const BOTH = [1, -1] as const;

const rail = (side: number): Loft => along(span(ROWBOAT.stern, ROWBOAT.bow - 0.03, 22).map((z) => ({ at: [side * (halfBeamAt(z) + 0.004), sheerAt(z) + 0.004, z], wide: 0.026, tall: 0.017, square: 0.7 })), 8);
const inwale = (side: number): Loft => along(span(-1.7, 1.75, 16).map((z) => ({ at: [side * Math.max(0.03, halfBeamAt(z) - 0.034), sheerAt(z) - 0.012, z], wide: 0.013, tall: 0.016, square: 0.8 })), 6);

const boardAcross = (board: SeatBoard, square: number, worn: number): BoatPart => {
  const [deep, thick, reach] = board.half;
  const [, y, z] = board.middle;
  return { paint: 'oak', worn, board, shape: along(span(-reach, reach, 2).map((x) => ({ at: [x, y, z], wide: deep, tall: thick, square })), 8, board.up) };
};

const thwart = (z: number, deep: number, height: number): BoatPart => {
  const reach = Math.min(insideAt(z - deep, height), insideAt(z + deep, height));
  return boardAcross({ middle: [0, height - 0.014, z], half: [deep, 0.014, reach], up: [0, 1, 0] }, 0.94, 0.75);
};

const rib = (z: number): Loft => along(span(-0.94, 0.94, 12).map((up) => {
  const [x, y] = sectionPoint(z, Math.abs(up));
  const inset = ROWBOAT.plank * 1.5;
  return { at: [Math.sign(up) * Math.max(0, x - inset), y + inset * (1 - Math.abs(up)), z], wide: 0.013, tall: 0.008, square: 0.6 };
}), 5, [0, 0, 1]);

const board = (x: number, halfWide: number): Loft => along(span(-1.5, 1.42, 8).map((z) => {
  const room = insideAt(z, floorboardAt(z));
  const share = Math.min(1, room / 0.5);
  return { at: [x * share, floorboardAt(z) - 0.008, z], wide: halfWide * share, tall: 0.008, square: 0.9 };
}), 6);

const underFloor: Loft = along(span(-1.62, 1.62, 14).map((z) => ({ at: [0, floorboardAt(z) - 0.026, z], wide: insideAt(z, floorboardAt(z) - 0.026) + 0.014, tall: 0.006, square: 1 })), 8);

const stem: Loft = along(span(0, 1, 9).map((up) => {
  const z = mixed(1.5, ROWBOAT.bow, Math.min(1, up * 1.25));
  const y = up < 0.8 ? keelAt(z) - 0.012 : mixed(keelAt(ROWBOAT.bow) - 0.012, sheerAt(ROWBOAT.bow) + 0.07, (up - 0.8) / 0.2);
  return { at: [0, y, z + 0.012], wide: 0.021, tall: 0.026, square: 0.6 };
}), 8, [0, 0.8, 0.6]);

const keel: Loft = along(span(ROWBOAT.stern, 1.55, 14).map((z) => ({ at: [0, keelAt(z) - 0.02, z], wide: 0.017, tall: 0.03, square: 0.9 })), 8);

const transom: Loft = {
  sides: 24,
  rings: [0, 0.022].map((forward) => ({ at: [0, 0, ROWBOAT.stern + forward], wide: [1, 0, 0], tall: [0, 1, 0] })),
};

const lock = (side: number): readonly Loft[] => {
  const foot: Vec3 = [side * OAR.lockAcross, sheerAt(OAR.lockAlong), OAR.lockAlong];
  const horn = (z: number): Loft => lathe([[0, 0.007], [0.05, 0.0065], [0.062, 0.003]], 8, [foot[0], OAR.lockHeight - 0.018, foot[2] + z * 0.031]);
  return [lathe([[-0.01, 0.034], [0.012, 0.034], [0.018, 0.012], [OAR.lockHeight - foot[1] - 0.024, 0.01]], 10, foot), block([0.009, 0.006, 0.034], [foot[0], OAR.lockHeight - 0.024, foot[2]]), horn(1), horn(-1)];
};

const lockPad = (side: number): Loft => block([0.03, 0.014, 0.12], [side * (halfBeamAt(OAR.lockAlong) + 0.016), sheerAt(OAR.lockAlong) + 0.02, OAR.lockAlong]);

const sternSeat: Loft = along(span(-1.8, -1.38, 3).map((z) => ({ at: [0, 0.235, z], wide: insideAt(z, 0.22), tall: 0.013, square: 0.95 })), 12);

const bowDeck: Loft = along(span(1.5, 2.08, 5).map((z) => ({ at: [0, sheerAt(z) - 0.022, z], wide: Math.max(0.01, halfBeamAt(z) - 0.01), tall: 0.011, square: 0.95 })), 12);

const stretcher: BoatPart = boardAcross({ middle: [0, 0.15, ROWBOAT.stretcherAt - 0.1], half: [0.055, 0.012, insideAt(ROWBOAT.stretcherAt, 0.13)], up: [0, 0.62, 0.78] }, 0.9, 0.85);

const parts = (paint: BoatPaint, shapes: readonly Loft[], worn = 0): readonly BoatPart[] => shapes.map((shape) => ({ paint, shape, worn }));

export const ROWBOAT_FITTINGS: readonly BoatPart[] = [
  ...parts('oak', [...BOTH.map(rail), ...BOTH.map(inwale), stem, keel, ...BOTH.map(lockPad), bowDeck]),
  ...parts('cedar', span(-1.55, 1.3, 11).map(rib)),
  thwart(ROWBOAT.rowerAt, 0.13, ROWBOAT.thwartTop),
  thwart(1.12, 0.11, ROWBOAT.thwartTop + 0.03),
  ...parts('oak', [sternSeat], 0.6),
  stretcher,
  ...parts('floor', [underFloor]),
  ...parts('cedar', span(-0.42, 0.42, 6).map((x) => board(x, 0.06)), 0.7),
  ...parts('bronze', BOTH.flatMap(lock)),
];

export const TRANSOM: BoatPart = { paint: 'oak', shape: transom };

const bladeWidth = (share: number): number => OAR.bladeHalfWide * (0.24 + 0.76 * eased(share * 1.7)) * (1 - 0.3 * eased((share - 0.86) / 0.14));

export const OAR_PARTS: readonly BoatPart[] = [
  ...parts('spruce', [
    along([{ at: [0, 0, -OAR.inboard], wide: 0.015 }, { at: [0, 0, -OAR.inboard + 0.01], wide: 0.0185 }, { at: [0, 0, -OAR.inboard + 0.15], wide: 0.0165 }, { at: [0, 0, -OAR.inboard + 0.18], wide: 0.026 }, { at: [0, 0, 0], wide: 0.026 }, { at: [0, 0, 0.7], wide: 0.023 }, { at: [0, 0, OAR.bladeFrom], wide: OAR.shaft, tall: 0.017 }, { at: [0, 0, OAR.bladeCentre], wide: 0.014, tall: 0.011 }, { at: [0, 0, OAR.outboard - 0.06], wide: 0.007, tall: 0.006 }], 10),
  ]),
  ...parts('oak', [along([{ at: [0, 0, -0.1], wide: 0.031 }, { at: [0, 0, 0.12], wide: 0.031 }], 12)]),
  ...parts('bronze', [along([{ at: [0, 0, -0.085], wide: 0.041 }, { at: [0, 0, -0.07], wide: 0.041 }], 12)]),
  ...parts('blade', [along(span(0, 1, 12).map((share) => ({ at: [0, 0.018 * share ** 2, mixed(OAR.bladeFrom - 0.12, OAR.outboard, share)], wide: bladeWidth(share), tall: 0.0055, square: 0.55 })), 12)]),
];
