/** @central Draws the walls, roots and arches of the rift into the shade pictures, so that what stands between a spot and the sun really darkens it and cuts the shafts in the haze. Only stone under the rim casts: the plateau above keeps the shade of its trees alone. Near the being the whole stone casts, farther off its coarse copy. */
import { cross, distanceBetween, dot, length, sub, type Vec3 } from '../math/vec3.ts';
import { GORGE } from '../world/roots/gorge.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import type { StrandTile } from '../mesh/roots/root-strands.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { createRootsCast } from './roots-cast.ts';
import { STONE_CAST_WGSL } from './shaders/roots-cast.wgsl.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';

export const STONE_SHADE = { wholeWithin: [130, 50], laps: 24, underRim: 20 } as const;

export interface CastingStone {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly tiles: readonly Pick<StrandTile, 'centre' | 'radius' | 'first' | 'count'>[];
}

type CastingTile = CastingStone['tiles'][number];

export const castsStone = ({ centre }: Pick<CastingTile, 'centre'>): boolean => centre[1] < GORGE.rim - STONE_SHADE.underRim;

export function shadesWithin(centre: Vec3, radius: number, around: Vec3, sun: Vec3, reach: number): boolean {
  const away = sub(centre, around);
  const toward = dot(away, sun);
  return toward > -TREE_SHADE.deep - radius && toward < TREE_SHADE.deep + radius && length(cross(away, sun)) < reach * Math.SQRT2 + radius;
}

export function createStoneShade(device: GPUDevice, map: TreeShadeMap, space: RootSpace, stone: () => { readonly whole: CastingStone; readonly afar: CastingStone } | undefined, stride: number): ShadeCaster {
  const { group, pipeline } = createRootsCast(device, map, space, 'stone cast', STONE_CAST_WGSL);
  const layers = TREE_SHADE.reaches.map((REACH) => pipeline({ REACH }, [{ arrayStride: stride, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }]));
  let seen: { readonly around: Vec3; readonly sun: Vec3 } | undefined;
  return {
    grown: () => (stone() ? 1 : 0),
    gather: (around, sun) => {
      seen = { around, sun };
    },
    draw: (pass, layer) => {
      const standing = stone();
      if (!standing || !seen) return;
      const { around, sun } = seen;
      const draws = ({ vertices, indices, tiles }: CastingStone, isWanted: (metres: number) => boolean): void => {
        pass.setVertexBuffer(0, vertices);
        pass.setIndexBuffer(indices, 'uint32');
        for (const tile of tiles) {
          if (!castsStone(tile)) continue;
          const centre = space.worldOf(tile.centre);
          if (isWanted(distanceBetween(centre, around)) && shadesWithin(centre, tile.radius, around, sun, TREE_SHADE.reaches[layer]!)) pass.drawIndexed(tile.count, 1, tile.first);
        }
      };
      pass.setPipeline(layers[layer]!.now);
      pass.setBindGroup(0, group);
      const wholeWithin = STONE_SHADE.wholeWithin[layer]!;
      draws(standing.whole, (metres) => metres < wholeWithin + STONE_SHADE.laps);
      draws(standing.afar, (metres) => metres >= wholeWithin);
    },
  };
}
