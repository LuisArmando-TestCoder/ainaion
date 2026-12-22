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
import { createGrassPass } from './grass-pass.ts';
import { createPortalPass } from './portal-pass.ts';
import type { Plane, Portal, ScreenRegion } from '../world/portal.ts';
import { createCapePass } from './cape-pass.ts';
import { GRASS_LAYERS } from '../world/grass-field.ts';
import { createSandPass } from './sand-pass.ts';
import { createWindTexture } from './wind-texture.ts';
import type { WindAnchor } from '../world/wind-params.ts';
import { confine, createSceneTargetCache } from './scene-targets.ts';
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
  readonly portals: readonly Portal[];
  readonly window: PortalWindow | undefined;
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

  const drawBeyond = (view: FrameView, output: GPUTexture, region: ScreenRegion): void => {
    describe(view, output);
    const scene = windowTargets(output.width, output.height);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: scene.color.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      depthStencilAttachment: { view: scene.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
    });
    confine(pass, region, scene.color);
    terrain.draw(pass, view.camera, view.viewProjection);
    creatures.draw(pass);
    pass.end();
    composite.drawSky(encoder, scene, region);
    glowTree.draw(encoder, scene, composite.glowFor(scene), region);
    composite.draw(encoder, scene, output, region);
    device.queue.submit([encoder.finish()]);
  };

  return {
    growTree: glowTree.settle,
    render: (view, output, skipped = new Set()) => {
      const runs = (name: PassName): boolean => !skipped.has(name);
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
      const encoder = device.createCommandEncoder();
      if (runs('sand')) sand.step(encoder, view.sand);
      if (runs('grass scatter')) grass.forEach((layer) => layer.scatter(encoder, view.walker, view.seconds));
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: scene.color.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
        depthStencilAttachment: { view: scene.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
      });
      const drawn = runs('terrain') ? terrain.draw(pass, view.camera, view.viewProjection) : { chunks: 0, triangles: 0 };
      if (runs('figure')) {
        figure.draw(pass);
        cape.draw(pass);
      }
      if (runs('creatures')) creatures.draw(pass);
      if (runs('grass blades')) grass.forEach((layer) => layer.draw(pass, view.camera, view.walker));
      pass.end();
      if (runs('sky')) composite.drawSky(encoder, scene);
      if (runs('glow tree')) {
        glowTree.grow(encoder, view.seconds, view.detail);
        glowTree.draw(encoder, scene, composite.glowFor(scene));
      }
      if (runs('composite')) composite.draw(encoder, scene, output);
      if (runs('portal')) portal.draw(encoder, scene, output, view.portals, shown?.portal);
      device.queue.submit([encoder.finish()]);
      return { chunksDrawn: drawn.chunks, triangles: drawn.triangles };
    },
  };
}
