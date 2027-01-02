/** @central What stands in the open sand: stone pillars, sown as solids by the pass that sows every solid thing. A pillar is a shaft on a base with a capital, or a broken shaft with its drums fallen beside it. Each is a fluted stone that was turned by a mason and then worn for an age: its flutes shallow out towards the foot, where the sand blows, and the layers of a worn column (mappings/geometry/forms/stone.ts) have bitten into it. PILLAR_STONE holds how finely it is laid. Pillars stand on a regular grid inside pillar fields, so they read as colonnades. */
import { STONE_FORMS, stoneRelief } from '../mappings/geometry/index.ts';
import { dot, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { gardenPart, type GardenPart, stonePaint } from './garden-part.ts';
import type { GrassLayer } from './grass-field.ts';
import { lathe, type Loft, type Ring } from './loft.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { surfaceHeight } from './ground.ts';
import type { BiomeRules } from './placement-rules.ts';
import { isClearOfCanyon } from './sand-land.ts';
import type { SolidSet } from './solid-set.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';
import { FULL_TURN } from './turns.ts';

export const LANDMARKS: GrassLayer = {
  name: 'landmarks',
  spacing: 6,
  snapCells: 4,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 150,
  fadeEnd: 172,
  width: 0,
  tufts: 1,
  tallness: 1,
  groundLight: 0,
  cameraFadeStart: 260,
  cameraFadeEnd: 300,
  visibleFrom: 600,
  salt: 31,
};

export const LANDMARK_GROUND = {
  sandAtLeast: 0.72,
  flattestUp: 0.93,
  aboveSea: 0.6,
} as const;

export const PILLARS = {
  fieldMetres: 150,
  fieldAbove: 0.18,
  gridCells: 2,
  standingShare: 0.8,
  heightMin: 3.2,
  heightMax: 7.5,
  radius: 0.42,
  entasis: 0.1,
  baseHeight: 0.32,
  baseWide: 1.5,
  capitalHeight: 0.4,
  capitalWide: 1.45,
  brokenShare: 0.45,
  brokenKeeps: 0.5,
  drumLengthMin: 0.9,
  drumLengthMax: 1.9,
  drumAwayMin: 1.2,
  drumAwayMax: 2.6,
  drumLies: 0.7,
  fromPathMetres: 2.2,
  slopeProbe: 0.6,
  paint: 'ash',
} as const;

const { radius: THICK, entasis, baseHeight, baseWide, capitalHeight, capitalWide } = PILLARS;

export const PILLAR_STONE = {
  sides: { fluted: 32, turned: 24 },
  flute: 0.085,
  worn: 0.4,
  joints: [1 / 3, 2 / 3],
  joint: { half: 0.006, deep: 0.07 },
  shaftSteps: 12,
  drumSteps: 5,
  commonMetres: 5,
  drumMetres: 1.4,
  seen: { first: 0.002, last: 0.012 },
  nearMetres: 26,
} as const;

interface Turning {
  readonly profile: readonly (readonly [height: number, radius: number])[];
  readonly sides: number;
  readonly flutedAt?: (height: number) => number;
  readonly metresTall?: number;
  readonly own: number;
}

const evenly = (steps: number): readonly number[] => Array.from({ length: steps + 1 }, (_, step) => step / steps);
const wears = stoneRelief(STONE_FORMS.column, PILLAR_STONE.seen);

function wornStone({ profile, sides, flutedAt = () => 0, metresTall = 1, own }: Turning): Loft {
  const rings = lathe(profile, sides).rings.map((ring): Ring => {
    const [height, radius] = [ring.at[1], ring.wide[0]];
    if (radius === 0) return ring;
    const reliefAt = (side: number): number => {
      const angle = (side / sides) * FULL_TURN;
      const spot = { at: [Math.cos(angle) * radius, height * metresTall, Math.sin(angle) * radius] as const, course: 0, own };
      return (1 + (wears(spot, { whole: 0, lasting: 0 }).whole - STONE_FORMS.column.sunk) / radius) * (side % 2 === 1 ? 1 - flutedAt(height) : 1);
    };
    return { ...ring, relief: Array.from({ length: sides }, (_, side) => reliefAt(side)) };
  });
  return { rings, sides };
}

const stoneOf = (shape: Loft): GardenPart => gardenPart(shape, stonePaint('sand', PILLARS.paint), { faceted: true, matter: 'stone' });
const lyingDown = ({ rings, sides }: Loft): Loft => ({ sides, rings: rings.map(({ at, wide, tall, ...ring }) => ({ ...ring, at: [at[1], 0, 0], wide: [0, wide[0], 0], tall: [0, 0, tall[2]] })) });

function jointed(steps: readonly number[]): readonly (readonly [share: number, kept: number])[] {
  const { joints, joint: { half, deep } } = PILLAR_STONE;
  const clear = steps.filter((share) => joints.every((joint) => Math.abs(share - joint) > 3 * half)).map((share) => [share, 1] as const);
  const cuts = joints.flatMap((joint) => [[joint - half * 2, 1], [joint, 1 - deep], [joint + half * 2, 1]] as const);
  return [...clear, ...cuts].sort(([a], [b]) => a - b);
}

const shaft = stoneOf(wornStone({
  sides: PILLAR_STONE.sides.fluted,
  profile: jointed(evenly(PILLAR_STONE.shaftSteps)).map(([share, kept]) => [share * 1.05 - 0.05, THICK * kept * (1 + entasis * Math.sin(share * Math.PI) - 0.12 * share)]),
  flutedAt: (height) => PILLAR_STONE.flute * (1 - PILLAR_STONE.worn * smoothstep(0.35, 0, height)),
  metresTall: PILLAR_STONE.commonMetres,
  own: 0.13,
}));

const BASE_PROFILE = [[0, 1], [0.34, 1], [0.38, 0.93], [0.5, 0.96], [0.6, 0.93], [0.68, 0.82], [0.78, 0.8], [0.88, 0.84], [1, 0.78]] as const;
const CAPITAL_PROFILE = [[0, 0.6], [0.14, 0.64], [0.18, 0.6], [0.3, 0.63], [0.55, 0.78], [0.66, 0.9], [0.7, 0.97], [1, 1]] as const;
const base = stoneOf(wornStone({ sides: PILLAR_STONE.sides.turned, profile: BASE_PROFILE.map(([share, wide]) => [baseHeight * share - 0.1, THICK * baseWide * wide]), own: 0.37 }));
const capital = stoneOf(wornStone({ sides: PILLAR_STONE.sides.turned, profile: CAPITAL_PROFILE.map(([share, wide]) => [capitalHeight * share - 0.05, THICK * capitalWide * wide]), own: 0.61 }));
const drum = stoneOf(lyingDown(wornStone({
  sides: PILLAR_STONE.sides.fluted,
  profile: evenly(PILLAR_STONE.drumSteps).map((share) => [share - 0.5, THICK * 0.95]),
  flutedAt: () => PILLAR_STONE.flute * PILLAR_STONE.worn,
  metresTall: PILLAR_STONE.drumMetres,
  own: 0.83,
})));
const standingStone = { motion: 'still', reachMetres: LANDMARKS.fadeEnd, plainFromMetres: PILLAR_STONE.nearMetres } as const;

export const SAND_SOLID_KINDS = ['pillar shaft', 'pillar base', 'pillar capital', 'fallen drum'] as const;
export type SandSolidKind = (typeof SAND_SOLID_KINDS)[number];

export const SAND_SOLIDS: SolidSet<SandSolidKind> = {
  'pillar shaft': { ...standingStone, stretches: { along: [0, 1, 0], longest: PILLARS.heightMax }, parts: [shaft] },
  'pillar base': { ...standingStone, parts: [base] },
  'pillar capital': { ...standingStone, parts: [capital] },
  'fallen drum': { ...standingStone, stretches: { along: [1, 0, 0], longest: PILLARS.drumLengthMax }, parts: [drum] },
};

const PILLAR_REACH = PILLARS.drumAwayMax + PILLARS.drumLengthMax / 2;

export const PILLAR_SAND: BiomeRules = {
  borders: [],
  elements: { 'sand pillar': { room: { stem: PILLARS.radius * PILLARS.baseWide, spread: PILLAR_REACH, from: 0, to: PILLARS.heightMax }, suits: [({ wet }) => wet === 0] } },
};

export const PILLAR_SEARCH = {
  directions: 6000,
  wellInsideField: 0.1,
  openSand: 0.85,
} as const;

export const PILLAR_FIELD_SALT = 82;
const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));

export function inPillarField(up: Vec3, seed: number, margin = 0): boolean {
  const scale = PLANET.radius / PILLARS.fieldMetres;
  return gradientNoise3(up[0] * scale, up[1] * scale, up[2] * scale, seed + PILLAR_FIELD_SALT) > PILLARS.fieldAbove + margin && isClearOfCanyon(up, seed);
}

export function nearestPillarField(from: Vec3, seed: number): Vec3 | undefined {
  let nearest: Vec3 | undefined;
  for (let index = 0; index < PILLAR_SEARCH.directions; index++) {
    const height = 1 - (2 * (index + 0.5)) / PILLAR_SEARCH.directions;
    const ring = Math.sqrt(1 - height * height);
    const up: Vec3 = [ring * Math.cos(index * GOLDEN_TURN), height, ring * Math.sin(index * GOLDEN_TURN)];
    if (nearest && dot(up, from) <= dot(nearest, from)) continue;
    if (!inPillarField(up, seed, PILLAR_SEARCH.wellInsideField)) continue;
    const rise = surfaceHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed);
    if (rise < TERRAIN.seaLevel + LANDMARK_GROUND.aboveSea) continue;
    const radius = PLANET.radius + rise;
    if (biomeAt([up[0] * radius, up[1] * radius, up[2] * radius], up, seed).sand > PILLAR_SEARCH.openSand) nearest = up;
  }
  return nearest;
}
