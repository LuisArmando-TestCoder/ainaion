/** @central The far side of the great cave, after Hang Son Doong. West of the foot of the vine a gate of teeth opens into a long hall with a river, and the hall leads to the lake with the tree of light, round a mountain of moss with a small temple on it, where a narrow chimney lets one shaft of day down from the forest, and through a low gallery of glowworms. From there a slope of terraces climbs to the foot of a doline, whose ledge winds up along the wall to the floor of the forest. `halls` and `route` say where everything lies. Both are air above zero, about a metre for every metre, and they are given to the one density of the world as three carvers, so the land above them stays as it is everywhere else. farFloor is the ground one walks on. */
import { keptByPlace } from '../../math/kept-by-place.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import type { Carver } from '../density/density-field.ts';
import { gradientNoise3, smoothMax, smoothMin } from '../noise.ts';
import { levelled, type Pillar, pillarsOf, type RockBeds, type TeethPlan, teethOf, unevenRock } from './cave-stone.ts';
import { underCaveRiver } from './cave-rivers.ts';
import { courseThrough, type Course } from './far-course.ts';
import { plainAt } from './gorge.ts';
import type { Spot } from './root-plan.ts';

interface Station {
  readonly at: readonly [x: number, z: number];
  readonly half: number;
  readonly tall: number;
  readonly floor: number;
}

interface Hall {
  readonly at: readonly [x: number, z: number];
  readonly half: readonly [x: number, z: number];
  readonly tall: number;
}

const LOW = -263.4;
const FOOT = -71;

export const FAR_CAVE = {
  low: LOW,
  box: { min: [-422, -290, -450], max: [70, 20, 438] },
  gate: { fades: [74, 92], westOf: -200 },
  route: [
    { at: [2, 92], half: 20, tall: 40, floor: LOW },
    { at: [0, 62], half: 27, tall: 42, floor: LOW },
    { at: [-3, 34], half: 19, tall: 27, floor: LOW },
    { at: [-9, 2], half: 27, tall: 39, floor: LOW },
    { at: [-20, -40], half: 26, tall: 38, floor: LOW },
    { at: [-28, -86], half: 24, tall: 33, floor: LOW },
    { at: [-50, -150], half: 24, tall: 40, floor: LOW },
    { at: [-90, -200], half: 20, tall: 32, floor: LOW },
    { at: [-130, -232], half: 21, tall: 30, floor: LOW },
    { at: [-190, -238], half: 22, tall: 34, floor: LOW },
    { at: [-256, -254], half: 20, tall: 30, floor: LOW },
    { at: [-306, -248], half: 13, tall: 17, floor: LOW },
    { at: [-338, -212], half: 12.5, tall: 15, floor: LOW },
    { at: [-346, -150], half: 14.5, tall: 17, floor: LOW },
    { at: [-338, -80], half: 12.5, tall: 14, floor: LOW },
    { at: [-347, -14], half: 14.5, tall: 16, floor: LOW },
    { at: [-343, 38], half: 14, tall: 18, floor: LOW },
    { at: [-346, 78], half: 25, tall: 34, floor: -249 },
    { at: [-353, 150], half: 30, tall: 46, floor: -209 },
    { at: [-338, 226], half: 29, tall: 47, floor: -166 },
    { at: [-342, 300], half: 25, tall: 42, floor: -122 },
    { at: [-344, 350], half: 20, tall: 34, floor: -92 },
    { at: [-343, 392], half: 21, tall: 36, floor: FOOT },
  ],
  halls: {
    tree: { at: [-28, -150], half: [66, 60], tall: 82 },
    mountain: { at: [-212, -318], half: [88, 88], tall: 132 },
  },
  mountain: { at: [-212, -322], tall: 58, wide: 82, top: 9, foot: 15, terrace: { level: 48.5, flat: 7.5, fades: 13.5 } },
  trails: [
    [[-172, -240], [-168, -272], [-186, -296], [-212, -322]],
    [[-28, -86], [-14, -110], [-28, -146]],
  ],
  islet: { at: [-28, -150], wide: 15, rises: 2.6 },
  trail: { half: 4, fades: 9 },
  floor: { banks: 13, uneven: 2.6, unevenMetres: 19 },
  steps: { rise: 2.2, soft: 0.45, share: 0.72 },
  walls: { broadMetres: 27, broad: 6.4, fineMetres: 8, fine: 1.7, bedMetres: 10, beds: 2.4, bends: 5 },
  teeth: { cell: 7.5, shortest: 1.4, longest: 9, atEdges: 1.9, girth: 0.9, widens: 0.17, stoutest: 3, share: 0.55, seed: 83 },
  boulders: [
    { at: [-92, -176], tall: 17, girth: 5 },
    { at: [18, -186], tall: 24, girth: 6 },
    { at: [16, -8], tall: 15, girth: 5 },
    { at: [-146, -300], tall: 26, girth: 7 },
    { at: [-268, -300], tall: 21, girth: 6.5 },
    { at: [-329, 112], tall: 13, girth: 6.5 },
    { at: [-333, 158], tall: 16, girth: 6 },
    { at: [-372, 176], tall: 19, girth: 7 },
    { at: [-320, 214], tall: 15, girth: 6.5 },
    { at: [-321, 250], tall: 17, girth: 6.5 },
    { at: [-326, 284], tall: 14, girth: 5.5 },
  ],
  blends: { rock: 3, halls: 9, stone: 2.5 },
  slope: 0.52,
} as const satisfies { readonly route: readonly Station[]; readonly halls: Readonly<Record<string, Hall>>; readonly boulders: readonly Pillar[]; readonly walls: RockBeds; readonly teeth: TeethPlan } & Record<string, unknown>;

export const STONE_BOAT = { at: [-15.5, -26], ahead: [-0.29, -0.957], long: 46, half: 6.4, deep: 8, keel: { half: 0.9, under: 1.6 }, inRoof: 3, calms: [30, 44] } as const;

export const DOLINE = {
  at: [-343, 440],
  box: { min: [-424, -110, 340], max: [-262, 215, 526] },
  radius: 54,
  torn: 6,
  foot: FOOT,
  mound: 9,
  banks: 12,
  lip: { over: 9, from: 26 },
  ledge: { wide: 12, thick: 4, leans: 1.15, pitch: 158, fades: 0.09, soft: 2.5, sinks: 5 },
  opens: 46,
} as const;

export const CHIMNEY = { at: [-228, -311], box: { min: [-250, -150, -333], max: [-206, 216, -289] }, radius: 7.2, torn: 1.4, lip: { over: 2.4, from: 12 }, foot: -122, opens: 46 } as const;

const F = FAR_CAVE;
const D = DOLINE;
const SOLID = -9;
const TURN = 2 * Math.PI;
const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

export const ROUTE: Course = courseThrough(F.route.map(({ at: [x, z], half, tall, floor }) => ({ at: [x, z] as const, marks: [half, tall, floor] as const })));
const TRAILS: readonly Course[] = F.trails.map((spots) => courseThrough(spots.map(([x, z]) => ({ at: [x, z] as const, marks: [] }))));

const outOf = ({ at, half }: Hall, x: number, z: number): number => Math.hypot((x - at[0]) / half[0], (z - at[1]) / half[1]);

const HALLS: readonly Hall[] = Object.values(F.halls);

function mountainAt(x: number, z: number): number {
  const { at, tall, wide, top, foot, terrace } = F.mountain;
  const metres = Math.hypot(x - at[0], z - at[1]);
  const cone = tall * (1 - metres / wide);
  const rises = smoothMax(smoothMin(cone, tall - top, top), 0, foot);
  return rises + (terrace.level - rises) * (1 - smoothstep(terrace.flat, terrace.fades, metres));
}

const isletAt = (x: number, z: number): number => F.islet.rises * (1 - smoothstep(F.islet.wide * 0.3, F.islet.wide, Math.hypot(x - F.islet.at[0], z - F.islet.at[1])));

export const farDryFloor = keptByPlace((x: number, z: number): number => {
  const { floor: { banks, uneven, unevenMetres }, trail, steps } = F;
  const here = ROUTE.nearest(x, z);
  const level = here ? here.marks[2] : LOW;
  const edge = openInFar(x, z);
  const inDoline = smoothstep(D.radius * 1.25, D.radius * 0.8, Math.hypot(x - D.at[0], z - D.at[1]));
  const offTrail = smoothstep(trail.half, trail.half + trail.fades, toFarTrail(x, z));
  const bank = banks * smoothstep(0.5, 1.1, edge) ** 1.6 * (1 - inDoline);
  const rolls = uneven * gradientNoise3(x / unevenMetres, 0.5, z / unevenMetres, 739) * (0.3 + 1.2 * offTrail);
  const plain = mix(level!, D.foot, inDoline) + bank + rolls + mountainAt(x, z) + isletAt(x, z);
  return plain + (levelled(plain, steps) - plain) * steps.share * offTrail;
});

export const farFloor = (x: number, z: number): number => underCaveRiver(farDryFloor(x, z), x, z);

export function openInFar(x: number, z: number): number {
  const here = ROUTE.nearest(x, z);
  return Math.min(here ? here.aside / here.marks[0]! : Infinity, ...HALLS.map((hall) => outOf(hall, x, z)));
}

export const toFarTrail = (x: number, z: number): number => Math.min(ROUTE.nearest(x, z)?.aside ?? Infinity, ...TRAILS.map((course) => course.nearest(x, z)?.aside ?? Infinity));

const domeOver = keptByPlace((x: number, z: number): number | undefined => {
  const here = ROUTE.nearest(x, z);
  const roofs = HALLS.map((hall) => ({ out: outOf(hall, x, z), tall: hall.tall, level: LOW }));
  if (here) roofs.push({ out: here.aside / here.marks[0]!, tall: here.marks[1]!, level: here.marks[2]! });
  const tops = roofs.filter(({ out }) => out < 0.97).map(({ out, tall, level }) => level + tall * (0.28 + 0.72 * Math.sqrt(1 - out * out)));
  return tops.length === 0 ? undefined : Math.max(...tops);
});

export const farRoof = domeOver;

const narrowAt = (x: number, z: number): number => {
  const here = ROUTE.nearest(x, z);
  return here ? 1 - smoothstep(15, 23, here.marks[0]!) : 0;
};

const byBoat = (x: number, z: number): number => 1 - smoothstep(...STONE_BOAT.calms, Math.hypot(x - STONE_BOAT.at[0], z - STONE_BOAT.at[1]));

const airRoundTeeth = teethOf(F.teeth, (x, z) => (byBoat(x, z) > 0.2 ? undefined : domeOver(x, z)), narrowAt);
const airRoundBoulders = pillarsOf(F.boulders, farDryFloor);

const boatRoof = domeOver(...STONE_BOAT.at)!;

export function airRoundBoat(x: number, y: number, z: number): number {
  const { at, ahead, long, half, deep, keel, inRoof } = STONE_BOAT;
  const [dx, dz] = [x - at[0], z - at[1]];
  const along = (dx * ahead[0] + dz * ahead[1]) / (long / 2);
  const aside = Math.abs(dx * ahead[1] - dz * ahead[0]);
  const under = boatRoof + inRoof - y;
  const out = Math.abs(along);
  if (out > 1.4 || aside > half * 2.5) return Infinity;
  const slim = Math.max(0, 1 - out ** 2.6);
  const sinks = (deep + inRoof) * (1 - 0.45 * Math.min(1, out) ** 5);
  const belly = Math.max(0, 1 - Math.max(0, under / sinks) ** 2.6);
  const hull = Math.max((aside - half * slim * belly ** 0.6) * 0.8, (under - sinks) * 0.8, (out - 1) * long / 2);
  const fin = Math.max(aside - keel.half, under - sinks - keel.under, (out - 1.03) * long / 2);
  return Math.min(hull, fin);
}

function domeAir(out: number, wide: number, level: number, tall: number, y: number): number {
  const middle = level + tall * 0.28;
  const rise = y > middle ? tall * 0.72 : tall * 0.28 + 34;
  return (1 - Math.hypot(out, (y - middle) / rise)) * Math.min(wide, rise) * 0.88;
}

function hallsAir(x: number, y: number, z: number): number {
  const here = ROUTE.nearest(x, z);
  let shell = -Infinity;
  if (here) shell = domeAir(here.aside / here.marks[0]!, here.marks[0]!, here.marks[2]!, here.marks[1]!, y);
  for (const hall of HALLS) {
    const out = outOf(hall, x, z);
    if (out < 1.5) shell = smoothMax(shell, domeAir(out, Math.min(...hall.half), LOW, hall.tall, y), F.blends.halls);
  }
  if (shell < -14) return -Infinity;
  const over = y - farFloor(x, z);
  if (over < -14) return -Infinity;
  const boat = airRoundBoat(x, y, z);
  if (shell > 16 && over > 10) return Math.min(shell, over, airRoundBoulders(x, y, z), airRoundTeeth(x, y, z), boat);
  const calm = 1 - 0.75 * byBoat(x, z) - 0.45 * narrowAt(x, z) * (1 - byBoat(x, z));
  const walls = smoothMin(shell + unevenRock(F.walls, x, y, z) * calm, over, F.blends.rock);
  return smoothMin(smoothMin(smoothMin(walls, airRoundTeeth(x, y, z), 1.6), airRoundBoulders(x, y, z), F.blends.rock), boat, 1.2);
}

export const farAir = (x: number, y: number, z: number): number => Math.max(SOLID, hallsAir(x, y, z) * F.slope) - (x > F.gate.westOf ? 9 * smoothstep(...F.gate.fades, z) : 0);

export const turnIn = (x: number, z: number): number => {
  const angle = Math.atan2(x - D.at[0], -(z - D.at[1]));
  return (angle < 0 ? angle + TURN : angle) / TURN;
};

export const ledgeTurns = (x: number, z: number): number => (plainAt(x, z) - D.foot) / D.ledge.pitch;

function wallReach(x: number, y: number, z: number): number {
  const { at, radius, torn, lip } = D;
  const angle = Math.atan2(x - at[0], z - at[1]);
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const ragged = gradientNoise3(sin * 1.9, y / 40, cos * 1.9, 921) + 0.5 * (1 - 2 * Math.abs(gradientNoise3(sin * 4.3, y / 17, cos * 4.3, 922)));
  const top = plainAt(x, z);
  return radius + torn * ragged + lip.over * smoothstep(top - lip.from, top + 2, y) ** 2;
}

function airRoundLedge(x: number, y: number, z: number, metres: number, reach: number): number {
  const { wide, thick, leans, pitch, fades, sinks } = D.ledge;
  const [turn, most, top] = [turnIn(x, z), ledgeTurns(x, z), plainAt(x, z)];
  let nearest = Infinity;
  for (let round = 0; turn + round < most + fades; round++) {
    const turned = turn + round;
    const level = Math.min(D.foot + turned * pitch - sinks * (1 - smoothstep(0, 0.05, turned)), top);
    const own = wide * (1 - smoothstep(most, most + fades, turned));
    const inner = reach - own - 1.2 * gradientNoise3(x / 9, 0.5, z / 9, 923);
    const under = level - thick - Math.max(0, metres - inner) * leans;
    nearest = Math.min(nearest, Math.max(y - level, (under - y) * 0.65, inner - metres));
  }
  return nearest;
}

function dolineFloor(x: number, z: number, metres: number): number {
  return Math.max(farFloor(x, z), D.foot - 2) + D.mound * Math.exp(-((metres / 22) ** 2)) + D.banks * smoothstep(D.radius * 0.62, D.radius * 1.1, metres) * smoothstep(0.1, 0.24, Math.min(turnIn(x, z), 1 - turnIn(x, z)));
}

export function dolineAir(x: number, y: number, z: number): number {
  const metres = Math.hypot(x - D.at[0], z - D.at[1]);
  if (metres > D.radius * 1.42) return SOLID;
  const reach = wallReach(x, y, z);
  const shaft = (reach - metres) * 0.85;
  if (shaft < SOLID) return SOLID;
  const beds = unevenRock(F.walls, x, y, z) * 0.35 * smoothstep(plainAt(x, z) - 4, plainAt(x, z) - 24, y);
  const hollow = smoothMin(shaft + beds, y - dolineFloor(x, z, metres), F.blends.rock);
  return Math.max(SOLID, Math.min(smoothMin(hollow, airRoundLedge(x, y, z, metres, reach), D.ledge.soft), D.opens - (y - plainAt(x, z))));
}

export function chimneyAir(x: number, y: number, z: number): number {
  const { at, radius, torn, lip, opens } = CHIMNEY;
  const top = plainAt(x, z);
  const reach = radius + torn * 2 * gradientNoise3(x / 9, y / 23, z / 9, 931) + lip.over * smoothstep(top - lip.from, top + 2, y) ** 2;
  return Math.max(SOLID, Math.min((reach - Math.hypot(x - at[0], z - at[1])) * 0.85, opens - (y - top)));
}

export const ledgeAt = (turned: number): Spot => {
  const angle = turned * TURN;
  const spot = (reach: number): readonly [number, number] => [D.at[0] + Math.sin(angle) * reach, D.at[1] - Math.cos(angle) * reach];
  const rough = spot(D.radius);
  const level = Math.min(D.foot + turned * D.ledge.pitch, plainAt(...rough));
  const [x, z] = spot(wallReach(rough[0], level, rough[1]) - D.ledge.wide / 2);
  return [x, level, z];
};

export const farCarvers: readonly Carver[] = [
  { name: 'the far side of the great cave', box: F.box, air: farAir, soft: F.blends.stone },
  { name: 'the chimney over the mountain', box: CHIMNEY.box, air: chimneyAir, soft: F.blends.stone },
  { name: 'the doline under the forest', box: D.box, air: dolineAir, soft: F.blends.stone },
];
