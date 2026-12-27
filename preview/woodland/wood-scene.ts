/** @central The sunlit wood: one stream winds the trail around the giants, the crowns share the sky, the giants and stones are laid along the banks, and the undergrowth is sown by its likings. The recipe is all there is to change to make another wood. */
import { scale } from '../../src/engine/math/vec3.ts';
import { smoothstep } from '../../src/engine/math/smoothstep.ts';
import { gradientNoise3 } from '../../src/engine/world/noise.ts';
import { sowBiome } from '../../src/engine/world/placement-rules.ts';
import { type Dice, diceOf } from '../../src/engine/world/sanctuary-plan.ts';
import { awayFrom, crownsThatKeepApart, type Flat, inDrifts, likes, meandering, near, parted, proposedBy, rulesOf, type Site, type Species, trailFrom } from '../../src/engine/world/woodland/index.ts';
import type { Eye, Look, Wood } from './drawing.ts';
import { createParts, type Paint } from './parts.ts';
import { GROW, PAINTS, type PlantName } from './plants.ts';
import { girthOf, growCrown, layLog, layStone, mossUp, raiseTrunk, spineOf, type Trunk } from './trees.ts';

const SEED = 11;
const WIDE = 21;
const FROM = -9;
const UNTIL = 44;
const CANOPY: Paint = [0.085, 0.115, 0.018];

const low = (stem: number, spread: number, to: number) => ({ stem, spread, from: 0, to });
const OPEN = [awayFrom('toTrail', 0.75, 1.15)] as const;

export const UNDERGROWTH = {
  amber: { room: { stem: 0.25, spread: 0.75, from: 0.3, to: 1.4 }, suits: [], sizes: [1.6, 2.9], perSquare: 0.6, likes: [awayFrom('toTrail', 3, 4.6), awayFrom('toTrunk', 0.8, 1.6), inDrifts(9, 0.6, 20)] },
  bush: { room: { stem: 0.15, spread: 0.6, from: 0.1, to: 0.9 }, suits: [], sizes: [0.9, 1.9], perSquare: 1.6, likes: [awayFrom('toTrail', 1.9, 3.2), inDrifts(5, 0.8, 21)] },
  fern: { room: low(0.05, 0.42, 0.6), suits: [], sizes: [0.6, 1.15], perSquare: 2.4, likes: [...OPEN, awayFrom('toTrail', 1, 1.9), likes('light', 0.55, 0.5), inDrifts(4.5, 0.75, 22)] },
  shadeFern: { room: low(0.05, 0.42, 0.6), suits: [], sizes: [0.6, 1.2], perSquare: 2.4, likes: [...OPEN, awayFrom('toTrail', 1, 1.9), likes('light', 0.1, 0.35)] },
  lupin: { room: low(0.04, 0.11, 0.4), suits: [], sizes: [0.7, 1.25], perSquare: 6, likes: [...OPEN, near('toTrail', 3.4, 5.5), inDrifts(2.6, 0.32, 23)] },
  rosy: { room: low(0.04, 0.11, 0.4), suits: [], sizes: [0.6, 1.1], perSquare: 5, likes: [...OPEN, near('toTrail', 3.4, 6), inDrifts(2.4, 0.22, 24)] },
  redbell: { room: low(0.05, 0.16, 0.5), suits: [], sizes: [0.45, 0.75], perSquare: 8, likes: [...OPEN, near('toTrail', 2.4, 4), inDrifts(3, 0.42, 25)] },
  trillium: { room: low(0.05, 0.2, 0.5), suits: [], sizes: [0.36, 0.55], perSquare: 7, likes: [...OPEN, near('toTrail', 2.2, 3.4), inDrifts(2.2, 0.42, 26)] },
  susan: { room: low(0.05, 0.2, 0.6), suits: [], sizes: [0.45, 0.65], perSquare: 6, likes: [...OPEN, near('toTrail', 2.2, 3.2), inDrifts(2, 0.3, 27)] },
  broadleaf: { room: low(0.05, 0.26, 0.4), suits: [], sizes: [0.4, 0.75], perSquare: 6, likes: [...OPEN, near('toTrail', 4, 7)] },
  grass: { room: low(0.03, 0.09, 0.5), suits: [], sizes: [0.35, 0.85], perSquare: 16, likes: [awayFrom('toTrail', 0.6, 1.3), likes('light', 0.8, 0.5), inDrifts(3, 0.5, 28)] },
  cover: { room: low(0.02, 0.09, 0.12), suits: [], sizes: [0.24, 0.5], perSquare: 34, likes: [awayFrom('toTrail', 0.35, 1.1)] },
} as const satisfies Record<PlantName, Species>;

const GIANTS: readonly { readonly at: Flat; readonly girth: number; readonly tall: number; readonly lean: number; readonly leanWay: number; readonly bends: number }[] = [
  { at: [2.9, -4.6], girth: 0.72, tall: 19, lean: 0.02, leanWay: 0, bends: 0.2 },
  { at: [-4.6, 0.5], girth: 0.55, tall: 15, lean: 0.2, leanWay: 0.4, bends: 0.9 },
  { at: [3.4, 6.5], girth: 0.6, tall: 14, lean: 0.24, leanWay: 2.6, bends: -1.1 },
  { at: [-2.6, 11.5], girth: 0.7, tall: 19, lean: 0.03, leanWay: 1, bends: 0.3 },
  { at: [6.6, 13.5], girth: 0.62, tall: 18, lean: 0.03, leanWay: 2, bends: 0.2 },
];

export const WOOD_LOOK: Look = {
  sunWay: [-0.47, 0.42, 0.776], sun: [10.5, 6.9, 3.4], sunInAir: 0.27, sunShows: 1,
  skyHigh: [0.2, 0.29, 0.36], skyLow: [0.19, 0.17, 0.09], skyShows: 0.62,
  mist: { thick: 0.026, tall: 5, reach: 46, aloft: 0.12, grain: 0.55 },
  lamp: [0, 0, 0], lampInAir: 0, hours: [0.3, 0.7, 0, 0],
  tones: { shade: [1, 1, 0.9], middle: [1.04, 1, 0.82], light: [1.05, 1, 0.84] },
  exposure: 0.72, glow: 0.07, rich: 1, vignette: 0.42, wind: 1, shadeHalf: 27, shadeMiddle: [0, 4, 17],
};

export function growWood(): { readonly wood: Wood; readonly views: Readonly<Record<string, Eye>>; readonly counted: Readonly<Record<string, number>> } {
  const dice = diceOf(SEED, 1);
  const parts = createParts();
  const stream = parted(meandering({ toward: [0, 1], metres: 11, swing: 0.42, seed: SEED }), GIANTS.map(({ at, girth }) => ({ at, radius: girth * 1.9, parts: 2.4 })));
  const trail = trailFrom(stream, [0.4, FROM - 3], UNTIL - FROM + 22);
  const heightAt = (x: number, z: number): number => {
    const away = trail.metresTo(x, z);
    const bank = smoothstep(1, 5.5, away) * (1.25 + 1.3 * gradientNoise3(x / 9, 0.5, z / 9, 31)) + 0.14 * Math.max(0, away - 4);
    return bank + 0.1 * gradientNoise3(x / 2.1, 0.5, z / 2.1, 32) - 0.12 * (1 - smoothstep(0.3, 1.1, away));
  };
  const others = Array.from({ length: 900 }, (): Flat => [(dice() * 2 - 1) * WIDE, FROM + dice() * (UNTIL - FROM)]).reduce<Flat[]>((kept, at) => {
    const isFree = trail.metresTo(...at) > 2.6 && [...kept, ...GIANTS.map((giant) => giant.at)].every((other) => Math.hypot(at[0] - other[0], at[1] - other[1]) > 5.1);
    return isFree ? [...kept, at] : kept;
  }, []);
  const trunkAt = ([x, z]: Flat, rest: Omit<Trunk, 'foot' | 'own'>): Trunk => ({ ...rest, foot: [x, heightAt(x, z), z], own: dice() });
  const trunks = [
    ...GIANTS.map(({ at, ...rest }) => trunkAt(at, rest)),
    ...others.map((at) => trunkAt(at, { girth: 0.26 + 0.34 * dice(), tall: 14 + 6 * dice(), lean: 0.05 * dice(), leanWay: dice() * 6, bends: 0.5 * (dice() - 0.5) })),
  ];
  const crowns = crownsThatKeepApart(trunks.map((trunk) => {
    const [x, , z] = spineOf(trunk)(0.85);
    const [first, second] = [dice() * 6, dice() * 6];
    return { at: [x, z], tall: trunk.tall, core: 0.7, reach: (angle) => 3.7 + trunk.girth * 2.4 + 0.7 * Math.sin(angle * 2 + first) + 0.45 * Math.sin(angle * 5 + second) };
  }));
  const lightAt = (x: number, z: number): number => {
    const { sunWay } = WOOD_LOOK;
    const hits = [9, 12, 15].filter((height) => {
      const [px, pz] = [x + (sunWay[0] / sunWay[1]) * height, z + (sunWay[2] / sunWay[1]) * height];
      return crowns.some((crown) => crown.holds(px, pz));
    }).length;
    return 1 - hits / 3;
  };
  const siteAt = (x: number, z: number): Site => ({
    x, z, toTrail: trail.metresTo(x, z), toTrunk: trunks.reduce((least, { foot, girth }) => Math.min(least, Math.hypot(x - foot[0], z - foot[2]) - girth), 99),
    light: lightAt(x, z), wet: 0.5, slope: Math.hypot(heightAt(x + 0.3, z) - heightAt(x - 0.3, z), heightAt(x, z + 0.3) - heightAt(x, z - 0.3)) / 0.6,
  });

  parts.sheet(150, 190, (column, row) => {
    const [x, z] = [(column / 75 - 1) * (WIDE + 3), FROM - 2 + (row / 190) * (UNTIL - FROM + 5)];
    return [x, heightAt(x, z), z];
  }, ([x, , z]) => {
    const worn = 1 - smoothstep(0.5, 1.3, trail.metresTo(x, z) + 0.4 * gradientNoise3(x, 0.5, z, 33));
    return [0.05 + 0.13 * worn, 0.038 + 0.066 * worn, 0.018 + 0.02 * worn];
  });
  trunks.forEach((trunk, index) => {
    raiseTrunk(parts, trunk);
    const isNear = index < GIANTS.length || trunk.foot[2] < 22;
    mossUp(parts, trunk, isNear ? 2600 : 300, trunk.lean > 0.1 ? 8 : 3.2, -0.6, dice);
    growCrown(parts, trunk, crowns[index]!, trunk.foot[2] < 24 ? 8200 : 3400, CANOPY, dice);
    if (trunk.lean > 0.1) [0.12, 0.2, 0.28, 0.37].forEach((share) => {
      const [x, y, z] = spineOf(trunk)(share);
      GROW.fern(parts, [x, y + girthOf(trunk)(share, 0) * 0.8, z], 0.42, dice() * 6, dice);
    });
  });
  Array.from({ length: 52000 }, () => 0).forEach(() => {
    const isAhead = dice() < 0.3;
    const [x, z] = [isAhead ? (dice() * 2 - 1) * WIDE : (dice() < 0.5 ? -1 : 1) * (8.5 + dice() * 12), isAhead ? 30 + dice() * 14 : 2 + dice() * 42];
    const high = 7 * dice() ** 1.5;
    const clump = gradientNoise3(x / 2.4, high / 1.7, z / 2.4, 35);
    if (trail.metresTo(x, z) < 6.5 && !isAhead || clump < high * 0.035 - 0.12) return;
    const [turn, tone, hue] = [dice() * 6.28, 0.6 + 0.8 * dice(), gradientNoise3(x / 5, high / 6, z / 5, 36)];
    parts.leaf({ at: [x, heightAt(x, z) + high, z], along: [Math.cos(turn), dice() - 0.6, Math.sin(turn)], normal: [dice() - 0.5, 0.8, dice() - 0.5], long: 0.22 + 0.2 * dice(), wide: 0.17, paint: scale(hue > 0.18 ? PAINTS.amber : hue > 0 ? PAINTS.gold : PAINTS.fern, tone), open: 0.3 + 0.7 * dice(), sways: 0.35 });
  });
  const shelf = trunks[0]!;
  Array.from({ length: 9 }, (_, index) => index).forEach((index) => {
    const [height, angle] = [1.5 + 0.14 * index + 0.1 * dice(), 2.5 + 0.35 * (dice() - 0.5) + (index % 3) * 0.2];
    const girth = girthOf(shelf)(height / shelf.tall, 0);
    parts.stone([shelf.foot[0] + Math.cos(angle) * girth, shelf.foot[1] + height, shelf.foot[2] + Math.sin(angle) * girth], [0.15, 0.025, 0.11], angle, [0.3, 0.2, 0.12], () => 1);
  });
  const stones = trail.points.flatMap((point, index): { readonly at: Flat; readonly size: number }[] => {
    if (index % 4 || dice() < 0.3) return [];
    const size = 0.25 + 0.85 * dice() ** 2.2;
    const next = trail.points[index + 1] ?? point;
    const [side, away] = [dice() < 0.5 ? -1 : 1, 1.35 + size + dice() * 1.6];
    const at: Flat = [point[0] + side * (next[1] - point[1]) * 2 * away, point[1] - side * (next[0] - point[0]) * 2 * away];
    return [{ at, size }];
  }).reduce<{ readonly at: Flat; readonly size: number }[]>((kept, stone) => (trail.metresTo(...stone.at) > stone.size + 0.9 && siteAt(...stone.at).toTrunk > stone.size + 0.5 && kept.every((other) => Math.hypot(stone.at[0] - other.at[0], stone.at[1] - other.at[1]) > stone.size + other.size) ? [...kept, stone] : kept), []);
  stones.forEach(({ at: [x, z], size }) => layStone(parts, [x, heightAt(x, z) + size * 0.2, z], size, dice() * 6, dice()));
  const bridge = trail.points.findIndex(([, z]) => z > 17);
  const [bx, bz] = trail.points[bridge]!;
  layLog(parts, [bx - 5.2, heightAt(bx - 5.2, bz + 1.5) + 0.5, bz + 1.5], [bx + 4.6, heightAt(bx + 4.6, bz - 0.8) + 2.3, bz - 0.8], 0.34, dice);

  const isStone = (x: number, z: number): boolean => stones.some(({ at, size }) => Math.hypot(x - at[0], z - at[1]) < size * 0.9);
  const spot = (roll: Dice): Flat => {
    const [x, z] = trail.points[Math.floor(roll() * (trail.points.length - 1))]!;
    const [away, turn] = [9 * roll() ** 0.8, roll() * 2 * Math.PI];
    return [x + Math.cos(turn) * away, z + Math.sin(turn) * away];
  };
  const placed = sowBiome(rulesOf(UNDERGROWTH), proposedBy(UNDERGROWTH, { squareMetres: 640, spot, siteAt }, SEED))
    .filter(({ spot: [x, , z], size }) => !isStone(x, z) && siteAt(x, z).toTrunk > 0.25 * size && z > FROM - 1 && z < UNTIL);
  placed.forEach(({ kind, spot: [x, , z], size }) => GROW[kind as PlantName](parts, [x, heightAt(x, z) - 0.02, z], size, dice() * 6.28, dice));
  Array.from({ length: 9000 }, () => spot(dice)).forEach(([x, z]) => {
    const turn = dice() * 6.28;
    parts.leaf({ at: [x, heightAt(x, z) + 0.012, z], along: [Math.cos(turn), 0.1, Math.sin(turn)], normal: [0, 1, 0], long: 0.05 + 0.05 * dice(), wide: 0.04, paint: dice() < 0.2 ? PAINTS.gold : PAINTS.litter, open: 0.8, sways: 0 });
  });
  Array.from({ length: 420 }, () => 0).forEach(() => {
    const [x, z] = spot(dice);
    parts.leaf({ at: [x, heightAt(x, z) + 0.4 + 3.5 * dice(), z], along: [1, 0, 0], normal: [0, 1, 0], long: 0.0035, wide: 0, paint: [1, 0.75, 0.4], shape: 'spark', glow: 0.03 + 0.09 * dice(), sways: 0.5 });
  });
  const on = (metres: number, high: number, aside = 0): [number, number, number] => {
    const [x, z] = trail.points[Math.round((metres + 3) / 0.5)]!;
    return [x + aside, heightAt(x + aside, z) + high, z];
  };
  const blooms = placed.filter(({ kind }) => ['trillium', 'susan', 'redbell'].includes(kind));
  const [bloomX, bloomZ] = blooms.filter(({ kind, spot: [, , z] }) => kind === 'trillium' && z > 4 && z < 20).map(({ spot: [x, , z] }) => ({ at: [x, z] as Flat, thick: blooms.filter((other) => Math.hypot(other.spot[0] - x, other.spot[2] - z) < 1).length })).reduce((best, each) => (each.thick > best.thick ? each : best)).at;
  return {
    wood: { parts, look: WOOD_LOOK, lamps: [] },
    views: {
      path: { from: on(4.5, 1.75), to: on(16, 1.5), wide: 0.62, focus: 9, blur: 0.55 },
      crowns: { from: on(17, 1.2), to: on(18.5, 9), up: [1, 0, 0], wide: 1.05, focus: 12, blur: 0 },
      flowers: { from: [bloomX + 0.35, heightAt(bloomX, bloomZ) + 0.62, bloomZ - 1.35], to: [bloomX - 0.1, heightAt(bloomX, bloomZ) + 0.5, bloomZ + 0.6], wide: 0.62, focus: 1.35, blur: 0.9 },
      above: { from: on(8, 8.5, 3.5), to: on(15, 0), wide: 0.75, focus: 11, blur: 0.4 },
    },
    counted: placed.reduce<Record<string, number>>((counts, { kind }) => ({ ...counts, [kind]: (counts[kind] ?? 0) + 1 }), { trunks: trunks.length, stones: stones.length }),
  };
}
