import type { FigureMesh } from '../body/figure-mesh.ts';
import type { Mat4, Vec3 } from '../math/mat4.ts';
import type { TreeSite } from '../world/glow-tree.ts';
import type { Planet } from '../world/planet.ts';
import { createAtmosphereLuts } from './atmosphere-luts.ts';
import { createCloudNoise } from './cloud-noise.ts';
import { createCompositePass } from './composite-pass.ts';
import { createCreaturePass } from './creature-pass.ts';
import { createFigurePass } from './figure-pass.ts';
import { FRAME } from './frame-layout.ts';
import { createGlowTreePass } from './glow-tree-pass.ts';
import { createGrassPass, type GrassPass } from './grass-pass.ts';
import { createPortalPass } from './portal-pass.ts';
import type { Plane, Portal, ScreenRegion } from '../world/portal.ts';
import { createCapePass } from './cape-pass.ts';
import { GRASS_LAYERS } from '../world/grass-field.ts';
import { createSandPass } from './sand-pass.ts';
import { createWindTexture } from './wind-texture.ts';
import type { WindAnchor } from '../world/wind-params.ts';
import { confine, createSceneTargetCache, type SceneTargets } from './scene-targets.ts';
import { createTerrainPass } from './terrain-pass.ts';
import { createWorldResources } from './world-resources.ts';

const SAND_CENTRE = 0;
const SAND_FACE = 4;

export interface FrameView {
  readonly viewProjection: Mat4;
  readonly inverseViewProjection: Mat4;
  readonly camera: Vec3;
  readonly seconds: number;
  readonly sun: Vec3;
  readonly sunIntensity: number;
  readonly walker: Vec3;
  readonly moon: Vec3;
  readonly moonRadius: number;
  readonly cloudDrift: Vec3;
  readonly cloudCoverage: number;
  readonly figureBones: Float32Array;
  readonly cape: Float32Array;
  readonly sand: Float32Array;
  readonly wind: Float32Array;
  readonly windAnchor: WindAnchor;
  readonly windAloft: number;
  readonly ripples: Float32Array;
  readonly rippleCount: number;
  readonly detail: number;
  readonly creatureCapsules: Float32Array;
  readonly creatureCapsuleCount: number;
  readonly clip: Plane;
  readonly grass: Vec3 | undefined;
  readonly figure: FigureShot | undefined;
  readonly portals: readonly Portal[];
  readonly window: PortalWindow | undefined;
}

export interface FigureShot {
  readonly viewProjection: Mat4;
  readonly inverseViewProjection: Mat4;
  readonly camera: Vec3;
  readonly clip: Plane;
}

export interface PortalWindow {
  readonly portal: number;
  readonly share: number;
  readonly region: ScreenRegion;
  readonly beyond: FrameView;
}

export interface RenderStats {
  readonly chunksDrawn: number;
  readonly triangles: number;
}

export const PASSES = ['sand', 'grass scatter', 'terrain', 'figure', 'creatures', 'grass blades', 'sky', 'glow tree', 'composite', 'portal'] as const;
export type PassName = (typeof PASSES)[number];

export interface Renderer {
  readonly render: (view: FrameView, output: GPUTexture, skipped?: ReadonlySet<PassName>) => RenderStats;
  readonly growTree: (seconds: number) => void;
}

export function createRenderer(device: GPUDevice, format: GPUTextureFormat, planet: Planet, figureMesh: FigureMesh, boneCount: number, treeSite: TreeSite): Renderer {
  const frameData = new Float32Array(FRAME.floats);
  const luts = createAtmosphereLuts(device);
  const sand = createSandPass(device);
  const wind = createWindTexture(device);
  const world = createWorldResources(device, planet, frameData.byteLength, luts, sand, wind);
  const terrain = createTerrainPass(device, world, planet);
  const figure = createFigurePass(device, world, planet.seed, figureMesh, boneCount);
  const grass = GRASS_LAYERS.map((layer) => createGrassPass(device, world, planet.seed, layer));
  const grassBeyond = GRASS_LAYERS.map((layer) => createGrassPass(device, world, planet.seed, layer));
  const cape = createCapePass(device, world, planet.seed);
  const creatures = createCreaturePass(device, world, planet.seed);
  const composite = createCompositePass(device, format, world.frame, world.ripples, createCloudNoise(device, planet.seed), luts, planet.seed);
  const glowTree = createGlowTreePass(device, world.frame, treeSite);
  const portal = createPortalPass(device, format, world.frame);
  const sceneTargets = createSceneTargetCache(device, composite.forget);
  const windowTargets = createSceneTargetCache(device, composite.forget);
  let frameIndex = 0;

  const put = (name: string, values: ArrayLike<number>): void => {
    frameData.set(values, FRAME.offsets[name]);
  };

  const describe = (view: FrameView, output: GPUTexture): void => {
    put('viewProjection', view.viewProjection);
    put('inverseViewProjection', view.inverseViewProjection);
    put('camera', [...view.camera, view.seconds]);
    put('sun', [...view.sun, view.sunIntensity]);
    put('walker', [...view.walker, 0]);
    put('sand', [view.sand[SAND_CENTRE]!, view.sand[SAND_CENTRE + 1]!, view.sand[SAND_FACE]!, 0]);
    put('screen', [output.width, output.height, frameIndex, view.rippleCount]);
    put('clouds', [...view.cloudDrift, view.cloudCoverage]);
    put('moon', [...view.moon, view.moonRadius]);
    put('tree', [...treeSite.base, view.detail]);
    put('windCentre', [...view.windAnchor.centre, view.windAloft]);
    put('windEast', [...view.windAnchor.east, 0]);
    put('clip', view.clip);
    device.queue.writeBuffer(world.frame, 0, frameData);
  };

  type Runs = (name: PassName) => boolean;
  type GrassSet = readonly GrassPass[];
  const everything: Runs = () => true;
  const cleared = (scene: SceneTargets): GPURenderPassDescriptor => ({
    colorAttachments: [{ view: scene.color.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
    depthStencilAttachment: { view: scene.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
  });
  const kept = (scene: SceneTargets): GPURenderPassDescriptor => ({
    colorAttachments: [{ view: scene.color.createView(), loadOp: 'load', storeOp: 'store' }],
    depthStencilAttachment: { view: scene.depth.createView(), depthLoadOp: 'load', depthStoreOp: 'store' },
  });

  const drawGround = (view: FrameView, scene: SceneTargets, blades: GrassSet, region: ScreenRegion | undefined, runs: Runs, before: (encoder: GPUCommandEncoder) => void): RenderStats => {
    const centre = view.grass;
    const encoder = device.createCommandEncoder();
    before(encoder);
    if (centre && runs('grass scatter')) blades.forEach((layer) => layer.scatter(encoder, centre, view.seconds));
    const pass = encoder.beginRenderPass(cleared(scene));
    confine(pass, region, scene.color);
    const drawn = runs('terrain') ? terrain.draw(pass, view.camera, view.viewProjection) : { chunks: 0, triangles: 0 };
    if (runs('creatures')) creatures.draw(pass);
    if (centre && runs('grass blades')) blades.forEach((layer) => layer.draw(pass, view.camera, centre));
    pass.end();
    device.queue.submit([encoder.finish()]);
    return { chunksDrawn: drawn.chunks, triangles: drawn.triangles };
  };

  const drawTraveller = (view: FrameView, shot: FigureShot, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined): void => {
    describe({ ...view, ...shot }, output);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass(kept(scene));
    confine(pass, region, scene.color);
    figure.draw(pass);
    cape.draw(pass);
    pass.end();
    device.queue.submit([encoder.finish()]);
    describe(view, output);
  };

  const drawBeyond = (view: FrameView, output: GPUTexture, region: ScreenRegion): void => {
    describe(view, output);
    const scene = windowTargets(output.width, output.height);
    drawGround(view, scene, grassBeyond, region, everything, () => undefined);
    if (view.figure) drawTraveller(view, view.figure, scene, output, region);
    const encoder = device.createCommandEncoder();
    composite.drawSky(encoder, scene, region);
    glowTree.draw(encoder, scene, composite.glowFor(scene), region);
    composite.draw(encoder, scene, output, region);
    device.queue.submit([encoder.finish()]);
  };

  return {
    growTree: glowTree.settle,
    render: (view, output, skipped = new Set()) => {
      const runs: Runs = (name) => !skipped.has(name);
      frameIndex += 1;
      wind.write(view.wind);
      device.queue.writeBuffer(world.ripples, 0, view.ripples);
      figure.upload(view.figureBones);
      cape.upload(view.cape);
      creatures.upload(view.creatureCapsules, view.creatureCapsuleCount);
      const shown = runs('portal') ? view.window : undefined;
      if (shown) drawBeyond(shown.beyond, portal.windowFor(output, shown.share), shown.region);
      describe(view, output);

      const scene = sceneTargets(output.width, output.height);
      const stats = drawGround(view, scene, grass, undefined, runs, (encoder) => {
        if (runs('sand')) sand.step(encoder, view.sand);
      });
      if (view.figure && runs('figure')) drawTraveller(view, view.figure, scene, output, undefined);
      const encoder = device.createCommandEncoder();
      if (runs('sky')) composite.drawSky(encoder, scene);
      if (runs('glow tree')) {
        glowTree.grow(encoder, view.seconds, view.detail);
        glowTree.draw(encoder, scene, composite.glowFor(scene));
      }
      if (runs('composite')) composite.draw(encoder, scene, output);
      if (runs('portal')) portal.draw(encoder, scene, output, view.portals, shown?.portal);
      device.queue.submit([encoder.finish()]);
      return stats;
    },
  };
}
