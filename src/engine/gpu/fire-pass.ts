/** @central Draws every fire of a view in one draw, sparks in a second, and lays the light of what burns and moves over the finished air. Rows come from the app, nearest first. While nothing burns in the picture it records no pass at all. */
import { allottedRays, cornersOf, FIRE_BODY_FLOATS, FIRE_BUDGET, type FireAllotment, type FireBody, fireBodyOf, type Flame, FLAME_FLOATS, type FireLight, isCalmFire, middleOfTank, packFireBody, packFlame, radiusOf, reachOfTank, SPARKS } from '../mappings/fire/index.ts';
import type { Vec3 } from '../math/vec3.ts';
import { inPicture } from '../world/in-view.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { regionAround, type ScreenRegion, WHOLE_SCREEN } from '../world/portal.ts';
import type { FireFluid } from './fire-fluid.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { confine, SCENE_FORMAT, scissorOf, type SceneTargets } from './scene-targets.ts';
import { BOX_CORNERS, FIRE_LIGHT_FLOATS, FIRES_COUNTED, FIRE_LOOK, fireWgsl } from './shaders/fire.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const FIRES_DRAWN = { fires: 96, flames: 160, lights: 8 } as const;

export interface ShownLight extends FireLight {
  readonly around: number;
}

export interface FiresShown {
  readonly fires: readonly (readonly Flame[])[];
  readonly lights: readonly ShownLight[];
}

type Lens = Pick<FrameView, 'viewProjection'>;

export interface FirePass {
  readonly upload: (fires: FiresShown) => void;
  readonly burn: (encoder: GPUCommandEncoder, eye: Vec3, seconds: number) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Lens, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
  readonly forget: (scene: SceneTargets) => void;
}

const OVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
const BRIGHTENS: GPUBlendState = { color: { srcFactor: 'dst', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
const MOST: GPUBlendComponent = { operation: 'max', srcFactor: 'one', dstFactor: 'one' };
const FULLEST: GPUBlendState = { color: MOST, alpha: MOST };
const NO_FIRE: GPUColor = [0, 0, 0, 0];
const SMALL_FORMAT: GPUTextureFormat = 'rgba16float';
const SQUARE = 4;

interface SeenFire extends ShownFire {
  readonly nth: number;
  readonly region: ScreenRegion;
}

interface SmallPicture {
  readonly texture: GPUTexture;
  readonly group: GPUBindGroup;
}

interface ShownFire {
  readonly body: FireBody;
  readonly first: number;
  readonly flames: readonly Flame[];
}

function laidOut(nearestFirst: readonly (readonly Flame[])[]): readonly ShownFire[] {
  let room: number = FIRES_DRAWN.flames;
  const fitting = nearestFirst.slice(0, FIRES_DRAWN.fires).filter(({ length }) => {
    room -= length;
    return room >= 0;
  });
  let first = 0;
  return fitting.toReversed().map((flames) => {
    first += flames.length;
    return { body: fireBodyOf(flames), first: first - flames.length, flames };
  });
}

const within = (one: ScreenRegion, other: ScreenRegion): ScreenRegion => ({ left: Math.max(one.left, other.left), top: Math.max(one.top, other.top), right: Math.min(one.right, other.right), bottom: Math.min(one.bottom, other.bottom) });
const around = (regions: readonly ScreenRegion[]): ScreenRegion => ({ left: Math.min(...regions.map(({ left }) => left)), top: Math.min(...regions.map(({ top }) => top)), right: Math.max(...regions.map(({ right }) => right)), bottom: Math.max(...regions.map(({ bottom }) => bottom)) });
const isOpen = ({ left, top, right, bottom }: ScreenRegion): boolean => right > left && bottom > top;
const shareOf = ({ left, top, right, bottom }: ScreenRegion): number => (right - left) * (bottom - top);

export function allotmentFor(seen: readonly Pick<SeenFire, 'body' | 'region'>[], pixels: number): FireAllotment {
  return allottedRays(seen.map(({ body, region }) => ({ covers: shareOf(region) * pixels, isCalm: isCalmFire(body) })));
}

export function createFirePass(device: GPUDevice, world: WorldResources, noise: Pick<CloudNoise, 'grit'>, plan: PlanetPlan, fluid: FireFluid): FirePass {
  const label = 'fires';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const [flameRows, lightRows] = [new Float32Array(FIRES_DRAWN.flames * FLAME_FLOATS), new Float32Array(FIRES_DRAWN.lights * FIRE_LIGHT_FLOATS)];
  const bufferFor = ({ byteLength }: Float32Array): GPUBuffer => device.createBuffer({ label, size: byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const fireRows = new Float32Array(FIRES_DRAWN.fires * FIRE_BODY_FLOATS);
  const [flames, lights, bodies] = [bufferFor(flameRows), bufferFor(lightRows), bufferFor(fireRows)];
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 4, visibility: FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 5, visibility: VERTEX | FRAGMENT, buffer: { type: 'read-only-storage' } },
    ],
  });
  const module = shaderOf(device, { label, code: fireWgsl(plan) });
  const smallLayout = device.createBindGroupLayout({ label: 'small fires', entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } }] });
  const pipelineOf = (vertex: string, fragment: string, blend: GPUBlendState, cullMode: GPUCullMode, { format, groups }: { format: GPUTextureFormat; groups: GPUBindGroupLayout[] } = { format: SCENE_FORMAT, groups: [] }) =>
    renderPipeline(device, {
      label: `fires ${fragment}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout, ...groups] }),
      vertex: { module, entryPoint: vertex },
      fragment: { module, entryPoint: fragment, targets: [{ format, blend }] },
      primitive: { topology: 'triangle-strip', cullMode },
    });
  const burning = pipelineOf('flameVertex', 'flameFragment', OVER, 'front', { format: SCENE_FORMAT, groups: [fluid.layout] });
  const walkingSmall = pipelineOf('flameVertex', 'smallFragment', FULLEST, 'front', { format: SMALL_FORMAT, groups: [fluid.layout] });
  const enlarging = pipelineOf('enlargeVertex', 'enlargeFragment', OVER, 'none', { format: SCENE_FORMAT, groups: [smallLayout] });
  const sparking = pipelineOf('sparkVertex', 'sparkFragment', OVER, 'none');
  const lighting = pipelineOf('burnLightVertex', 'burnLightFragment', BRIGHTENS, 'none');
  const sampler = gritSampler(device);
  const groups = new Map<SceneTargets, GPUBindGroup>();
  const groupFor = (scene: SceneTargets): GPUBindGroup => {
    const kept = groups.get(scene);
    if (kept) return kept;
    const made = device.createBindGroup({ label, layout, entries: [{ buffer: flames }, { buffer: lights }, scene.depth.createView(), noise.grit.createView(), sampler, { buffer: bodies }].map((resource, binding) => ({ binding, resource })) });
    groups.set(scene, made);
    return made;
  };
  const smalls = new Map<SceneTargets, SmallPicture>();
  const smallFor = (scene: SceneTargets): SmallPicture => {
    const kept = smalls.get(scene);
    if (kept) return kept;
    const [width, height] = [scene.depth.width, scene.depth.height].map((size) => Math.ceil(size / FIRE_BUDGET.leastDivisor)) as [number, number];
    const texture = device.createTexture({ label: 'small fires', size: [width, height], format: SMALL_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const made = { texture, group: device.createBindGroup({ label: 'small fires', layout: smallLayout, entries: [{ binding: 0, resource: texture.createView() }] }) };
    smalls.set(scene, made);
    return made;
  };
  const drawFire = (pass: GPURenderPassEncoder, fire: SeenFire, divisor: number): void => {
    pass.setBindGroup(2, fluid.carriedOf(fire)?.group ?? fluid.still);
    pass.draw(BOX_CORNERS, 1, 0, fire.nth + divisor * FIRES_COUNTED);
  };
  const walkSmall = (encoder: GPUCommandEncoder, scene: SceneTargets, large: readonly SeenFire[], divisor: number): void => {
    const pass = encoder.beginRenderPass({ label: 'small fires', colorAttachments: [{ view: smallFor(scene).texture.createView(), loadOp: 'clear', clearValue: NO_FIRE, storeOp: 'store' }] });
    pass.setViewport(0, 0, scene.depth.width / divisor, scene.depth.height / divisor, 0, 1);
    const region = scissorOf(around(large.map((fire) => fire.region)), Math.ceil(scene.depth.width / divisor), Math.ceil(scene.depth.height / divisor));
    pass.setScissorRect(region.x, region.y, region.width, region.height);
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(1, groupFor(scene));
    pass.setPipeline(walkingSmall.now);
    for (const fire of large) drawFire(pass, fire, divisor);
    pass.end();
  };
  const seenIn = (view: Lens, region: ScreenRegion): readonly SeenFire[] => {
    const sees = inPicture(view);
    return shown.fires
      .map((fire, nth) => ({ ...fire, nth }))
      .filter(({ body }) => sees(body.middle, radiusOf(body)))
      .map((fire) => ({ ...fire, region: within(region, regionAround(cornersOf(fire.body), view.viewProjection)) }))
      .filter((fire) => isOpen(fire.region));
  };
  let shown: { readonly fires: readonly ShownFire[]; readonly lights: readonly ShownLight[] } = { fires: [], lights: [] };
  const inItsTank = (fire: ShownFire, row: number): ShownFire => {
    const carried = fluid.carriedOf(fire);
    if (!carried) return fire;
    const body = { ...fire.body, middle: middleOfTank(carried.tank), half: reachOfTank(carried.tank) };
    packFireBody(body, fire.first, fire.flames.length, fireRows, row);
    device.queue.writeBuffer(bodies, row * FIRE_BODY_FLOATS * 4, fireRows, row * FIRE_BODY_FLOATS, FIRE_BODY_FLOATS);
    return { ...fire, body };
  };
  return {
    upload: (given) => {
      shown = { fires: laidOut(given.fires), lights: given.lights.slice(0, FIRES_DRAWN.lights) };
      shown.fires.forEach(({ body, first, flames: own }, row) => {
        packFireBody(body, first, own.length, fireRows, row);
        own.forEach((flame, nth) => packFlame(flame, flameRows, first + nth));
      });
      shown.lights.forEach(({ at, strength, within, around }, row) => lightRows.set([...at, strength, FIRE_LOOK.light.reach, within, around, 0], row * FIRE_LIGHT_FLOATS));
      if (shown.fires.length > 0) {
        const last = shown.fires.at(-1)!;
        device.queue.writeBuffer(bodies, 0, fireRows, 0, shown.fires.length * FIRE_BODY_FLOATS);
        device.queue.writeBuffer(flames, 0, flameRows, 0, (last.first + last.flames.length) * FLAME_FLOATS);
      }
      if (shown.lights.length > 0) device.queue.writeBuffer(lights, 0, lightRows, 0, shown.lights.length * FIRE_LIGHT_FLOATS);
    },
    burn: (encoder, eye, seconds) => {
      fluid.step(encoder, shown.fires, eye, seconds);
      shown = { ...shown, fires: shown.fires.map(inItsTank) };
    },
    draw: (encoder, view, scene, output, region) => {
      const isLit = shown.lights.some(({ at }) => inPicture(view)(at, FIRE_LOOK.light.reach));
      const seen = seenIn(view, region ?? WHOLE_SCREEN);
      if (!isLit && seen.length === 0) return;
      const { isSharp, divisor } = allotmentFor(seen, output.width * output.height);
      const [sharp, large] = [seen.filter((_, at) => isSharp[at]), seen.filter((_, at) => !isSharp[at])];
      if (large.length > 0) walkSmall(encoder, scene, large, divisor);
      const pass = encoder.beginRenderPass({ label, colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }] });
      confine(pass, region, output);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, groupFor(scene));
      if (isLit) {
        pass.setPipeline(lighting.now);
        pass.draw(SQUARE, shown.lights.length);
      }
      if (seen.length > 0) {
        if (large.length > 0) {
          pass.setPipeline(enlarging.now);
          pass.setBindGroup(2, smallFor(scene).group);
          confine(pass, around(large.map((fire) => fire.region)), output);
          pass.draw(SQUARE, 1, 0, divisor);
          confine(pass, region ?? WHOLE_SCREEN, output);
        }
        pass.setPipeline(burning.now);
        for (const fire of sharp) drawFire(pass, fire, 0);
        pass.setPipeline(sparking.now);
        for (const { first, flames: own } of seen) pass.draw(SQUARE, own.length * SPARKS.each, 0, first * SPARKS.each);
      }
      pass.end();
    },
    forget: (scene) => {
      groups.delete(scene);
      smalls.get(scene)?.texture.destroy();
      smalls.delete(scene);
    },
  };
}
