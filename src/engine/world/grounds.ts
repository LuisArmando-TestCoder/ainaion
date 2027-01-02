/** @central The names of every ground there is, and which of them lie under a place. `GroundName` is put together from the lists the engine already keeps: the kinds of ground a foot can meet, the grass that grows on each of them, every way earth is laid open, and the grounds that are only told apart by eye. Whatever a ground must say, how it looks (gpu/shaders/grounds.ts) or what a thrust tears from it, is a record over these names, so a new ground does not compile until it has said all of it. `groundsAt` splits the coarse mix a foot knows into the shares of the names, and hands the shares it was given on unchanged in sum. */
import { PLACELESS, type Place } from '../mappings/places/index.ts';
import { scale, type Vec3 } from '../math/vec3.ts';
import { biomeOnGround, groundFacing, type GroundKind, type GroundMix, sharesIn } from './ground-kind.ts';
import { landPlaceOf } from './land-place.ts';
import { smoothstep } from './noise.ts';
import type { Paint } from './meadow-paint.ts';
import { type Planet, surfaceRadius } from './planet.ts';
import { mostOf } from './planet-recipe.ts';
import { wildTurfAt, type WildGround } from './wild-turf.ts';

export const DRAWN_GROUNDS = ['cave floor', 'sod on stone', 'salt crust', 'cliff', 'striped range'] as const;
export const EARTHS = ['path', 'turf', 'bed', 'torn', 'dug'] as const;

export type Earth = (typeof EARTHS)[number];
export type GroundName = GroundKind | `grass on ${WildGround}` | `earth, ${Earth}` | (typeof DRAWN_GROUNDS)[number];
export type MatterName = GroundName | 'water';
export type MatterShares = Readonly<Partial<Record<MatterName, number>>>;

export interface MatterHere {
  readonly matter: MatterShares;
  readonly place: Place;
  readonly earth?: Paint | undefined;
}

export const CLIFF_FROM = [0.2, 0.4] as const;
export const TROD_WITHIN = [0.5, 1.4] as const;

export const mattersIn = (shares: MatterShares): readonly (readonly [MatterName, number])[] => Object.entries(shares) as unknown as readonly (readonly [MatterName, number])[];
export const asMatter = (matter: MatterShares): MatterHere => ({ matter, place: PLACELESS });

const present = (shares: MatterShares): MatterShares => Object.fromEntries(mattersIn(shares).filter(([, share]) => share > 0));
const partOf = (part: number, whole: number): number => (whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0);

export function groundsAt(planet: Planet, up: Vec3, mix: GroundMix, pathMetres: number): MatterHere {
  const { recipe, seed } = planet;
  const radius = surfaceRadius(planet, up);
  const at = scale(up, radius);
  const facing = groundFacing(planet, up);
  const biome = biomeOnGround(planet, up);
  const steepness = 1 - (facing[0] * up[0] + facing[1] * up[1] + facing[2] * up[2]);
  const wild = wildTurfAt(recipe, biome, { up, steepness, height: radius - recipe.shape.radius }, seed);
  const grassOn = { sand: partOf(wild.sand, biome.sand), snow: partOf(wild.snow, biome.snow), rock: partOf(wild.rock, biome.rock) };
  const salty = mostOf(recipe.cover.salt, up, seed);
  const striped = recipe.stripes ? mostOf(recipe.cover.bare, up, seed) : 0;
  const steep = smoothstep(...CLIFF_FROM, steepness);
  const trod = 1 - smoothstep(...TROD_WITHIN, pathMetres);
  const stony = (name: 'rock' | 'gravel', share: number): MatterShares => {
    const bare = share * (1 - salty) * (1 - grassOn.rock);
    return { 'salt crust': share * salty, 'grass on rock': share * (1 - salty) * grassOn.rock, 'striped range': bare * striped, cliff: bare * (1 - striped) * steep, [name]: bare * (1 - striped) * (1 - steep) };
  };
  const named: Readonly<Record<GroundKind, (share: number) => MatterShares>> = {
    sand: (share) => ({ sand: share * (1 - grassOn.sand), 'grass on sand': share * grassOn.sand }),
    snow: (share) => ({ snow: share * (1 - grassOn.snow), 'grass on snow': share * grassOn.snow }),
    grass: (share) => ({ grass: share * (1 - trod), 'earth, path': share * trod }),
    rock: (share) => stony('rock', share),
    gravel: (share) => stony('gravel', share),
    wood: (share) => ({ wood: share }),
  };
  return { matter: present(Object.assign({}, ...sharesIn(mix).map(([kind, share]) => named[kind](share))) as MatterShares), place: landPlaceOf(planet, at, facing, biome), earth: recipe.pathEarth };
}
