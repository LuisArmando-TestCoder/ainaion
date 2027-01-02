/** @central The heavy Mexican poncho: how it is cut, sewn, striped and fringed. It is cut as real ones are, two long pieces from the loom sewn together down the middle, with the seam left open for the head, cut deeper in front so that it falls open as a V. Nothing of its fall is written here: a cloth engine hangs it over whoever wears it. Across runs from hand to hand and down from the hem in front over the shoulders to the hem behind, in metres, for a body of ordinary stature; `ponchoCut` makes it larger or smaller with the body. The outermost `fringe` metres of every piece are not woven: there the cloth is only threads, which fall and swing with it and are drawn as tassels. The stripes run with the warp, from the front over the shoulder to the back, and are listed from the neck outward, each with its `wide`, its `dye`, how far its `nap` stands up and how many pale `flecks` the weft leaves in it. */
import { STATURE } from '../../body/anatomy.ts';
import type { Physique } from '../../body/bodies.ts';
import { CLOTH_MATTERS, type ClothCut, type ClothMatter } from '../../mappings/cloth/index.ts';
import type { FringedEdge, WovenPiece } from '../../mappings/geometry/index.ts';
import type { Vec3 } from '../../math/vec3.ts';

export const PONCHO = {
  cell: 0.05,
  reach: 0.7,
  front: 0.7,
  behind: 0.7,
  fringe: 0.1,
  thick: 0.011,
  opening: { front: 0.3, behind: 0.05, wide: 0.06 },
  starts: { over: 0.56, round: 0.16 },
  nap: 0.015,
  tassels: { apart: 0.0105, wide: 0.0058 },
  tightest: 0.03,
} as const;

export const PONCHO_WOOL = { ...CLOTH_MATTERS.heavyWool, weighs: 3, thick: PONCHO.thick, stretch: 2200, compression: 640, shear: 90, droops: 0.08, damping: 0.25, calms: 3, friction: 0.9 } as const satisfies ClothMatter;

const WOOL = {
  cream: [0.5, 0.365, 0.205],
  sand: [0.42, 0.27, 0.13],
  rust: [0.37, 0.055, 0.016],
  teal: [0.013, 0.085, 0.1],
  dark: [0.03, 0.021, 0.016],
} as const satisfies Record<string, Vec3>;

export interface Stripe {
  readonly wide: number;
  readonly dye: Vec3;
  readonly nap: number;
  readonly flecks: number;
}

const ground = (wide: number, nap: number): Stripe => ({ wide, dye: WOOL.cream, nap, flecks: 0 });
const line = (dye: keyof typeof WOOL, wide: number): Stripe => ({ wide, dye: WOOL[dye], nap: 0.26, flecks: dye === 'dark' ? 0.5 : 0.1 });
const band = (dye: keyof typeof WOOL, wide: number): Stripe => ({ wide, dye: WOOL[dye], nap: 0.4, flecks: 0.3 });

export const PONCHO_STRIPES: readonly Stripe[] = [
  line('sand', 0.012), line('dark', 0.022), line('cream', 0.006), line('dark', 0.016), line('sand', 0.006), line('dark', 0.013),
  ground(0.052, 0.45),
  line('dark', 0.005), band('rust', 0.036), line('dark', 0.006), line('rust', 0.008), line('dark', 0.011),
  band('teal', 0.034), line('dark', 0.006), line('sand', 0.005), line('dark', 0.01),
  ground(0.084, 1),
  band('rust', 0.028), line('dark', 0.008), band('teal', 0.036), line('dark', 0.006), line('rust', 0.009), line('sand', 0.006),
  ground(0.07, 1),
  line('dark', 0.009), band('teal', 0.018), line('dark', 0.01),
  ground(0.168, 1),
];

export const PIECES = { wide: PONCHO.reach + PONCHO.fringe, tall: PONCHO.front + PONCHO.behind + 2 * PONCHO.fringe, ridge: PONCHO.fringe + PONCHO.front } as const;
export const SIDES_OF_PONCHO = ['right', 'left'] as const;

const opens = (down: number): number => {
  const { front, behind, wide } = PONCHO.opening;
  const share = (down - (PIECES.ridge - front)) / (front + behind);
  return share <= 0 || share >= 1 ? 0 : wide * Math.sin(Math.PI * share ** 1.6);
};

function startsAt(out: number, down: number): Vec3 {
  const { over, round } = PONCHO.starts;
  const along = down - PIECES.ridge;
  const turned = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, along / round));
  const falls = Math.max(0, Math.abs(along) - (round * Math.PI) / 2);
  return [out, over - round + round * Math.cos(turned) - falls, -round * Math.sin(turned)];
}

export const sizeFor = ({ stature }: Pick<Physique, 'stature'>): number => stature / STATURE;

export const sewnRows = (row: number): boolean => row * PONCHO.cell <= PIECES.ridge - PONCHO.opening.front + 1e-6 || row * PONCHO.cell >= PIECES.ridge + PONCHO.opening.behind - 1e-6;

export function ponchoCut(size: number): ClothCut {
  const { wide, tall, ridge } = PIECES;
  const { opening: { front, behind } } = PONCHO;
  const sized = ([x, y, z]: Vec3): Vec3 => [x * size, y * size, z * size];
  const right = { wide: wide * size, tall: tall * size, laid: (across: number, down: number) => sized(startsAt(across / size + opens(down / size), down / size)) };
  const left = { wide: wide * size, tall: tall * size, laid: (across: number, down: number) => sized(startsAt(across / size - wide - opens(down / size), down / size)) };
  const sewn = (start: number, long: number) => ({ from: { panel: 0, edge: 'left' as const, start: start * size }, to: { panel: 1, edge: 'right' as const, start: start * size }, long: long * size });
  return { cell: PONCHO.cell * size, panels: [right, left], seams: [sewn(0, ridge - front), sewn(ridge + behind, tall - ridge - behind)], pins: [] };
}

const DOWN = [PONCHO.fringe, PIECES.tall - PONCHO.fringe] as const;

export const PONCHO_WOVEN: readonly WovenPiece[] = [
  { across: [0, PONCHO.reach], down: DOWN, thick: PONCHO.thick, hems: { left: true, right: true } },
  { across: [PONCHO.fringe, PIECES.wide], down: DOWN, thick: PONCHO.thick, hems: { left: true, right: true } },
];

const fringedFrom = ({ across: [from, to], down: [top, bottom] }: WovenPiece, hand: 1 | -1): readonly FringedEdge[] => {
  const cuff = hand > 0 ? to : from;
  return [
    { from: [from, top], to: [to, top], out: [0, -1] },
    { from: [from, bottom], to: [to, bottom], out: [0, 1] },
    { from: [cuff, top], to: [cuff, bottom], out: [hand, 0] },
  ];
};

export const PONCHO_EDGES: readonly (readonly FringedEdge[])[] = [fringedFrom(PONCHO_WOVEN[0]!, 1), fringedFrom(PONCHO_WOVEN[1]!, -1)];
