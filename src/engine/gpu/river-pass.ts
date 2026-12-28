/** @central Draws the rivers of a planet over the land that is already there. A piece that is behind the eye, too far off or under the horizon costs nothing, and a planet without rivers draws none. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { RIVER_MESH, riverBody, type RiverPiece } from '../mesh/river-mesh.ts';
import { seenBy } from '../world/in-view.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { INK_BLEND } from './clue-ink.ts';
import { renderPipeline } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { riverWgsl } from './shaders/river.wgsl.ts';
import { type MirrorHeld, type MirrorLevel, riverMirror } from './salt-mirror.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const RIVERS_SEEN = { within: 1400 } as const;

export interface RiverPass {
  readonly mirrorsAt: (camera: Vec3) => MirrorLevel;
  readonly mirrorIn: (held: MirrorHeld | undefined) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'viewProjection' | 'camera'>) => number;
}

export function createRiverPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): RiverPass {
  const { rivers } = plan.recipe;
  if (!rivers) return { mirrorsAt: () => ({ share: 0, radius: plan.recipe.shape.radius }), mirrorIn: () => undefined, draw: () => 0 };
  const label = 'rivers';
  const { corners, triangles, pieces } = riverBody(rivers, plan.seed);
  const laid = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: Math.max(4, data.byteLength), usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const [vertices, indices] = [laid(corners, GPUBufferUsage.VERTEX), laid(triangles, GPUBufferUsage.INDEX)];
  const module = device.createShaderModule({ label, code: riverWgsl(plan) });
  const mirrorLayout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });
  const groupOf = (picture: GPUTexture, depth: GPUTexture): GPUBindGroup => device.createBindGroup({ label, layout: mirrorLayout, entries: [{ binding: 0, resource: picture.createView() }, { binding: 1, resource: depth.createView() }] });
  const blank = (format: GPUTextureFormat): GPUTexture => device.createTexture({ label, size: [1, 1], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
  const nothingMirrored = groupOf(blank(SCENE_FORMAT), blank(DEPTH_FORMAT));
  let mirrored: { readonly held: MirrorHeld; readonly group: GPUBindGroup } | undefined;
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, mirrorLayout] }),
    vertex: { module, entryPoint: 'riverVertex', buffers: [{ arrayStride: RIVER_MESH.floats * 4, attributes: [...[0, 1, 2].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })), { shaderLocation: 3, offset: 48, format: 'float32x2' }] }] },
    fragment: { module, entryPoint: 'riverFragment', targets: [{ format: SCENE_FORMAT, blend: INK_BLEND }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    mirrorsAt: riverMirror(rivers, plan),
    mirrorIn: (held) => {
      if (held !== mirrored?.held) mirrored = held && { held, group: groupOf(held.picture, held.scene.depth) };
    },
    draw: (pass, { viewProjection, camera }) => {
      const sees = seenBy({ viewProjection, camera });
      const isShown = ({ middle, reach }: RiverPiece): boolean => distanceBetween(middle, camera) - reach < RIVERS_SEEN.within && sees(middle, reach);
      const shown = pieces.filter(isShown);
      if (shown.length === 0) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, mirrored?.group ?? nothingMirrored);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      return shown.reduce((sum, { first, count }) => {
        pass.drawIndexed(count, 1, first);
        return sum + count / 3;
      }, 0);
    },
  };
}
