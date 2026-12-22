/** @central Owns every GPU resource and pass, writes the per-view frame uniform, and hands views to the view pipeline. Work done once per frame is uploaded and recorded in `render`; work done once per view lives in view-pipeline.ts. */
import type { FigureMesh } from '../body/figure-mesh.ts';
import type { TreeSite } from '../world/glow-tree.ts';
import type { Planet } from '../world/planet.ts';
import { createAtmosphereLuts } from './atmosphere-luts.ts';
import { createCloudNoise } from './cloud-noise.ts';
import { createCompositePass } from './composite-pass.ts';
import { createCreaturePass } from './creature-pass.ts';
import { createPitPass } from './pit-pass.ts';
import { createRuinPass, type RuinVertices } from './ruin-pass.ts';
import { DUG_WINDOW_CELLS } from '../world/dug-volume.ts';
import { bedHolding, SAND_BEDS } from '../world/sand-bed.ts';
import { createFigurePass } from './figure-pass.ts';
import { FRAME } from './frame-layout.ts';
import { createGlowTreePass } from './glow-tree-pass.ts';
import { createGrassPass } from './grass-pass.ts';
import { createPortalPass } from './portal-pass.ts';
import { createCapePass } from './cape-pass.ts';
import { createSandPass } from './sand-pass.ts';
import { createWindTexture } from './wind-texture.ts';
import { createViewPipeline, type Runs } from './view-pipeline.ts';
import type { FrameView, RenderStats, PassName } from './view.ts';
import { createTerrainPass } from './terrain-pass.ts';
import { createWorldResources } from './world-resources.ts';


export type { FigureShot, FrameView, PassName, PortalWindow, RenderStats } from './view.ts';
export { PASSES } from './view.ts';

export interface Renderer {
  readonly render: (view: FrameView, output: GPUTexture, skipped?: ReadonlySet<PassName>) => RenderStats;
  readonly growTree: (seconds: number) => void;
}

export function createRenderer(device: GPUDevice, format: GPUTextureFormat, planet: Planet, figureMesh: FigureMesh, coatMesh: FigureMesh, boneCount: number, treeSite: TreeSite, ruinMesh: RuinVertices): Renderer {
  const frameData = new Float32Array(FRAME.floats);
  const luts = createAtmosphereLuts(device);
  const sands = Array.from({ length: SAND_BEDS }, () => createSandPass(device));
  const wind = createWindTexture(device);
  const world = createWorldResources(device, planet, frameData.byteLength, luts, sands, wind);
  const terrain = createTerrainPass(device, world, planet);
  const figure = createFigurePass(device, world, planet.seed, figureMesh, coatMesh, boneCount);
  const cape = createCapePass(device, world, planet.seed);
  const creatures = createCreaturePass(device, world, planet.seed);
  const ruins = createRuinPass(device, world, planet.seed, ruinMesh);
  const pits = createPitPass(device, world, planet.seed);
  let dugShown = -1;
  const composite = createCompositePass(device, format, world.frame, world.ripples, createCloudNoise(device, planet.seed), luts, planet.seed);
  const glowTree = createGlowTreePass(device, world.frame, treeSite);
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
    const bed = bedHolding(view.sandBeds, view.walker, view.sandBedPressed);
    world.showSandBed(bed);
    put('sand', [...view.sandBeds[bed]!.centre, view.sandBeds[bed]!.face, 0]);
    put('screen', [output.width, output.height, frameIndex, view.rippleCount]);
    put('clouds', [...view.cloudDrift, view.cloudCoverage]);
    put('moon', [...view.moon, view.moonRadius]);
    put('tree', [...treeSite.base, view.detail]);
    put('windCentre', [...view.windAnchor.centre, view.windAloft]);
    put('windEast', [...view.windAnchor.east, 0]);
    put('clip', view.clip);
    put('dug', [...view.dug.origin, view.dug.windowCells]);
    device.queue.writeBuffer(world.frame, 0, frameData);
  };

  const pipeline = createViewPipeline(
    device,
    { terrain, ruins, pits, creatures, figure, cape, composite, glowTree },
    { grass: (layer) => createGrassPass(device, world, planet.seed, layer), portal: () => createPortalPass(device, format, world.frame) },
    describe,
  );

  const upload = (view: FrameView): void => {
    wind.write(view.wind);
    device.queue.writeBuffer(world.ripples, 0, view.ripples);
    figure.upload(view.figureBones, view.skirtDrift);
    cape.upload(view.cape);
    creatures.upload(view.creatureCapsules, view.creatureCapsuleCount);
    if (view.dug.revision === dugShown) return;
    dugShown = view.dug.revision;
    device.queue.writeTexture({ texture: world.dug }, view.dug.cells() as Uint8Array<ArrayBuffer>, { bytesPerRow: DUG_WINDOW_CELLS, rowsPerImage: DUG_WINDOW_CELLS }, [DUG_WINDOW_CELLS, DUG_WINDOW_CELLS, DUG_WINDOW_CELLS]);
    pits.upload(view.dug.pit());
  };

  return {
    growTree: glowTree.settle,
    render: (view, output, skipped = new Set()) => {
      const runs: Runs = (name) => !skipped.has(name);
      frameIndex += 1;
      upload(view);
      return pipeline.draw(view, output, runs, (encoder) => {
        if (runs('sand')) sands[view.sandBedPressed]!.step(encoder, view.sand);
        if (runs('glow tree')) glowTree.grow(encoder, view.seconds, view.detail);
      });
    },
  };
}
