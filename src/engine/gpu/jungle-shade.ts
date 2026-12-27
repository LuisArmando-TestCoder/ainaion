/** @central Draws the jungle around the being into the shade pictures the trees share, so the giants of Voluna throw their crowns on the ground, on one another and through the air. The giants cast into both pictures, the low plants only into the sharp one. */
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { JUNGLE_BUFFERS, type JungleDrawer, type JunglePipelines } from './jungle-drawer.ts';
import { renderPipeline } from './late-pipeline.ts';
import type { ShadeCaster } from './rock-shade.ts';
import { DEPTH_FORMAT } from './scene-targets.ts';
import { JUNGLE_CAST_WGSL } from './shaders/jungle-cast.wgsl.ts';
import { ROOTS_FRAME } from './shaders/roots.wgsl.ts';
import type { TreeShadeMap } from './tree-shade.ts';
import { ROOT_SPACE } from '../world/roots/root-space.ts';
import type { Spot } from '../world/roots/root-plan.ts';

export function createJungleShade(device: GPUDevice, map: TreeShadeMap, space: RootSpace, jungle: () => JungleDrawer | undefined): ShadeCaster {
  const label = 'jungle cast';
  const layout = device.createBindGroupLayout({ label, entries: [0, 1].map((binding) => ({ binding, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } })) });
  const placed = device.createBuffer({ label, size: ROOTS_FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const place = new Float32Array(ROOTS_FRAME.floats);
  place.set([...space.up, ROOT_SPACE.radius], ROOTS_FRAME.offsets.up);
  place.set(space.across, ROOTS_FRAME.offsets.across);
  place.set(space.inward, ROOTS_FRAME.offsets.inward);
  device.queue.writeBuffer(placed, 0, place);
  const module = device.createShaderModule({ label, code: JUNGLE_CAST_WGSL });
  const casting = (reach: number, isTree: boolean) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'castVertex', constants: { REACH: reach, isTree: Number(isTree) }, buffers: JUNGLE_BUFFERS },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const layers: readonly JunglePipelines[] = TREE_SHADE.reaches.map((reach) => ({ trees: casting(reach, true), plants: casting(reach, false) }));
  const group = device.createBindGroup({ label, layout, entries: [map.lens, placed].map((buffer, binding) => ({ binding, resource: { buffer } })) });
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
