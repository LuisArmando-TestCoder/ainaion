/** @central The great cave under the deep, torn open where the roots of the tree pushed the earth apart. Two holes let the day in: the wide one round the heart of the deep, where a stout vine swirls down gently enough to walk on, and a narrower one in the floor of the hall of ribs. Between them the passage winds under ground, as tall as a tower, narrows twice to an arch with teeth of stone on its rim, and ends at the mouth of the old caves. `passage` is the list of stations it runs through and everything else is hung on it. greatAir is above zero in open air, about a metre for every metre, and greatFloor is the ground one walks on. */
import { keptAtPoint, keptByPlace } from '../../math/kept-by-place.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3, smoothMax, smoothMin } from '../noise.ts';
import { levelled, type Pillar, pillarsOf, teethOf, unevenRock } from './cave-stone.ts';
import { underCaveRiver } from './cave-rivers.ts';
import type { Root, RootPoint, Spot } from './root-plan.ts';

interface Station {
  readonly z: number;
  readonly x: number;
  readonly half: number;
  readonly roof: number;
}

interface Skylight {
  readonly at: readonly [x: number, z: number];
  readonly radius: number;
  readonly torn: number;
  readonly mound: number;
}

export const GREAT_CAVE = {
  under: -160,
  deep: -150,
  box: { min: [-100, -300, 34], max: [128, -172, 350] },
  floor: { from: -264, to: -246, along: [150, 320], banks: 15, uneven: 2.4, unevenMetres: 19 },
  steps: { rise: 1.8, soft: 0.45, share: 0.8 },
  trail: { half: 5, fades: 9, mouth: [312, 326] },
  passage: [
    { z: 48, x: 0, half: 5, roof: -232 },
    { z: 84, x: 0, half: 41, roof: -190 },
    { z: 118, x: 2, half: 53, roof: -181 },
    { z: 150, x: 12, half: 42, roof: -192 },
    { z: 178, x: 32, half: 21, roof: -217 },
    { z: 208, x: 40, half: 47, roof: -185 },
    { z: 236, x: 24, half: 36, roof: -193 },
    { z: 258, x: 7, half: 20, roof: -214 },
    { z: 290, x: 0, half: 37, roof: -183 },
    { z: 314, x: 0, half: 20, roof: -214 },
    { z: 334, x: 0, half: 6, roof: -236 },
  ],
  skylights: [
    { at: [0, 118], radius: 25, torn: 7, mound: 6 },
    { at: [0, 290], radius: 14.5, torn: 5, mound: 8 },
  ],
  lip: { over: 6, below: 16 },
  walls: { broadMetres: 27, broad: 7, fineMetres: 8, fine: 1.7, bedMetres: 10, beds: 2.2, bends: 5 },
  teeth: { cell: 7.5, shortest: 2, longest: 11, atEdges: 2.1, girth: 0.95, widens: 0.17, stoutest: 3.4, share: 0.62, seed: 61 },
  pillars: [
    { at: [-31, 128], tall: 34, girth: 7 },
    { at: [70, 214], tall: 46, girth: 8.5 },
    { at: [62, 200], tall: 21, girth: 5 },
    { at: [15, 221], tall: 27, girth: 5.5 },
    { at: [-24, 287], tall: 19, girth: 5 },
  ],
  slope: 0.52,
  blends: { rock: 3, holes: 7, stone: 2.5 },
} as const satisfies { readonly passage: readonly Station[]; readonly skylights: readonly Skylight[]; readonly pillars: readonly Pillar[] } & Record<string, unknown>;

export const DESCENT = {
  turns: 2.15,
  lipAt: 0.13,
  reach: [18.5, 31],
  widensFrom: 0.42,
  girth: [4.3, 5.1],
  lawn: 0.3,
  step: 3.5,
  terrace: { rise: 2.6, soft: 0.42 },
  twined: { count: 6, turns: [0.5, 1], girth: [2.3, 3.6], from: 42, bends: 20, reach: [13, 36] },
  hanging: { perHole: [9, 8], girth: [0.95, 1.7], drops: [16, 58], turns: [0.08, 0.3] },
} as const;

const G = GREAT_CAVE;
const SOLID = -9;
const TURN = 2 * Math.PI;
const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

export function passageAt(z: number): Station {
  const { passage } = G;
  const next = passage.findIndex((station) => station.z > z);
  if (next === 0) return passage[0];
  if (next < 0) return passage.at(-1)!;
  const [from, to] = [passage[next - 1]!, passage[next]!];
  const share = smoothstep(from.z, to.z, z);
  return { z, x: mix(from.x, to.x, share), half: mix(from.half, to.half, share), roof: mix(from.roof, to.roof, share) };
}

export const greatDryFloor = keptByPlace((x: number, z: number): number => {
  const { floor: { from, to, along, banks, uneven, unevenMetres }, trail, steps, skylights } = G;
  const here = passageAt(z);
  const aside = Math.abs(x - here.x);
  const atMouth = smoothstep(...trail.mouth, z);
  const offTrail = smoothstep(trail.half, trail.half + trail.fades, aside) * (1 - atMouth);
  const slope = mix(from, to, smoothstep(...along, z));
  const mounds = skylights.reduce((sum, { at, radius, mound }) => sum + mound * Math.exp(-((Math.hypot(x - at[0], z - at[1]) / (radius * 1.1)) ** 2)), 0);
  const bank = banks * smoothstep(0.3, 1.05, aside / here.half) ** 1.6 * (1 - atMouth);
  const rolls = uneven * gradientNoise3(x / unevenMetres, 0.5, z / unevenMetres, 733) * (0.35 + 1.2 * offTrail) * (1 - atMouth);
  const plain = slope + mounds + bank + rolls;
  return plain + (levelled(plain, steps) - plain) * steps.share * offTrail;
});

export const greatFloor = (x: number, z: number): number => underCaveRiver(greatDryFloor(x, z), x, z);

const metresToHole = ({ at }: Skylight, x: number, z: number): number => Math.hypot(x - at[0], z - at[1]);

function shaftAir(hole: Skylight, x: number, y: number, z: number): number {
  const { lip, deep } = G;
  const metres = metresToHole(hole, x, z);
  if (metres > hole.radius * 2.4) return SOLID;
  const angle = Math.atan2(x - hole.at[0], z - hole.at[1]);
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const torn = gradientNoise3(sin * 1.9, y / 34, cos * 1.9 + hole.at[1], 911) + 0.55 * (1 - 2 * Math.abs(gradientNoise3(sin * 4.3, y / 15, cos * 4.3 + hole.at[1], 912)));
  const opens = lip.over * smoothstep(deep - 11, deep + 2, y) ** 2 + lip.below * smoothstep(-172, -196, y);
  return Math.min((hole.radius + hole.torn * torn + opens - metres) * 0.85, y + 206, deep + 13 - y);
}

export const greatRoof = keptByPlace((x: number, z: number): { readonly top: number } | undefined => {
  const { x: centre, half, roof } = passageAt(z);
  const floor = greatDryFloor(x, z);
  const middle = floor + (roof - floor) * 0.28;
  const aside = (x - centre) / half;
  return Math.abs(aside) >= 0.97 ? undefined : { top: middle + (roof - middle) * Math.sqrt(1 - aside * aside) };
});

const atEdge = (x: number, z: number): number => {
  const atHole = Math.max(...G.skylights.map((hole) => Math.exp(-(((metresToHole(hole, x, z) - hole.radius - 11) / 9) ** 2))));
  return Math.max(atHole, 1 - smoothstep(20, 32, passageAt(z).half));
};

const airRoundTeeth = teethOf(G.teeth, (x, z) => greatRoof(x, z)?.top, atEdge);
const airRoundPillars = pillarsOf(G.pillars, greatDryFloor);

function hallAir(x: number, y: number, z: number): number {
  const { x: centre, half, roof } = passageAt(z);
  const floor = greatFloor(x, z);
  const over = y - floor;
  if (over < -12 || y > roof + 42 || Math.abs(x - centre) > half + 34) return SOLID / G.slope;
  const middle = floor + (roof - floor) * 0.28;
  const rise = y > middle ? roof - middle : middle - floor + 34;
  const shell = (1 - Math.hypot((x - centre) / half, (y - middle) / rise)) * Math.min(half, rise) * 0.88;
  if (shell > 16 && over > 10) return Math.min(shell, over, airRoundPillars(x, y, z), airRoundTeeth(x, y, z));
  const rough = unevenRock(G.walls, x, y, z);
  const calm = 1 - 0.8 * smoothstep(322, 334, z);
  const walls = smoothMin(shell + rough * calm, over, G.blends.rock);
  return smoothMin(smoothMin(walls, airRoundTeeth(x, y, z), 1.6), airRoundPillars(x, y, z), G.blends.rock);
}

export const greatAir = keptAtPoint((x: number, y: number, z: number): number => {
  const { box: { min, max }, deep, blends } = G;
  if (y > deep + 13 || y < min[1] || z < min[2] || z > max[2] || x < min[0] || x > max[0]) return SOLID;
  let air = Math.max(SOLID, hallAir(x, y, z) * G.slope);
  for (const hole of G.skylights) {
    const open = shaftAir(hole, x, y, z);
    if (open > SOLID) air = smoothMax(air, open, blends.holes);
  }
  return air;
});

const around = ({ at }: Skylight, angle: number, reach: number, y: number): Spot => [at[0] + Math.sin(angle) * reach, y, at[1] - Math.cos(angle) * reach];

export function greatDescent(from: Spot): Root {
  const { turns, lipAt, reach, widensFrom, girth, lawn, step, terrace } = DESCENT;
  const [hole] = G.skylights;
  const [awayX, awayZ] = [from[0] - hole.at[0], from[2] - hole.at[1]];
  const [start, far] = [Math.atan2(awayX, -awayZ), Math.hypot(awayX, awayZ)];
  const landing = around(hole, start + turns * TURN, reach[1], 0);
  const ends = greatFloor(landing[0], landing[2]) - 1.5;
  const top = G.deep - girth[0] * lawn + 0.4;
  const metres = turns * TURN * reach[1];
  const pieces = Math.ceil(metres / step);
  const points = Array.from({ length: pieces + 1 }, (_, index): RootPoint => {
    const share = index / pieces;
    const near = mix(far, reach[0], smoothstep(0, lipAt * 1.5, share));
    const fallen = Math.max(0, (share - lipAt * 0.75) / (1 - lipAt * 0.75));
    const y = top + (ends - top) * fallen ** 1.05;
    return { at: around(hole, start + turns * TURN * share, near + (reach[1] - reach[0]) * smoothstep(widensFrom, 0.9, share), levelled(y, terrace)), girth: mix(...girth, 0.5 + 0.5 * Math.sin(share * 21)) };
  });
  return { kind: 'way', lawn, points: [{ at: [from[0], Math.min(from[1], top), from[2]], girth: girth[1] }, ...points] };
}

export function greatVines(dice: () => number): Root[] {
  const { twined, hanging } = DESCENT;
  const between = ([low, high]: readonly [number, number]): number => low + (high - low) * dice();
  const [hole] = G.skylights;
  const twists = Array.from({ length: twined.count }, (_, index): Root => {
    const start = ((index + 0.6 * dice()) / twined.count) * TURN;
    const [turns, wide, near, lands] = [between(twined.turns), between(twined.girth), mix(twined.reach[0], twined.bends, dice()), mix(24, twined.reach[1], dice())];
    const points = Array.from({ length: 48 }, (__, piece): RootPoint => {
      const share = piece / 47;
      const reach = mix(mix(twined.from, near, smoothstep(0, 0.24, share)), lands, smoothstep(0.4, 1, share));
      const angle = start + turns * TURN * smoothstep(0, 1, share) + 0.12 * Math.sin(share * 17 + index);
      const [x, , z] = around(hole, angle, reach, 0);
      const crest = G.deep - 1 + 5 * Math.sin(Math.PI * Math.min(1, share / 0.24));
      const y = share < 0.24 ? crest : mix(G.deep - 1, greatFloor(x, z) - 4, ((share - 0.24) / 0.76) ** 0.92);
      return { at: [x, y, z], girth: wide * (0.92 + 0.12 * Math.sin(share * 23 + index)) };
    });
    return { kind: 'steep', lawn: undefined, points };
  });
  const drapes = G.skylights.flatMap((opening, which) => Array.from({ length: hanging.perHole[which]! }, (_, index): Root => {
    const start = ((index + 0.7 * dice()) / hanging.perHole[which]!) * TURN;
    const [drop, wide, turns, reach] = [between(hanging.drops), between(hanging.girth), between(hanging.turns), opening.radius * (0.72 + 0.25 * dice())];
    const points = Array.from({ length: 26 }, (__, piece): RootPoint => {
      const share = piece / 25;
      const near = mix(opening.radius + 13, reach, smoothstep(0, 0.2, share)) + 1.3 * Math.sin(share * 9 + index);
      const y = G.deep - 4 + 4.5 * Math.sin(Math.PI * Math.min(1, share / 0.2)) - (drop + 24) * Math.max(0, share - 0.18);
      return { at: around(opening, start + turns * TURN * share, near, y), girth: wide * (1 - 0.35 * share) };
    });
    return { kind: 'steep', lawn: undefined, points };
  }));
  return [...twists, ...drapes];
}
