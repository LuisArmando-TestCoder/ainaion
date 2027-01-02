/** @central Draws every portal's outline, of light or of ink, and the view beyond in the one that is open. A round mouth nobody looks into is a ring of light here, turned to the eye; mouth-pass.ts draws the one that is looked into. Portals are drawn farthest first, so an open portal's window hides the outlines of the portals standing behind it. A window has exactly the pixels of the picture it hangs in: a portal far away is small and so costs little, and one that fills the screen is as sharp as the land around it. That is paid for by cutting its hole first, so the land hidden behind it is never painted. */
import { add, cross, distanceBetween, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { inPicture, type ViewingLens } from '../world/in-view.ts';
import { type Portal, portalReach } from '../world/portal.ts';
import { holeOf, openShare, outlineRoomOf } from '../world/portal-opening.ts';
import { DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { PORTAL_FLOATS, PORTAL_SLOTS, PORTAL_WGSL } from './shaders/portal.wgsl.ts';

export interface PortalPass {
  readonly windowFor: (output: GPUTexture) => GPUTexture;
  readonly place: (portals: readonly Portal[], open: number | undefined, lens: ViewingLens) => void;
  readonly cutHole: (pass: GPURenderPassEncoder) => void;
  readonly deepenHole: (encoder: GPUCommandEncoder, scene: SceneTargets, beyond: SceneTargets) => void;
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, andThen?: (pass: GPURenderPassEncoder) => void) => void;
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

function ringFacing(portal: Portal, radius: number, eye: Vec3): readonly number[] {
  const toward = normalize(sub(eye, portal.origin));
  const right = normalize(cross(portal.up, toward));
  return [...portal.origin, 0, ...right, radius, ...cross(toward, right), radius, ...toward, outlineRoomOf(portal), 0, 1];
}

function packed(portal: Portal, isOpened: boolean, eye: Vec3): readonly number[] {
  if (portal.mouth !== undefined) return ringFacing(portal, portal.mouth * openShare(portal), eye);
  const { middle, width, height } = holeOf(portal);
  const centre = add(portal.origin, scale(portal.up, middle));
  return [...centre, shownIn(portal, isOpened), ...portal.right, width / 2, ...portal.up, height / 2, ...portal.normal, outlineRoomOf(portal), portal.outline === 'ink' ? 1 : 0, 0];
}

export function portalsShown(portals: readonly Portal[], open: number | undefined, lens: ViewingLens): { readonly portals: readonly Portal[]; readonly open: number | undefined } {
  const sees = inPicture(lens);
  const opened = open === undefined ? undefined : portals[open];
  const shown = portals.filter((portal) => portal === opened || sees(portal.origin, portalReach(portal) + outlineRoomOf(portal)));
  return { portals: shown, open: opened && shown.indexOf(opened) };
}

export function packPortals(portals: readonly Portal[], open: number | undefined, eye: Vec3, out: Float32Array): Float32Array {
  const opened = open === undefined ? undefined : portals[open];
  const farthestFirst = [...portals].sort((a, b) => distanceBetween(b.origin, eye) - distanceBetween(a.origin, eye));
  farthestFirst.slice(-PORTAL_SLOTS).forEach((portal, index) => {
    out.set(packed(portal, portal === opened, eye), index * PORTAL_FLOATS);
  });
  return out;
}

export function createPortalPass(device: GPUDevice, frame: GPUBuffer): PortalPass {
  const module = shaderOf(device, { label: 'portal', code: PORTAL_WGSL });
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
  const depthsLayout = device.createBindGroupLayout({
    label: 'portal depths',
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
    ],
  });
  const pipelineOf = (entryPoint: string, targets: GPUColorTargetState[], bindGroupLayouts: GPUBindGroupLayout[], depth: Pick<GPUDepthStencilState, 'depthWriteEnabled' | 'depthCompare'>): Late<GPURenderPipeline> => renderPipeline(device, {
    label: entryPoint,
    layout: device.createPipelineLayout({ bindGroupLayouts }),
    vertex: { module, entryPoint: 'portalVertex' },
    fragment: { module, entryPoint, targets },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, ...depth },
  });
  const paintedBy = (entryPoint: string, drawn: Omit<GPUColorTargetState, 'format'> = {}): Late<GPURenderPipeline> =>
    pipelineOf(entryPoint, [{ format: SCENE_FORMAT, ...drawn }], [layout], { depthWriteEnabled: false, depthCompare: 'greater' });
  const hole = pipelineOf('holeFragment', [{ format: SCENE_FORMAT }], [layout], { depthWriteEnabled: true, depthCompare: 'greater' });
  const depthBeyond = pipelineOf('depthBeyondFragment', [], [layout, depthsLayout], { depthWriteEnabled: true, depthCompare: 'always' });
  const lines = paintedBy('lineFragment', { blend: LIGHT_ADDS_INK_COVERS });
  const windowed = paintedBy('windowFragment');
  const inkMark = paintedBy('inkMarkFragment', { writeMask: GPUColorWrite.ALPHA });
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
  let placed = 0;
  const shownAt = (slot: number): number => slots[slot * PORTAL_FLOATS + OPEN_AT]!;
  const fillHoles = (pass: GPURenderPassEncoder, pipeline: Late<GPURenderPipeline>): void => {
    pass.setPipeline(pipeline.now);
    pass.setBindGroup(0, groupOf(window ?? windowOf(1, 1)));
    for (let slot = 0; slot < placed; slot++) if (shownAt(slot) > 0) pass.draw(QUAD_VERTICES, 1, 0, slot);
  };

  return {
    windowFor: ({ width, height }) => windowOf(width, height),
    place: (all, openOfAll, lens) => {
      const { portals, open } = portalsShown(all, openOfAll, lens);
      placed = Math.min(portals.length, PORTAL_SLOTS);
      if (placed > 0) device.queue.writeBuffer(frames, 0, packPortals(portals, open, lens.camera, slots) as Float32Array<ArrayBuffer>);
    },
    cutHole: (pass) => fillHoles(pass, hole),
    deepenHole: (encoder, scene, beyond) => {
      const pass = encoder.beginRenderPass({ label: 'depth beyond', colorAttachments: [], depthStencilAttachment: { view: scene.depth.createView(), depthLoadOp: 'load', depthStoreOp: 'store' } });
      pass.setBindGroup(1, device.createBindGroup({ layout: depthsLayout, entries: [{ binding: 0, resource: scene.color.createView() }, { binding: 1, resource: beyond.depth.createView() }] }));
      fillHoles(pass, depthBeyond);
      pass.end();
    },
    draw: (encoder, scene, output, andThen) => {
      if (placed === 0 && !andThen) return;
      const pass = encoder.beginRenderPass({
        label: 'portal',
        colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
      });
      pass.setBindGroup(0, groupOf(window ?? windowOf(1, 1)));
      for (let slot = 0; slot < placed; slot++) {
        const shows = shownAt(slot);
        for (const pipeline of [...(shows > 0 ? [windowed] : []), ...(shows === 0 || shows === LIT_WINDOW ? [lines] : []), ...(slots[slot * PORTAL_FLOATS + INK_AT] === 1 ? [inkMark] : [])]) {
          pass.setPipeline(pipeline.now);
          pass.draw(QUAD_VERTICES, 1, 0, slot);
        }
      }
      andThen?.(pass);
      pass.end();
    },
  };
}
