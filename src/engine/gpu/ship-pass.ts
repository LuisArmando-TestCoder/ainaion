/** @central Draws every ship of the flock in three draws, blocks, tubes and flames, on a layer of their own, then lays that layer into the space layer dragged along each ship's flight. When no ship is in view it draws nothing at all. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { FLOCK, SHIP_FLOATS } from '../life/ship-flock.ts';
import { normalize, type Vec3 } from '../math/vec3.ts';
import type { Flyer } from '../world/sun-rays.ts';
import { TRAIL_FLOATS, TRAIL_LIGHT } from '../life/ship-trail.ts';
import { PRISM_SIDES, type Prism, type PrismForm } from '../world/prism.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { SHIP, SHIP_FLAMES, SHIP_PAINTS, SHIP_REACH, type ShipPaint } from '../world/ship.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { MOTION_FLOATS, packMotion } from './ship-motion.ts';
import { flameWgsl, MOST_SHIPS, shipDragWgsl, shipWgsl } from './shaders/ship.wgsl.ts';
import { SHIP_SILHOUETTE_WGSL } from './shaders/silhouettes.wgsl.ts';
import type { ShipSkin } from './ship-skin.ts';
import type { SilhouetteKind } from './sun-rays-pass.ts';
import type { FrameView, ShipsShown } from './view.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface ShipPass {
  readonly silhouettes: SilhouetteKind;
  readonly upload: (flock: ShipsShown) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Pick<FrameView, 'viewProjection'>, scene: SceneTargets, space: SpaceTargets, region?: ScreenRegion) => void;
  readonly forget: (scene: SceneTargets) => void;
}

export interface SpaceTargets {
  readonly layer: GPUTexture;
  readonly depth: GPUTexture;
}

interface Drawn {
  readonly color: GPUTexture;
  readonly depth: GPUTexture;
  readonly motion: GPUBuffer;
  readonly group: GPUBindGroup;
}

export const PRISM_FLOATS = 12;
const POSE_BYTES = SHIP_FLOATS * 4;
const FLAME_VERTICES = TRAIL_LIGHT.samples * 6;
const FORMS = Object.keys(PRISM_SIDES) as PrismForm[];
const PAINT_NAMES = Object.keys(SHIP_PAINTS) as ShipPaint[];
const ADDED: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one', operation: 'add' };
const OVER: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };

export const verticesOf = (sides: number): number => sides * 6 + (sides - 2) * 6;

const GRAIN_APART = 0.37;

export function shipsAloft(ships: Float32Array, count: number): readonly Flyer[] {
  return Array.from({ length: count }, (_, which) => {
    const row = (from: number): Vec3 => [ships[which * SHIP_FLOATS + from]!, ships[which * SHIP_FLOATS + from + 1]!, ships[which * SHIP_FLOATS + from + 2]!];
    return { at: row(12), heading: normalize(row(8)), back: normalize(row(4)), metres: 2 * SHIP_REACH * FLOCK.scale, grain: which * GRAIN_APART, haze: 1, lands: true, share: 1, which };
  });
}

export function prismFloats(shapes: readonly Prism<ShipPaint>[]): Float32Array<ArrayBuffer> {
  return new Float32Array(shapes.flatMap(({ from, to, across, paint }) => [...from.at, from.half[0], ...to.at, to.half[0], from.half[1], to.half[1], across === 'x' ? 0 : 1, PAINT_NAMES.indexOf(paint)]));
}

export function createShipPass(device: GPUDevice, world: WorldResources, skin: ShipSkin, plan: PlanetPlan): ShipPass {
  const label = 'ships';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const poses = device.createBuffer({ label, size: MOST_SHIPS * POSE_BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const trails = device.createBuffer({ label: 'ship trails', size: MOST_SHIPS * TRAIL_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label, entries: [VERTEX | FRAGMENT, VERTEX].map((visibility, binding) => ({ binding, visibility, buffer: { type: 'read-only-storage' as const } })) });
  const hullLayout = device.createBindGroupLayout({ label: 'ship hulls', entries: [...[VERTEX | FRAGMENT, VERTEX].map((visibility, binding) => ({ binding, visibility, buffer: { type: 'read-only-storage' as const } })), ...skin.layout] });
  const hullWorldLayout = device.createPipelineLayout({ bindGroupLayouts: [world.layout, hullLayout] });
  const worldLayout = device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] });
  const module = shaderOf(device, { label, code: shipWgsl(plan) });
  const hulls = FORMS.map((form) => {
    const floats = prismFloats(SHIP.filter((shape) => shape.form === form));
    const count = floats.length / PRISM_FLOATS;
    const shapes = device.createBuffer({ label: form, size: floats.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(shapes, 0, floats);
    const pipeline = renderPipeline(device, {
      label: `ship ${form}s`,
      layout: hullWorldLayout,
      vertex: { module, entryPoint: 'prismVertex', constants: { sides: PRISM_SIDES[form], shapeCount: count } },
      fragment: { module, entryPoint: 'prismFragment', targets: [{ format: SCENE_FORMAT }] },
      primitive: { topology: 'triangle-list', cullMode: 'back' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
    });
    const group = device.createBindGroup({ label, layout: hullLayout, entries: [...[poses, shapes].map((buffer, binding) => ({ binding, resource: { buffer } })), ...skin.entries] });
    return { pipeline, group, count, sides: PRISM_SIDES[form], vertices: verticesOf(PRISM_SIDES[form]) };
  });
  const flameModule = shaderOf(device, { label: 'ship flames', code: flameWgsl(plan) });
  const flames = renderPipeline(device, {
    label: 'ship flames',
    layout: worldLayout,
    vertex: { module: flameModule, entryPoint: 'flameVertex' },
    fragment: { module: flameModule, entryPoint: 'flameFragment', targets: [{ format: SCENE_FORMAT, blend: { color: ADDED, alpha: OVER } }] },
    primitive: { topology: 'triangle-list' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  const flameGroup = device.createBindGroup({ label: 'ship flames', layout, entries: [poses, trails].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  const dragLayout = device.createBindGroupLayout({
    label: 'ship drag',
    entries: [
      { binding: 0, visibility: FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 2, visibility: FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 4, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
    ],
  });
  const dragModule = shaderOf(device, { label: 'ship drag', code: shipDragWgsl() });
  const drag = renderPipeline(device, {
    label: 'ship drag',
    layout: device.createPipelineLayout({ bindGroupLayouts: [dragLayout] }),
    vertex: { module: dragModule, entryPoint: 'vertexMain' },
    fragment: { module: dragModule, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT, blend: { color: OVER, alpha: OVER } }] },
    primitive: { topology: 'triangle-list' },
  });
  const sampler = device.createSampler({ label, magFilter: 'linear', minFilter: 'linear' });
  const drawn = new Map<SceneTargets, Drawn>();
  const drawnFor = (scene: SceneTargets, space: SpaceTargets): Drawn => {
    const kept = drawn.get(scene);
    if (kept) return kept;
    const target = (format: GPUTextureFormat): GPUTexture => device.createTexture({ label, size: [scene.color.width, scene.color.height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const [color, depth] = [target(SCENE_FORMAT), target(DEPTH_FORMAT)];
    const motion = device.createBuffer({ label: 'ship motion', size: MOST_SHIPS * MOTION_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const reads: GPUBindingResource[] = [{ buffer: motion }, color.createView(), sampler, scene.depth.createView(), space.depth.createView()];
    const made = { color, depth, motion, group: device.createBindGroup({ label: 'ship drag', layout: dragLayout, entries: reads.map((resource, binding) => ({ binding, resource })) }) };
    drawn.set(scene, made);
    return made;
  };
  const motions = new Float32Array(MOST_SHIPS * MOTION_FLOATS);
  let aloft: readonly Flyer[] = [];
  let flown: ShipsShown = { ships: new Float32Array(), shipTrails: new Float32Array(), shipCount: 0 };
  return {
    silhouettes: {
      part: 'ships',
      code: SHIP_SILHOUETTE_WGSL,
      layout: hullLayout,
      forms: hulls.map(({ group, count, sides, vertices }) => ({ group: () => group, constants: { sides, shapeCount: count }, draw: (pass, which) => pass.draw(vertices, count, 0, which * count) })),
      flyers: () => aloft,
    },
    upload: (flock) => {
      const { ships, shipTrails, shipCount } = flock;
      flown = flock;
      aloft = shipsAloft(ships, shipCount);
      device.queue.writeBuffer(poses, 0, ships as Float32Array<ArrayBuffer>, 0, shipCount * SHIP_FLOATS);
      device.queue.writeBuffer(trails, 0, shipTrails as Float32Array<ArrayBuffer>, 0, shipCount * TRAIL_FLOATS);
    },
    draw: (encoder, view, scene, space, region) => {
      motions.fill(-1);
      const inView = packMotion({ viewProjection: view.viewProjection, ...flown }, motions);
      if (!inView) return;
      const { color, depth, motion, group } = drawnFor(scene, space);
      device.queue.writeBuffer(motion, 0, motions);
      const pass = encoder.beginRenderPass({
        label,
        colorAttachments: [{ view: color.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' },
      });
      pass.setBindGroup(0, world.group);
      for (const { pipeline, group: shapes, count, vertices } of hulls) {
        pass.setPipeline(pipeline.now);
        pass.setBindGroup(1, shapes);
        pass.draw(vertices, count * flown.shipCount);
      }
      pass.setPipeline(flames.now);
      pass.setBindGroup(1, flameGroup);
      pass.draw(FLAME_VERTICES, SHIP_FLAMES.length * flown.shipCount);
      pass.end();
      const lay = encoder.beginRenderPass({ label: 'ship drag', colorAttachments: [{ view: space.layer.createView(), loadOp: 'load', storeOp: 'store' }] });
      confine(lay, sharedPart(inView, region), space.layer);
      lay.setPipeline(drag.now);
      lay.setBindGroup(0, group);
      lay.draw(3);
      lay.end();
    },
    forget: (scene) => {
      const old = drawn.get(scene);
      if (!old) return;
      old.color.destroy();
      old.depth.destroy();
      old.motion.destroy();
      drawn.delete(scene);
    },
  };
}

export function sharedPart(one: ScreenRegion, other: ScreenRegion | undefined): ScreenRegion {
  if (!other) return one;
  const [left, top] = [Math.max(one.left, other.left), Math.max(one.top, other.top)];
  return { left, top, right: Math.max(left, Math.min(one.right, other.right)), bottom: Math.max(top, Math.min(one.bottom, other.bottom)) };
}
