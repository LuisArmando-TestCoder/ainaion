/** @central Tells where the open snow stands empty. The trees, fires and lamps of the snow are scattered on the GPU; this asks the same lattice with the same chances, so that something as large as a ship never comes down on a lamp post. It reads the lattice only and may call a spot taken that the biome leaves bare. */
import { add, anyPerpendicular, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { dominantFace } from './cube-sphere.ts';
import { bladeDirection, cellOf, layoutOf, projectOntoFace } from './grass-field.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';
import type { Clearance } from './forest.ts';
import { SNOW_BUSHES, SNOW_TREES, SNOW_WILD, SNOW_WILD_LAYER, type SnowWildKind } from './snow-flora.ts';
import { PLANET } from './terrain-params.ts';

export const SNOW_CLEAR = { treeMetres: 9 } as const;

const layout = layoutOf(SNOW_WILD_LAYER, PLANET.radius);
const unitOf = (hash: number): number => (hash & 0xffff) / 65535;

export interface SnowPlant {
  readonly kind: SnowWildKind;
  readonly at: Vec3;
  readonly size: number;
  readonly turn: number;
}

function snowLattice(seed: number): { readonly traitsOf: (x: number, y: number, face: number) => number; readonly holdsFire: (x: number, y: number, face: number) => boolean; readonly thicketAt: (up: Vec3) => number } {
  const traitsOf = (x: number, y: number, face: number): number => hash3(x, y, face, seed + 100 + SNOW_WILD_LAYER.salt);
  const across = PLANET.radius / SNOW_WILD.thicketMetres;
  return {
    traitsOf,
    holdsFire: (x, y, face) => unitOf(traitsOf(x, y, face)) < SNOW_WILD.fireShare,
    thicketAt: (up) => SNOW_WILD.sparsest + (1 - SNOW_WILD.sparsest) * smoothstep(SNOW_WILD.thicketFrom, SNOW_WILD.thicketFull, gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + 172)),
  };
}

export type SnowStandKind = Extract<SnowWildKind, 'camp fire' | 'fire basket' | 'lamp post'>;

export function snowStandAt(seed: number): (x: number, y: number, face: number) => { readonly kind: SnowStandKind; readonly turn: number } | undefined {
  const { holdsFire } = snowLattice(seed);
  return (x, y, face) => {
    const isFire = holdsFire(x, y, face);
    if (!isFire && !holdsFire(x - 1, y, face)) return undefined;
    const more = hash3(x, y, face, seed + 171);
    const fire = unitOf(more >>> 16) < 0.5 ? 'fire basket' : 'camp fire';
    return { kind: isFire ? fire : 'lamp post', turn: unitOf(more) };
  };
}

export function snowPlantsOf(seed: number): (x: number, y: number, face: number) => SnowPlant | undefined {
  const { traitsOf, holdsFire, thicketAt } = snowLattice(seed);
  const isBesideFire = (x: number, y: number, face: number): boolean => [-1, 0, 1].some((across) => [-1, 0, 1].some((down) => holdsFire(x + across, y + down, face)));
  return (x, y, face) => {
    const traits = traitsOf(x, y, face);
    const chance = unitOf(traits);
    if (chance > SNOW_WILD.fireShare + SNOW_WILD.treeShare + SNOW_WILD.bushShare || isBesideFire(x, y, face)) return undefined;
    const middle = bladeDirection(face, x, y, 0.5, 0.5, layout) as Vec3;
    const more = hash3(x, y, face, seed + 171);
    const [own, pick] = [unitOf(more), unitOf(more >>> 16)];
    const east = scale(anyPerpendicular(middle), -1);
    const north = cross(middle, east);
    const [aside, ahead] = [(own - 0.5) * SNOW_WILD.nudge, (pick - 0.5) * SNOW_WILD.nudge];
    const at = add(scale(middle, PLANET.radius), add(scale(east, aside), scale(north, ahead)));
    if (unitOf(traits >>> 16) > thicketAt(normalize(at))) return undefined;
    const kinds = chance < SNOW_WILD.fireShare + SNOW_WILD.treeShare ? SNOW_TREES : SNOW_BUSHES;
    return { kind: kinds[Math.min(Math.floor(pick * kinds.length), kinds.length - 1)]!, at, size: SNOW_WILD.leastSize + (SNOW_WILD.mostSize - SNOW_WILD.leastSize) * own, turn: own };
  };
}

export function clearOfSnowWild(seed: number): Clearance {
  const { traitsOf, holdsFire, thicketAt } = snowLattice(seed);
  const holdsTree = (x: number, y: number, face: number, up: Vec3): boolean => {
    const traits = traitsOf(x, y, face);
    if (unitOf(traits) >= SNOW_WILD.fireShare + SNOW_WILD.treeShare) return false;
    return unitOf(traits >>> 16) <= thicketAt(up);
  };
  return (direction, metres) => {
    const up = normalize(direction);
    const face = dominantFace(up);
    const { s, t } = projectOntoFace(face, up)!;
    const [column, row] = [cellOf(s, layout), cellOf(t, layout)];
    const reach = Math.ceil(metres / SNOW_WILD_LAYER.spacing) + 1;
    for (let x = column - reach; x <= column + reach; x++) {
      for (let y = row - reach; y <= row + reach; y++) {
        const isFire = holdsFire(x, y, face) || holdsFire(x - 1, y, face);
        const spot = bladeDirection(face, x, y, 0.5, 0.5, layout) as Vec3;
        const away = Math.acos(Math.min(1, spot[0] * up[0] + spot[1] * up[1] + spot[2] * up[2])) * PLANET.radius;
        if (away < metres && (isFire || (away < SNOW_CLEAR.treeMetres && holdsTree(x, y, face, spot)))) return false;
      }
    }
    return true;
  };
}
