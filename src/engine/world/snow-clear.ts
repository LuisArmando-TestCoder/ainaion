/** @central Tells where the open snow stands empty. The trees, fires and lamps of the snow are scattered on the GPU; this asks the same lattice with the same chances, so that something as large as a ship never comes down on a lamp post. It reads the lattice only and may call a spot taken that the biome leaves bare. */
import { normalize, type Vec3 } from '../math/vec3.ts';
import { dominantFace } from './cube-sphere.ts';
import { bladeDirection, cellOf, layoutOf, projectOntoFace } from './grass-field.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';
import type { Clearance } from './forest.ts';
import { SNOW_WILD, SNOW_WILD_LAYER } from './snow-flora.ts';
import { PLANET } from './terrain-params.ts';

export const SNOW_CLEAR = { treeMetres: 9 } as const;

const layout = layoutOf(SNOW_WILD_LAYER, PLANET.radius);
const unitOf = (hash: number): number => (hash & 0xffff) / 65535;

export function clearOfSnowWild(seed: number): Clearance {
  const traitsOf = (x: number, y: number, face: number): number => hash3(x, y, face, seed + 100 + SNOW_WILD_LAYER.salt);
  const holdsFire = (x: number, y: number, face: number): boolean => unitOf(traitsOf(x, y, face)) < SNOW_WILD.fireShare;
  const holdsTree = (x: number, y: number, face: number, up: Vec3): boolean => {
    const traits = traitsOf(x, y, face);
    if (unitOf(traits) >= SNOW_WILD.fireShare + SNOW_WILD.treeShare) return false;
    const scale = PLANET.radius / SNOW_WILD.thicketMetres;
    const thicket = SNOW_WILD.sparsest + (1 - SNOW_WILD.sparsest) * smoothstep(SNOW_WILD.thicketFrom, SNOW_WILD.thicketFull, gradientNoise3(up[0] * scale, up[1] * scale, up[2] * scale, seed + 172));
    return unitOf(traits >>> 16) <= thicket;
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
