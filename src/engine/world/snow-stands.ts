/** @central What stands firm on the open snow: the trees of the thicket, camp fires, fire baskets and the street lamp beside each. They stand where the card scatters them (snow-wild.wgsl.ts), by the same lattice and the same chances, on ground that stands as far over the sea as the card asks for and in no cell beyond the edge of its face, so that flames burn on them (fires.ts) and hands and feet meet them where they are seen. A tree is a post as far up as its trunk stays over its own foot, and leaves give way, so a cypress or a bush, which is nothing but leaves, holds nobody. No plan keeps anybody away from a fire: its stones, logs and bars are felt as they are drawn and nothing else holds a body back, so whoever walks into one reaches the flames. */
import { madeOnce } from '../math/made-once.ts';
import { add, cross, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { dominantFace } from './cube-sphere.ts';
import { LAMP_POST_OUTLINE } from './garden-furniture.ts';
import { tangentBasis } from './garden-sites.ts';
import { gardenAt } from './garden.ts';
import { bladeDirection, cellOf, layoutOf, ownsBlade, projectOntoFace } from './grass-field.ts';
import { biomeOnGround } from './ground-kind.ts';
import { LAID_LIST, type LatticeCell, type Outline, type StandingSolid, type StandingSolids, topAmong } from './laid-list.ts';
import { type Planet, seaRadiusOf, surfaceRadius } from './planet.ts';
import { snowPlantsOf, snowStandAt, type SnowStandKind } from './snow-clear.ts';
import { SNOW_WILD, SNOW_WILD_LAYER, SNOW_WILD_SOLIDS } from './snow-flora.ts';
import { FULL_TURN } from './turns.ts';

export const SNOW_STANDS = { reach: 2, kept: 512, kneeHigh: 0.5 } as const;
export const FIRM_SNOW_TREES = ['violet pine', 'bent pine', 'plum crown', 'old plum'] as const;

export type FirmSnowTree = (typeof FIRM_SNOW_TREES)[number];
export type SnowStand<Kind extends string = SnowStandKind | FirmSnowTree> = StandingSolid<Kind> & { readonly size: number };

interface SetDown<Kind extends string> {
  readonly kind: Kind;
  readonly up: Vec3;
  readonly turn: number;
  readonly size: number;
}

function trunkOutline(tree: FirmSnowTree): Outline {
  const trunk = SNOW_WILD_SOLIDS[tree].parts.find(({ stance }) => stance === 'stands')!.shape.rings.slice(1, -1);
  const knee = trunk.find(({ at: [, high] }) => high > SNOW_STANDS.kneeHigh)!;
  const [x, , z] = knee.at;
  const reach = length(knee.wide as Vec3);
  const leaves = trunk.find(({ at: [ahead, high, aside] }) => high > SNOW_STANDS.kneeHigh && Math.hypot(ahead - x, aside - z) > reach) ?? trunk.at(-1)!;
  return { at: [x, z], half: [reach, reach], isRound: true, tall: leaves.at[1] };
}

const OUTLINES: Readonly<Record<SnowStand['kind'], readonly Outline[]>> = {
  'camp fire': [],
  'fire basket': [],
  'lamp post': LAMP_POST_OUTLINE,
  ...(Object.fromEntries(FIRM_SNOW_TREES.map((tree) => [tree, [trunkOutline(tree)]])) as unknown as Record<FirmSnowTree, readonly Outline[]>),
};

const outlinesOf = madeOnce(({ kind, size }: SnowStand): readonly Outline[] => OUTLINES[kind].map(({ at, half, isRound, tall }) => ({ at: [at[0] * size, at[1] * size], half: [half[0] * size, half[1] * size], isRound, tall: tall * size })));

const isFirm = (kind: string): kind is FirmSnowTree => (FIRM_SNOW_TREES as readonly string[]).includes(kind);

function rootedOn(planet: Planet, seed: number): <Kind extends string>(stands: SetDown<Kind>) => SnowStand<Kind> | undefined {
  const { radius } = planet.recipe.shape;
  return ({ kind, up, turn, size }) => {
    const ground = surfaceRadius(planet, up);
    if (ground < seaRadiusOf(planet) + SNOW_WILD.aboveSea || gardenAt(scale(up, radius), seed).ground !== 'outside' || biomeOnGround(planet, up).snow < SNOW_WILD.snowAtLeast) return undefined;
    const [east, north] = tangentBasis(up);
    const ahead = add(scale(east, Math.cos(turn * FULL_TURN)), scale(north, Math.sin(turn * FULL_TURN)));
    return { kind, size, long: 1, foot: scale(up, ground), up, ahead, aside: cross(up, ahead) };
  };
}

type Lattice = ReturnType<typeof layoutOf>;

const ownPlaceOf = (layout: Lattice, [x, y, face]: LatticeCell): Vec3 | undefined => {
  const up = bladeDirection(face, x, y, 0.5, 0.5, layout) as Vec3;
  return ownsBlade(face, up) ? up : undefined;
};

export function snowStandOn(planet: Planet, seed: number): (...cell: LatticeCell) => SnowStand<SnowStandKind> | undefined {
  const layout = layoutOf(SNOW_WILD_LAYER, planet.recipe.shape.radius);
  const [standAt, rooted] = [snowStandAt(seed), rootedOn(planet, seed)];
  return (...cell) => {
    const stand = standAt(...cell);
    const up = stand && ownPlaceOf(layout, cell);
    return up && rooted({ ...stand, size: 1, up });
  };
}

function snowTreeOn(planet: Planet, seed: number): (...cell: LatticeCell) => SnowStand<FirmSnowTree> | undefined {
  const layout = layoutOf(SNOW_WILD_LAYER, planet.recipe.shape.radius);
  const [plantAt, rooted] = [snowPlantsOf(seed), rootedOn(planet, seed)];
  return (...cell) => {
    const plant = plantAt(...cell);
    return plant && isFirm(plant.kind) && ownPlaceOf(layout, cell) ? rooted({ kind: plant.kind, up: normalize(plant.at), turn: plant.turn, size: plant.size }) : undefined;
  };
}

export function createSnowStands(planet: Planet, seed: number): StandingSolids {
  const layout = layoutOf(SNOW_WILD_LAYER, planet.recipe.shape.radius);
  const [standOn, treeOn] = [snowStandOn(planet, seed), snowTreeOn(planet, seed)];
  const round = new Map<string, readonly SnowStand[]>();
  const reach = Math.ceil((LAID_LIST.binMetres * Math.sqrt(3) + LAID_LIST.looksOn + SNOW_STANDS.reach) / SNOW_WILD_LAYER.spacing);
  const steps = Array.from({ length: 2 * reach + 1 }, (_, nth) => nth - reach);
  const standIn = (x: number, y: number, face: number): readonly SnowStand[] => {
    const stand = standOn(x, y, face) ?? treeOn(x, y, face);
    return stand ? [stand] : [];
  };
  const standsRound = (column: number, row: number, face: number): readonly SnowStand[] => {
    const name = `${face} ${column} ${row}`;
    const known = round.get(name);
    if (known) return known;
    if (round.size >= SNOW_STANDS.kept) round.clear();
    const stands = steps.flatMap((x) => steps.flatMap((y) => standIn(column + x, row + y, face)));
    round.set(name, stands);
    return stands;
  };
  const near = (position: Vec3): readonly SnowStand[] => {
    const up = normalize(position);
    const face = dominantFace(up);
    const { s, t } = projectOntoFace(face, up)!;
    return standsRound(cellOf(s, layout), cellOf(t, layout), face);
  };
  return { near, topAt: topAmong(near, outlinesOf) };
}
