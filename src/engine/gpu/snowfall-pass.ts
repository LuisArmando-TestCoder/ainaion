/** @central Draws the falling snow over a finished view. The scene's depth hides the flakes behind things. Every place that is snowed on has its own stretch of the buffer, because a view and the view through its portal are drawn in one frame. A view with no snow near opens no pass, and cells of flakes outside the picture are never sent. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { Vec3 } from '../math/vec3.ts';
import { sidesSeen } from '../world/in-view.ts';
import { sphereTouches } from '../math/frustum.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { createSnowCurrents, flakeCellsSeen, flakesInCell, type GroundRadius, seesSnowfall, SNOWFALL } from '../world/snowfall.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { FLAKE_LAYER_STRIDE, FLAKE_VERTICES, snowfallWgsl } from './shaders/snowfall.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

type SnowedView = Pick<FrameView, 'camera' | 'viewProjection' | 'seconds' | 'detail' | 'wind' | 'windAnchor' | 'windAloft' | 'isUnderRoof'>;

export interface SnowfallPass {
  readonly draw: (encoder: GPUCommandEncoder, view: SnowedView, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

const DRIFT_FLOATS = 4;
const COVERS_SHARPLY: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'dst-alpha', dstFactor: 'one' } };

export function createSnowfallPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, radiusAt: GroundRadius): SnowfallPass {
  const label = 'snowfall';
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }] });
  const places = Array.from({ length: SNOWFALL.places }, () => {
    const buffer = device.createBuffer({ label, size: SNOWFALL.layers.length * DRIFT_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    return { buffer, group: device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] }) };
  });
  const module = shaderOf(device, { label, code: snowfallWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'flakeVertex' },
    fragment: { module, entryPoint: 'flakeFragment', targets: [{ format: SCENE_FORMAT, blend: COVERS_SHARPLY }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  const currents = createSnowCurrents();
  const packed = (drifts: readonly Vec3[]): Float32Array<ArrayBuffer> => new Float32Array(drifts.flatMap((drift) => [...drift, 0]));
  return {
    draw: (encoder, view, scene, output, region) => {
      if (view.isUnderRoof || !seesSnowfall(view.camera, radiusAt, plan.seed)) return;
      const { slot, drifts } = currents.at(view.camera, view, view.seconds);
      const { buffer, group } = places[slot]!;
      const sides = sidesSeen(view);
      device.queue.writeBuffer(buffer, 0, packed(drifts));
      const pass = encoder.beginRenderPass({
        label,
        colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
      });
      confine(pass, region, output);
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      SNOWFALL.layers.forEach((layer, index) => {
        const flakes = flakesInCell(layer, view.detail);
        flakeCellsSeen(layer, drifts[index]!, view.camera, (centre, radius) => sphereTouches(sides, centre, radius)).forEach((cell) => pass.draw(FLAKE_VERTICES, flakes, 0, index * FLAKE_LAYER_STRIDE + cell * layer.flakesPerCell));
      });
      pass.end();
    },
  };
}
