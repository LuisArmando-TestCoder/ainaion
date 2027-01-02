/** @central What people have set down on the open snow: camp fires, fire baskets and the street lamp beside each. They stand where the card scatters them (snow-wild.wgsl.ts), by the same lattice and the same chances, so that flames burn on them (fires.ts) and hands and feet meet them where they are seen. No plan keeps anybody away from a fire: its stones, logs and bars are felt as they are drawn and nothing else holds a body back, so whoever walks into one reaches the flames. */
import { lastAsked } from '../math/made-once.ts';
import { add, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { dominantFace } from './cube-sphere.ts';
import { LAMP_POST_OUTLINE } from './garden-furniture.ts';
import { tangentBasis } from './garden-sites.ts';
import { gardenAt } from './garden.ts';
import { bladeDirection, cellOf, layoutOf, ownsBlade, projectOntoFace } from './grass-field.ts';
import { biomeOnGround } from './ground-kind.ts';
import { LAID_LIST, type LatticeCell, type Outline, cellKey, type StandingSolid, type StandingSolids, topAmong } from './laid-list.ts';
import { type Planet, surfaceRadius } from './planet.ts';
import { snowStandAt, type SnowStandKind } from './snow-clear.ts';
import { SNOW_WILD, SNOW_WILD_LAYER } from './snow-flora.ts';
import { FULL_TURN } from './turns.ts';

export const SNOW_STANDS = { reach: 2 } as const;

export type SnowStand = StandingSolid<SnowStandKind>;

const OUTLINES: Readonly<Record<SnowStandKind, readonly Outline[]>> = {
  'camp fire': [],
  'fire basket': [],
  'lamp post': LAMP_POST_OUTLINE,
};

export function snowStandOn(planet: Planet, seed: number): (...cell: LatticeCell) => SnowStand | undefined {
  const { radius } = planet.recipe.shape;
  const layout = layoutOf(SNOW_WILD_LAYER, radius);
  const standAt = snowStandAt(seed);
  return (x, y, face) => {
    const stand = standAt(x, y, face);
    if (!stand) return undefined;
    const up = bladeDirection(face, x, y, 0.5, 0.5, layout) as Vec3;
    if (!ownsBlade(face, up)) return undefined;
    const ground = surfaceRadius(planet, up);
    if (ground < radius + SNOW_WILD.aboveSea || gardenAt(scale(up, radius), seed).ground !== 'outside' || biomeOnGround(planet, up).snow < SNOW_WILD.snowAtLeast) return undefined;
    const [east, north] = tangentBasis(up);
    const turn = stand.turn * FULL_TURN;
    const ahead = add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn)));
    return { kind: stand.kind, long: 1, foot: scale(up, ground), up, ahead, aside: cross(up, ahead) };
  };
}

export function createSnowStands(planet: Planet, seed: number): StandingSolids {
  const layout = layoutOf(SNOW_WILD_LAYER, planet.recipe.shape.radius);
  const standOn = snowStandOn(planet, seed);
  const found = new Map<number, SnowStand>();
  const reach = Math.ceil((LAID_LIST.binMetres * Math.sqrt(3) + LAID_LIST.looksOn + SNOW_STANDS.reach) / SNOW_WILD_LAYER.spacing);
  const steps = Array.from({ length: 2 * reach + 1 }, (_, nth) => nth - reach);
  const standIn = (cell: LatticeCell): readonly SnowStand[] => {
    const key = cellKey(cell);
    const stand = found.get(key) ?? standOn(...cell);
    if (!stand) return [];
    found.set(key, stand);
    return [stand];
  };
  const near = lastAsked((position: Vec3): readonly SnowStand[] => {
    const up = normalize(position);
    const face = dominantFace(up);
    const { s, t } = projectOntoFace(face, up)!;
    const [column, row] = [cellOf(s, layout), cellOf(t, layout)];
    return steps.flatMap((x) => steps.flatMap((y) => standIn([column + x, row + y, face])));
  });
  return { near, topAt: topAmong(near, ({ kind }) => OUTLINES[kind]) };
}
