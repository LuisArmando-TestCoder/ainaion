/** @central Every fire that stands in the world, asked for by place: which flames burn near a point, nearest first. Sown land is learnt one patch at a call, from the asker outward, so no step ever pays for a whole neighbourhood. What is built hands over its flames once; what is sown on the graphics card is found again on the same lattice, a patch of land at a time. Whoever draws fire and whoever may step into it ask the same list, so what is seen is what burns. */
import { type Flame, kindledAt } from '../mappings/fire/index.ts';
import { anyPerpendicular, cross, distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { BuiltFrame } from './bridges/bridge-ground.ts';
import { worldOfFrame } from './bridges/index.ts';
import { CAMP_FIRE_FLAMES, FIRE_BASKET_FLAMES } from './fire.ts';
import { dominantFace } from './cube-sphere.ts';
import { gardenAt } from './garden.ts';
import { bladeDirection, cellOf, layoutOf, projectOntoFace } from './grass-field.ts';
import { biomeOnGround } from './ground-kind.ts';
import { type Planet, surfaceRadius } from './planet.ts';
import { SNOW_WILD, SNOW_WILD_LAYER } from './snow-flora.ts';
import { snowFireAt } from './snow-clear.ts';
import { type LaidPlace, THING_ROW_FLOATS } from './laid-things.ts';

export const STANDING_FIRES = { seenPerMetreTall: 620, indoors: 75, outdoors: 240, passing: 1500, sownWithin: 130, patchCells: 16, patchesKept: 400, learnsAtOnce: 1 } as const;

export interface StandingFires {
  readonly near: (at: Vec3, within?: number) => readonly Flame[];
}

const metresSeen = ({ tall }: Flame): number => tall * STANDING_FIRES.seenPerMetreTall;

export const builtFires = (flames: readonly Flame[], farthest: number): StandingFires => ({
  near: (at, within = farthest) => flames.filter((flame) => distanceBetween(flame.from, at) < Math.min(within, farthest, metresSeen(flame))),
});

const GOLDEN_SHARE = 0.618034;

export function laidFires(places: readonly LaidPlace[], rows: () => Float32Array, farthest: number): StandingFires {
  const burning = places
    .flatMap(({ frame, things }) => things.map(({ flames = [] }) => ({ frame, flames })))
    .flatMap(({ frame, flames }, thing) => flames.map((flame) => ({ frame, flame, thing })));
  const placeNow = (thing: number): ((spot: Vec3) => Vec3) => {
    const [homeX, homeY, homeZ, turn, x, y, z] = rows().subarray(thing * THING_ROW_FLOATS) as unknown as readonly [number, number, number, number, number, number, number];
    const [across, along] = [Math.cos(turn), Math.sin(turn)];
    return ([ahead, up, aside]) => [x + (ahead - homeX) * across - (aside - homeZ) * along, y + up - homeY, z + (ahead - homeX) * along + (aside - homeZ) * across];
  };
  const flameNow = ({ frame, flame, thing }: (typeof burning)[number]): Flame => {
    const now = placeNow(thing);
    return { ...kindledAt(flame, (spot) => worldOfFrame(frame, now(spot))), own: (thing * GOLDEN_SHARE) % 1 };
  };
  return { near: (at, within) => builtFires(burning.map(flameNow), farthest).near(at, within) };
}

export const passingFires = (flames: () => readonly Flame[]): StandingFires => ({ near: (at, within) => builtFires(flames(), STANDING_FIRES.passing).near(at, within) });

export function snowFires(planet: Planet, seed: number): StandingFires {
  const { radius } = planet.recipe.shape;
  const layout = layoutOf(SNOW_WILD_LAYER, radius);
  const fireAt = snowFireAt(seed);
  const reach = Math.ceil(STANDING_FIRES.sownWithin / (SNOW_WILD_LAYER.spacing * STANDING_FIRES.patchCells));
  const burningAt = (x: number, y: number, face: number): readonly Flame[] => {
    const sown = fireAt(x, y, face);
    if (!sown) return [];
    const up = bladeDirection(face, x, y, 0.5, 0.5, layout) as Vec3;
    const ground = surfaceRadius(planet, up);
    if (ground < planet.recipe.shape.radius + SNOW_WILD.aboveSea || gardenAt(scale(up, radius), seed).ground !== 'outside' || biomeOnGround(planet, up).snow < SNOW_WILD.snowAtLeast) return [];
    const ahead = anyPerpendicular(up);
    const frame: BuiltFrame = { foot: scale(up, ground), up, ahead, aside: cross(up, ahead) };
    return (sown === 'camp fire' ? CAMP_FIRE_FLAMES : FIRE_BASKET_FLAMES).map((flame) => kindledAt(flame, (spot) => worldOfFrame(frame, spot)));
  };
  const patches = new Map<string, readonly Flame[]>();
  const cells = Array.from({ length: STANDING_FIRES.patchCells }, (_, nth) => nth);
  const sownIn = (column: number, row: number, face: number): readonly Flame[] =>
    cells.flatMap((x) => cells.flatMap((y) => burningAt(column * cells.length + x, row * cells.length + y, face)));
  const steps = Array.from({ length: 2 * reach + 1 }, (_, nth) => nth - reach);
  const nearestFirst = steps.flatMap((x) => steps.map((y) => [x, y] as const)).toSorted((one, other) => Math.hypot(...one) - Math.hypot(...other));
  const learn = (name: string, column: number, row: number, face: number): readonly Flame[] => {
    if (patches.size >= STANDING_FIRES.patchesKept) patches.clear();
    const flames = sownIn(column, row, face);
    patches.set(name, flames);
    return flames;
  };
  return {
    near: (at, within = STANDING_FIRES.sownWithin) => {
      const up = normalize(at);
      const face = dominantFace(up);
      const { s, t } = projectOntoFace(face, up)!;
      const [column, row] = [s, t].map((share) => Math.floor(cellOf(share, layout) / cells.length)) as [number, number];
      const farthest = Math.min(within, STANDING_FIRES.sownWithin);
      let toLearn: number = STANDING_FIRES.learnsAtOnce;
      return nearestFirst.flatMap(([x, y]) => {
        const name = `${face} ${column + x} ${row + y}`;
        const flames = patches.get(name) ?? (toLearn-- > 0 ? learn(name, column + x, row + y, face) : []);
        return flames.filter(({ from }) => distanceBetween(from, at) < farthest);
      });
    },
  };
}

export const allFires = (fires: readonly StandingFires[]): StandingFires => ({
  near: (at, within) => fires.flatMap(({ near }) => near(at, within)).map((flame) => ({ flame, metres: distanceBetween(flame.from, at) })).toSorted((a, b) => a.metres - b.metres).map(({ flame }) => flame),
});
