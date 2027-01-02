/** @central The mask of a skull, the face of a cranium without its lower jaw, carved ten times as large as it is worn (`SKULL_MASK.worn`), so the chisels of mappings/geometry/carved.ts fit it. It looks along z, stands up along y and its eyes lie at nought. `partsAt` gives the bones: a plain skull, what is taken out of it (sockets, nose, hollows of temple and cheek), the teeth, and the room for the face behind it that nothing may reach into. Black cloth closes the holes from within. `SKULL_MASK_CARVING` lists what stands out of the bones, and `behindMask` says where hair and skin go that would otherwise stick out through it. */
import { type Carving, blended, ellipsoid, limb, skinFacing } from '../mappings/geometry/index.ts';
import { gradientNoise3 } from '../math/noise.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, scale, type Vec3 } from '../math/vec3.ts';

export const SKULL_MASK = { worn: 0.1, cloth: 0.06, clothBelow: 0.03, presses: { deep: 0.03, from: 0.06, whole: -0.1 } } as const;

export interface SkullParts {
  readonly bone: number;
  readonly teeth: number;
  readonly cloth: number;
  readonly uncut: number;
  readonly hollow: number;
}

const SOCKET = { at: [0.345, -0.012, 1.2], half: [0.262, 0.25], tilt: -0.34, square: 2.6, narrows: 0.3 } as const;
const SCOWL = { inner: 0.055, climbs: 0.5, soft: 0.03 } as const;
const NOSE = { top: -0.11, foot: -0.455, lobe: 0.082, wide: 0.082, tip: 0.016, splits: [0.002, 0.045] } as const;
const ARCH = { front: 1.235, deep: 0.62, half: 0.42, gum: -0.665, edge: -0.87 } as const;
const TOOTH_WIDTHS = [0.098, 0.082, 0.09, 0.084, 0.084, 0.1] as const;
const TOOTH_DROPS = { right: [0, 0.03, -0.022, 0.02, 0.05, 0.05], left: [0.012, 0.075, -0.014, 0.034, 0.016, 0.06] } as const;
const TOOTH = { neck: 0.8, fills: 0.98, flat: 0.055, joins: 0.006, roots: 0.035 } as const;
const RIM = { top: 0.86, falls: 0.5, sinks: 0.3, back: 0.36, temple: 0.2, cheek: -0.24, slants: 1, soft: 0.04 } as const;
const FAR = 0.16;

const without = (from: number, hole: number, soft: number): number => -blended(-from, hole, soft);
const both = (one: number, other: number, soft: number): number => -blended(-one, -other, soft);

interface Tooth {
  readonly x: number;
  readonly z: number;
  readonly half: number;
  readonly drop: number;
}

const archAt = (x: number): number => ARCH.front - ARCH.deep * (x / ARCH.half) ** 2;
const STRIDE = 0.002;

function alongArch(from: number, length: number): number {
  let x = from;
  for (let gone = 0; gone < length; gone += STRIDE) x += STRIDE / Math.hypot(1, (2 * ARCH.deep * x) / ARCH.half ** 2);
  return x;
}

function rowOfTeeth(drops: readonly number[]): readonly Tooth[] {
  let edge = 0;
  return TOOTH_WIDTHS.map((wide, nth) => {
    const x = alongArch(edge, wide / 2);
    edge = alongArch(x, wide / 2);
    return { x, z: archAt(x), half: wide / 2, drop: drops[nth]! };
  });
}

const TEETH = { right: rowOfTeeth(TOOTH_DROPS.right), left: rowOfTeeth(TOOTH_DROPS.left) } as const;

function toothAt({ x, z, half, drop }: Tooth, [side, y, deep]: Vec3): number {
  const foot = ARCH.edge + drop + half * 0.55;
  const down = Math.max(0, Math.min(1, (ARCH.gum + 0.03 - y) / (ARCH.gum + 0.03 - foot)));
  const radius = half * (TOOTH.neck + (TOOTH.fills - TOOTH.neck) * smoothstep(0, 0.7, down));
  const spans = Math.max(0, Math.abs(deep - z + 0.07) - TOOTH.flat);
  const below = y - ARCH.gum - 0.03 - down * (foot - ARCH.gum - 0.03);
  return Math.hypot(side - x, below * (below < 0 ? 1.6 : 1), spans) - radius;
}

function socketAt([side, y, z]: Vec3): number {
  const [over, up] = [side - SOCKET.at[0], y - SOCKET.at[1]];
  const [cosine, sine] = [Math.cos(SOCKET.tilt), Math.sin(SOCKET.tilt)];
  const share = 1 - SOCKET.narrows * smoothstep(0, 0.5, SOCKET.at[2] - z);
  const [a, b] = [(over * cosine + up * sine) / (SOCKET.half[0] * share), (up * cosine - over * sine) / (SOCKET.half[1] * share)];
  const round = ((Math.abs(a) ** SOCKET.square + Math.abs(b) ** SOCKET.square) ** (1 / SOCKET.square) - 1) * SOCKET.half[1] * share;
  return both(round, (y - SCOWL.inner - SCOWL.climbs * (side - 0.08)) / Math.hypot(1, SCOWL.climbs), SCOWL.soft);
}

function noseAt([side, y]: Vec3): number {
  const share = Math.max(0, Math.min(1, (NOSE.top - y) / (NOSE.top - NOSE.foot)));
  const pear = Math.hypot(Math.max(0, side - NOSE.lobe * share), y - NOSE.top - (NOSE.foot - NOSE.top) * share) - NOSE.tip - (NOSE.wide - NOSE.tip) * share;
  return without(pear, Math.max(side - NOSE.splits[0] - 0.25 * Math.max(0, NOSE.foot + NOSE.splits[1] - y), y - NOSE.foot - NOSE.splits[1]), 0.02);
}

function plainSkull(spot: Vec3): number {
  const [side, y, z] = spot;
  let skull = ellipsoid(side, y - 0.42, z - 0.2, [0.775, 0.92, 1.03]);
  skull = blended(skull, ellipsoid(side, y + 0.02, z - 0.25, [0.73, 0.36, 0.72]), 0.16);
  skull = blended(skull, limb(...spot, [0.04, 0.14, 1.28], [0.4, 0.32, 1.18], 0.09), 0.13);
  skull = blended(skull, limb(...spot, [0.4, 0.32, 1.18], [0.66, 0.32, 0.88], 0.07), 0.14);
  skull = blended(skull, limb(...spot, [0.66, 0.33, 0.87], [0.65, -0.16, 0.84], 0.05), 0.12);
  skull = blended(skull, limb(...spot, [0.28, -0.34, 1.13], [0.67, -0.2, 0.84], 0.085), 0.1);
  skull = blended(skull, limb(...spot, [0.67, -0.2, 0.84], [0.74, -0.14, 0.2], 0.055), 0.1);
  skull = blended(skull, limb(...spot, [0, 0.03, 1.22], [0, -0.14, 1.34], 0.05), 0.09);
  skull = blended(skull, limb(...spot, [0.085, 0, 1.18], [0.18, -0.5, 1.16], 0.09), 0.12);
  return blended(skull, ellipsoid(side, y + 0.48, z - 0.66, [0.42, 0.42, 0.57]), 0.12);
}

function roomForFace(side: number, y: number, z: number): number {
  const jaw = blended(ellipsoid(side, y - 0.2, z, [0.72, 0.86, 1.02]), ellipsoid(side, y + 0.55, z - 0.3, [0.37, 0.5, 0.7]), 0.1);
  return blended(jaw, limb(side, y, z, [0, -0.15, 0.93], [0, -0.42, 1.01], 0.1), 0.1);
}

const pastRim = (side: number, y: number, z: number): number => Math.max(y - RIM.top + RIM.falls * side * side + RIM.sinks * Math.max(0, 1 - z), RIM.back + RIM.temple * smoothstep(-0.12, 0.3, y) + RIM.slants * Math.max(0, RIM.cheek - y) - z);

const allAt = (metres: number): SkullParts => ({ bone: metres, teeth: metres, cloth: metres, uncut: metres, hollow: metres });

const templeAt = ([side, y, z]: Vec3): number => ellipsoid(side - 0.98, y - 0.1, z - 0.55, [0.27, 0.36, 0.34]);
const cheekAt = ([side, y, z]: Vec3): number => ellipsoid(side - 0.64, y + 0.61, z - 0.92, [0.3, 0.3, 0.5]);

interface Hollows {
  readonly temple: number;
  readonly cheek: number;
  readonly socket: number;
  readonly nose: number;
}

const hollowsAt = (spot: Vec3): Hollows => ({ temple: templeAt(spot), cheek: cheekAt(spot), socket: socketAt(spot), nose: noseAt(spot) });

function hollowedBone(spot: Vec3, uncut: number, { temple, cheek, socket, nose }: Hollows): number {
  let bone = without(uncut, temple, 0.07);
  bone = without(bone, cheek, 0.05);
  bone = without(bone, socket, 0.045);
  bone = without(bone, nose, 0.03);
  bone = blended(bone, limb(...spot, [0, -0.55, 1.18], [0, -0.5, 1.25], 0.022), 0.03);
  return both(bone, ARCH.gum - 0.03 - spot[1], 0.04);
}

function partsAt([x, y, z]: Vec3): SkullParts {
  const spot: Vec3 = [Math.abs(x), y, z];
  const [side] = spot;
  const rim = pastRim(side, y, z);
  const face = roomForFace(side, y, z);
  const outOfReach = Math.max(rim, -face);
  if (outOfReach > FAR) return allAt(outOfReach);
  const uncut = plainSkull(spot);
  const teeth = TEETH[x < 0 ? 'left' : 'right'].reduce((nearest, tooth) => blended(nearest, toothAt(tooth, spot), TOOTH.joins), 1);
  if (Math.min(uncut, teeth) > FAR) return allAt(Math.min(uncut, teeth));
  const hollows = hollowsAt(spot);
  const shut = (solid: number): number => both(Math.max(solid, -face), rim, RIM.soft);
  return { bone: shut(hollowedBone(spot, uncut, hollows)), teeth: shut(teeth), cloth: Math.max(shut(uncut + SKULL_MASK.clothBelow), face - SKULL_MASK.cloth), uncut, hollow: Math.min(hollows.socket, hollows.nose, hollows.cheek + 0.012) };
}

export const metresFromFace = ([x, y, z]: Vec3): number => roomForFace(Math.abs(x), y, z);

export const filledSkull = (x: number, y: number, z: number): number => both(Math.min(plainSkull([Math.abs(x), y, z]), ellipsoid(x, y - ARCH.gum, z - 0.95, [0.38, 0.24, 0.3])), pastRim(Math.abs(x), y, z), RIM.soft);

const wholeOf = ({ bone, teeth, cloth }: SkullParts): number => Math.min(blended(bone, teeth, TOOTH.roots), cloth);

export const isCloth = ({ bone, teeth, cloth }: SkullParts): boolean => cloth < Math.min(bone, teeth);

export function behindMask(at: Vec3): Vec3 {
  const { deep, from, whole } = SKULL_MASK.presses;
  const [side, y, z] = [Math.abs(at[0]), at[1], at[2]];
  const over = roomForFace(side, y, z) + deep;
  const share = smoothstep(from, whole, Math.max(pastRim(side, y, z), ARCH.gum - y));
  if (over <= 0 || share <= 0) return at;
  return add(at, scale(skinFacing((a, b, c) => roomForFace(Math.abs(a), b, c), at, 0.01), -over * share));
}

const CRACK: readonly (readonly [x: number, y: number])[] = [[0.3, 0.17], [0.335, 0.31], [0.29, 0.4], [0.355, 0.5], [0.33, 0.6], [0.41, 0.72]];
const BRANCH: readonly (readonly [x: number, y: number])[] = [[0.355, 0.5], [0.45, 0.545], [0.49, 0.53]];
const SEAM: readonly (readonly [y: number, z: number])[] = [[-0.06, 0.5], [-0.1, 0.56], [-0.13, 0.5], [-0.18, 0.57], [-0.21, 0.51], [-0.27, 0.57]];

const metresFromLine = (line: readonly (readonly [number, number])[], a: number, b: number): number => line.slice(1).reduce((nearest, [toA, toB], nth) => {
  const [fromA, fromB] = line[nth]!;
  const [wayA, wayB] = [toA - fromA, toB - fromB];
  const share = Math.max(0, Math.min(1, ((a - fromA) * wayA + (b - fromB) * wayB) / (wayA * wayA + wayB * wayB)));
  return Math.min(nearest, Math.hypot(a - fromA - wayA * share, b - fromB - wayB * share));
}, Infinity);

const cutAlong = (metres: number, wide: number): number => smoothstep(wide, wide * 0.2, metres);
const cracks = ([x, y, z]: Vec3): number => (x > 0 && z > 0.6 ? cutAlong(Math.min(metresFromLine(CRACK, x, y), metresFromLine(BRANCH, x, y)), 0.022) : 0);
const seams = ([x, y, z]: Vec3): number => (Math.abs(x) > 0.5 ? cutAlong(metresFromLine(SEAM, y, z), 0.018) : 0);

const roots = ([x, y, z]: Vec3): number => {
  const side = Math.abs(x);
  if (y > ARCH.gum + 0.18 || z < 0.5 || y < ARCH.gum - 0.06) return 0;
  const nearest = TEETH[x < 0 ? 'left' : 'right'].reduce((best, tooth) => (Math.hypot(tooth.x - side, tooth.z - z) < Math.hypot(best.x - side, best.z - z) ? tooth : best));
  const aside = Math.hypot(nearest.x - side, Math.max(0, nearest.z - z - 0.1)) / nearest.half;
  return Math.max(0, 1 - aside * aside) * smoothstep(ARCH.gum + 0.18, ARCH.gum + 0.02, y);
};

const boneOnly = (cut: (spot: Vec3) => number) => (spot: Vec3, parts: SkullParts): number => (isCloth(parts) || parts.teeth < parts.bone ? 0 : cut(spot));
const noiseOf = ([x, y, z]: Vec3, often: number, seed: number): number => gradientNoise3(x * often, y * often, z * often, seed);

export const SKULL_MASK_CARVING: Carving<SkullParts> = {
  partsAt,
  wholeOf,
  low: [-0.96, -1.06, 0.06],
  high: [0.96, 0.96, 1.44],
  layers: [
    { name: 'root', like: 'the roots of teeth that show through the jaw', made: 'proud', stands: 0.026, cut: boneOnly(roots) },
    { name: 'lump', like: 'the uneven swell of old bone', made: 'proud', stands: 0.02, cut: boneOnly((spot) => 0.5 + noiseOf(spot, 4.5, 907)) },
    { name: 'skin', like: 'the outer table of the bone, which every crack goes through', made: 'fine', stands: 0.012, cut: boneOnly(() => 1) },
    { name: 'crack', like: 'a blow over the left eye that never closed', made: 'fine', stands: -0.022, cut: boneOnly(cracks) },
    { name: 'seam', like: 'the jagged seam where cheekbone and temple met', made: 'fine', stands: -0.012, cut: boneOnly(seams) },
    { name: 'pit', like: 'a few pits that the weather ate', made: 'fine', stands: -0.007, cut: boneOnly((spot) => smoothstep(0.36, 0.55, noiseOf(spot, 14, 911))) },
  ],
};
