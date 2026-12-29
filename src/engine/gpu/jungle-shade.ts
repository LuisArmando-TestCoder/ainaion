/** @central Draws the jungle around the being into the shade pictures the trees share, so the giants of Voluna throw their crowns on the ground, on one another and through the air. The giants cast into both pictures, the low plants only into the sharp one. */
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { groundLaysLayout } from './ground-lays.ts';
import { JUNGLE_BUFFERS, type JungleDrawer, type JunglePipelines } from './jungle-drawer.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { createRootsCast } from './roots-cast.ts';
import { JUNGLE_CAST_WGSL } from './shaders/jungle-cast.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import type { Spot } from '../world/roots/root-plan.ts';

export function createJungleShade(device: GPUDevice, map: TreeShadeMap, space: RootSpace, jungle: () => JungleDrawer | undefined): ShadeCaster {
  const { group, pipeline } = createRootsCast(device, map, space, 'jungle cast', JUNGLE_CAST_WGSL, [groundLaysLayout(device)]);
  const layers: readonly JunglePipelines[] = TREE_SHADE.reaches.map((REACH) => ({ trees: pipeline({ REACH, isTree: 1 }, JUNGLE_BUFFERS), plants: pipeline({ REACH, isTree: 0 }, JUNGLE_BUFFERS) }));
  let eye: Spot | undefined;
  return {
    grown: () => (jungle() ? 1 : 0),
    gather: (around) => {
      eye = space.localOf(around);
    },
    draw: (pass, layer) => {
      const standing = jungle();
      if (!standing || !eye) return;
      pass.setBindGroup(0, group);
      standing.cast(pass, layers[layer]!, layer, eye);
    },
  };
}
