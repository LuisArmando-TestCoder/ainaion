/** @central Draws the inside of the great ship. From outside it joins the land and is seen only through the open hatch. From inside it is drawn smooth-edged on a picture of its own and laid over everything, and where it covers the world the depth says so, so that no ray of the sun shines through a wall. It holds on the graphics card exactly the sections the picture names, and gives back the memory of any it no longer names. */
import { inPicture, type Picture } from '../world/in-view.ts';
import { SHIP_REACH } from '../world/ship.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { Mat4 } from '../math/mat4.ts';
import { PRISM_SIDES, type PrismForm } from '../world/prism.ts';
import { INTERIOR_MOVERS, INTERIOR_PAINTS, type InteriorPaint, type InteriorShape } from '../world/ship-interior.ts';
import type { Vec3 } from '../math/vec3.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { ABOARD_FLOATS, INTERIOR_LAY_WGSL, INTERIOR_PAINTS_EACH, shipInteriorWgsl } from './shaders/ship-interior.wgsl.ts';
import { PRISM_FLOATS, verticesOf } from './ship-pass.ts';
import type { ScreenRegion } from '../world/portal.ts';
import type { WorldResources } from './world-resources.ts';
import { createShipInk, SHIP_SAMPLES, type SignsShown } from './ship-ink.ts';

export interface InteriorBuilt {
  readonly name: string;
  readonly floats: Readonly<Record<PrismForm, Float32Array<ArrayBuffer>>>;
}

export interface InteriorShown {
  readonly isInside: boolean;
  readonly clipFromShip: Mat4;
  readonly worldFromShip: Mat4;
  readonly eye: Vec3;
  readonly sun: Vec3;
  readonly top: Vec3;
  readonly air: number;
  readonly dials: readonly [throttle: number, spool: number, boost: number, leap: number];
  readonly flight: readonly [speed: number, height: number, free: number, hatch: number];
  readonly passage: readonly [travelled: number, shown: number];
  readonly movers: readonly Mat4[];
  readonly sections: readonly InteriorBuilt[];
}

export interface ShipInteriorPass {
  readonly upload: (shown: InteriorShown | undefined) => void;
  readonly ink: (signs: SignsShown) => void;
  readonly drawThroughHatch: (pass: GPURenderPassEncoder, view: Picture) => number;
  readonly drawAround: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => number;
  readonly forget: (scene: SceneTargets) => void;
  readonly held: () => { readonly sections: readonly string[]; readonly bytes: number };
}

const FORMS = Object.keys(PRISM_SIDES) as PrismForm[];
const PAINTS = Object.keys(INTERIOR_PAINTS) as InteriorPaint[];
const SAMPLES = SHIP_SAMPLES[1];
const QUICKEST = 3;

export function interiorFloats(shapes: readonly InteriorShape[]): InteriorBuilt['floats'] {
  const floatsOf = (form: PrismForm): Float32Array<ArrayBuffer> =>
    new Float32Array(shapes.filter((shape) => shape.form === form).flatMap(({ from, to, across, paint, mover }) => [...from.at, from.half[0], ...to.at, to.half[0], from.half[1], to.half[1], across === 'x' ? 0 : 1, PAINTS.indexOf(paint) + INTERIOR_MOVERS.indexOf(mover) * INTERIOR_PAINTS_EACH]));
  return { block: floatsOf('block'), hull: floatsOf('hull'), tube: floatsOf('tube') };
}

export function packAboard({ clipFromShip, worldFromShip, eye, isInside, sun, top, air, dials, flight, passage, movers }: InteriorShown, out: Float32Array): void {
  out.set(clipFromShip, 0);
  out.set(worldFromShip, 16);
  out.set([...eye, isInside ? 1 : 0, ...sun, 0, ...top, air, ...dials, ...flight, ...passage, passage[1] > 0 ? 1 : 0, 0], 32);
  movers.forEach((mover, index) => out.set(mover, 56 + index * 16));
}

interface Held {
  readonly built: InteriorBuilt;
  readonly buffers: readonly GPUBuffer[];
  readonly draws: readonly { readonly form: number; readonly count: number; readonly group: GPUBindGroup }[];
}

interface Targets {
  readonly owned: readonly GPUTexture[];
  readonly drawn: GPUTextureView;
  readonly depth: GPUTextureView;
  readonly smooth: GPUTextureView;
  readonly group: GPUBindGroup;
}

export function createShipInteriorPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): ShipInteriorPass {
  const label = 'ship interior';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' } }, { binding: 1, visibility: VERTEX, buffer: { type: 'read-only-storage' } }] });
  const module = shaderOf(device, { label, code: shipInteriorWgsl(plan) });
  const aboard = device.createBuffer({ label, size: ABOARD_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const pipelines = SHIP_SAMPLES.map((count) => FORMS.map((form) => renderPipeline(device, {
    label: `${label} ${form}s, ${count === 1 ? 'through the hatch' : 'all around'}`,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'insideVertex', constants: { sides: PRISM_SIDES[form] } },
    fragment: { module, entryPoint: 'insideFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
    multisample: { count },
  })));
  const [throughHatch, allAround] = [pipelines[0]!, pipelines[1]!];
  const layLayout = device.createBindGroupLayout({ label: 'interior laid', entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } }, { binding: 1, visibility: FRAGMENT, buffer: { type: 'uniform' } }] });
  const veil = device.createBuffer({ label: 'interior laid', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const layModule = shaderOf(device, { label: 'interior laid', code: INTERIOR_LAY_WGSL });
  const layLayouts = device.createPipelineLayout({ bindGroupLayouts: [layLayout] });
  const lay = renderPipeline(device, {
    label: 'interior laid',
    layout: layLayouts,
    vertex: { module: layModule, entryPoint: 'vertexMain' },
    fragment: { module: layModule, entryPoint: 'layFragment', targets: [{ format: SCENE_FORMAT, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'constant', dstFactor: 'one-minus-src-alpha' } } }] },
    primitive: { topology: 'triangle-list' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'always' },
  });
  const wall = renderPipeline(device, {
    label: 'interior walls',
    layout: layLayouts,
    vertex: { module: layModule, entryPoint: 'vertexMain' },
    fragment: { module: layModule, entryPoint: 'wallFragment', targets: [{ format: SCENE_FORMAT, writeMask: 0 }] },
    primitive: { topology: 'triangle-list' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'always' },
  });
  const writing = createShipInk(device, world, plan, aboard);
  const held = new Map<string, Held>();
  const targets = new Map<SceneTargets, Targets>();
  const floats = new Float32Array(ABOARD_FLOATS);
  let shown: InteriorShown | undefined;

  const release = (name: string): void => {
    held.get(name)?.buffers.forEach((buffer) => buffer.destroy());
    held.delete(name);
  };
  const hold = (built: InteriorBuilt): Held => {
    const filled = FORMS.flatMap((form, index) => (built.floats[form].length > 0 ? [{ form: index, floats: built.floats[form] }] : []));
    const buffers = filled.map(({ form, floats: shapes }) => {
      const buffer = device.createBuffer({ label: `${label} ${built.name} ${FORMS[form]}s`, size: shapes.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(buffer, 0, shapes);
      return buffer;
    });
    const draws = filled.map(({ form, floats: shapes }, index) => ({ form, count: shapes.length / PRISM_FLOATS, group: device.createBindGroup({ label, layout, entries: [aboard, buffers[index]!].map((buffer, binding) => ({ binding, resource: { buffer } })) }) }));
    return { built, buffers, draws };
  };
  const forget = (scene: SceneTargets): void => {
    targets.get(scene)?.owned.forEach((texture) => texture.destroy());
    targets.delete(scene);
  };
  const targetsFor = (scene: SceneTargets): Targets => {
    const kept = targets.get(scene);
    if (kept) return kept;
    const size = [scene.color.width, scene.color.height];
    const drawn = device.createTexture({ label, size, format: SCENE_FORMAT, sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    const depth = device.createTexture({ label, size, format: DEPTH_FORMAT, sampleCount: SAMPLES, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    const smooth = device.createTexture({ label, size, format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const made = { owned: [drawn, depth, smooth], drawn: drawn.createView(), depth: depth.createView(), smooth: smooth.createView(), group: device.createBindGroup({ label: 'interior laid', layout: layLayout, entries: [{ binding: 0, resource: smooth.createView() }, { binding: 1, resource: { buffer: veil } }] }) };
    targets.set(scene, made);
    return made;
  };
  const drawSections = (pass: GPURenderPassEncoder, forms: typeof throughHatch, samples: 1 | typeof SAMPLES): number => {
    pass.setBindGroup(0, world.group);
    let triangles = 0;
    FORMS.forEach((form, index) => {
      pass.setPipeline(forms[index]!.now);
      const vertices = verticesOf(PRISM_SIDES[form]);
      for (const { draws } of held.values()) {
        for (const draw of draws) {
          if (draw.form !== index) continue;
          pass.setBindGroup(1, draw.group);
          pass.draw(vertices, draw.count);
          triangles += (draw.count * vertices) / 3;
        }
      }
    });
    return triangles + writing.draw(pass, samples);
  };

  return {
    ink: writing.ink,
    upload: (next) => {
      shown = next;
      const wanted = new Map(next?.sections.map((section) => [section.name, section]));
      for (const [name, { built }] of [...held]) if (wanted.get(name) !== built) release(name);
      for (const [name, section] of wanted) if (!held.has(name)) held.set(name, hold(section));
      if (!next?.isInside) [...targets.keys()].forEach(forget);
      if (!next) return;
      packAboard(next, floats);
      device.queue.writeBuffer(aboard, 0, floats);
      device.queue.writeBuffer(veil, 0, new Float32Array([next.passage[1] > 0 ? next.passage[1] : 1, 0, 0, 0]));
    },
    drawThroughHatch: (pass, view) => {
      if (!shown || shown.isInside) return 0;
      const middle: Vec3 = [shown.worldFromShip[12]!, shown.worldFromShip[13]!, shown.worldFromShip[14]!];
      return inPicture(view)(middle, SHIP_REACH) ? drawSections(pass, throughHatch, 1) : 0;
    },
    drawAround: (encoder, scene, output, region) => {
      if (!shown?.isInside) return 0;
      const { drawn, depth, smooth, group } = targetsFor(scene);
      const pass = encoder.beginRenderPass({
        label,
        colorAttachments: [{ view: drawn, resolveTarget: smooth, loadOp: 'clear', storeOp: 'discard', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
        depthStencilAttachment: { view: depth, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' },
      });
      confine(pass, region, output);
      const triangles = drawSections(pass, allAround, SAMPLES);
      pass.end();
      const laying = encoder.beginRenderPass({ label: 'interior laid', colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: scene.depth.createView(), depthLoadOp: 'load', depthStoreOp: 'store' } });
      confine(laying, region, output);
      laying.setPipeline(lay.now);
      laying.setBlendConstant({ r: 0, g: 0, b: 0, a: QUICKEST });
      laying.setBindGroup(0, group);
      laying.draw(3);
      laying.setPipeline(wall.now);
      laying.draw(3);
      laying.end();
      return triangles;
    },
    forget,
    held: () => ({ sections: [...held.keys()], bytes: [...held.values()].reduce((sum, { buffers }) => sum + buffers.reduce((bytes, { size }) => bytes + size, 0), 0) }),
  };
}
