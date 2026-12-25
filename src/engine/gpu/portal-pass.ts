/** @central Draws every portal's outline, of light or of ink, and the view beyond in the one that is open. Portals are drawn farthest first, so an open portal's window hides the outlines of the portals standing behind it. */
import { add, distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import type { Portal } from '../world/portal.ts';
import { holeOf, outlineRoomOf } from '../world/portal-opening.ts';
import { DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { type Late, renderPipeline } from './late-pipeline.ts';
import { PORTAL_FLOATS, PORTAL_SLOTS, PORTAL_WGSL } from './shaders/portal.wgsl.ts';

export interface PortalPass {
  readonly windowFor: (output: GPUTexture, share: number) => GPUTexture;
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, portals: readonly Portal[], open: number | undefined, eye: Vec3) => void;
}

const QUAD_VERTICES = 6;
const LIGHT_ADDS_INK_COVERS: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };
const OPEN_AT = 3;
const INK_AT = 16;
const [LIT_WINDOW, PLAIN_WINDOW, NOTHING_SHOWN] = [1, 2, -1];

function shownIn(portal: Portal, isOpened: boolean): number {
  if (portal.isPlain) return isOpened ? PLAIN_WINDOW : NOTHING_SHOWN;
  return isOpened ? LIT_WINDOW : 0;
}

function packed(portal: Portal, isOpened: boolean): readonly number[] {
  const { middle, width, height } = holeOf(portal);
  const centre = add(portal.origin, scale(portal.up, middle));
  return [...centre, shownIn(portal, isOpened), ...portal.right, width / 2, ...portal.up, height / 2, ...portal.normal, outlineRoomOf(portal), portal.outline === 'ink' ? 1 : 0];
}

export function packPortals(portals: readonly Portal[], open: number | undefined, eye: Vec3, out: Float32Array): Float32Array {
  const opened = open === undefined ? undefined : portals[open];
  const farthestFirst = [...portals].sort((a, b) => distanceBetween(b.origin, eye) - distanceBetween(a.origin, eye));
  farthestFirst.slice(-PORTAL_SLOTS).forEach((portal, index) => {
    out.set(packed(portal, portal === opened), index * PORTAL_FLOATS);
  });
  return out;
}

export function createPortalPass(device: GPUDevice, frame: GPUBuffer): PortalPass {
  const module = device.createShaderModule({ label: 'portal', code: PORTAL_WGSL });
  const frames = device.createBuffer({ label: 'portal frames', size: PORTAL_SLOTS * PORTAL_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const slots = new Float32Array(PORTAL_SLOTS * PORTAL_FLOATS);
  const sampler = device.createSampler({ label: 'portal window', magFilter: 'linear', minFilter: 'linear' });
  const layout = device.createBindGroupLayout({
    label: 'portal',
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
    ],
  });
  const pipelineOf = (entryPoint: string, drawn: Omit<GPUColorTargetState, 'format'> = {}): Late<GPURenderPipeline> => renderPipeline(device, {
    label: entryPoint,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'portalVertex' },
    fragment: { module, entryPoint, targets: [{ format: SCENE_FORMAT, ...drawn }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  const lines = pipelineOf('lineFragment', { blend: LIGHT_ADDS_INK_COVERS });
  const windowed = pipelineOf('windowFragment');
  const inkMark = pipelineOf('inkMarkFragment', { writeMask: GPUColorWrite.ALPHA });
  let window: GPUTexture | undefined;
  let group: GPUBindGroup | undefined;
  const windowOf = (width: number, height: number): GPUTexture => {
    if (window && window.width === width && window.height === height) return window;
    window?.destroy();
    window = device.createTexture({ label: 'portal window', size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    group = undefined;
    return window;
  };
  const groupOf = (shown: GPUTexture): GPUBindGroup =>
    (group ??= device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: frame } },
        { binding: 1, resource: { buffer: frames } },
        { binding: 2, resource: shown.createView() },
        { binding: 3, resource: sampler },
      ],
    }));

  return {
    windowFor: (output, share) => windowOf(Math.max(1, Math.ceil(output.width * share)), Math.max(1, Math.ceil(output.height * share))),
    draw: (encoder, scene, output, portals, open, eye) => {
      if (portals.length === 0) return;
      device.queue.writeBuffer(frames, 0, packPortals(portals, open, eye, slots) as Float32Array<ArrayBuffer>);
      const pass = encoder.beginRenderPass({
        label: 'portal',
        colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
      });
      pass.setBindGroup(0, groupOf(window ?? windowOf(1, 1)));
      for (let slot = 0; slot < Math.min(portals.length, PORTAL_SLOTS); slot++) {
        const shows = slots[slot * PORTAL_FLOATS + OPEN_AT]!;
        for (const pipeline of [...(shows > 0 ? [windowed] : []), ...(shows === 0 || shows === LIT_WINDOW ? [lines] : []), ...(slots[slot * PORTAL_FLOATS + INK_AT] === 1 ? [inkMark] : [])]) {
          pass.setPipeline(pipeline.now);
          pass.draw(QUAD_VERTICES, 1, 0, slot);
        }
      }
      pass.end();
    },
  };
}
