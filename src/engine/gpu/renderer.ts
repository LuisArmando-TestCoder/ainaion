/** @central Owns every GPU resource and pass, writes the per-view frame uniform, and hands views to the view pipeline. Work done once per frame is uploaded and recorded in `render`; work done once per view lives in view-pipeline.ts. */
import type { FigureMesh } from '../body/figure-mesh.ts';
import type { TreeSite } from '../world/glow-tree.ts';
import type { GroundMap } from '../world/ground-map.ts';
import { createButterflyPass } from './butterfly-pass.ts';
import type { Planet } from '../world/planet.ts';
import type { GiantAsset } from '../life/giant/rig.ts';
import type { Passage } from '../world/portal.ts';
import type { Rocks } from '../world/rocks.ts';
import type { Whale } from '../world/space-whale.ts';
import { createRowboatPass } from './rowboat-pass.ts';
import { createRockPainter } from './rock-pass.ts';
import { createRockShade } from './rock-shade.ts';
import { createRockShelf } from './rock-shelf.ts';
import type { WhaleAsset } from '../world/whale-rig.ts';
import { createAtmosphereLuts } from './atmosphere-luts.ts';
import { CASTER_FLOATS, packBodyCasters } from './casters.ts';
import { createCloudNoise } from './cloud-noise.ts';
import { createFireflyPass } from './firefly-pass.ts';
import { createSolidPass, SOLID_LAYERS } from './solid-pass.ts';
import { createCompositePass } from './composite-pass.ts';
import { createCreaturePass } from './creature-pass.ts';
import { createShipPass } from './ship-pass.ts';
import { createGreatShipPass } from './great-ship-pass.ts';
import { createPlumePass } from './plume-pass.ts';
import { createSpaceWhalePass } from './space-whale-pass.ts';
import { createPitPass } from './pit-pass.ts';
import { createSanctuaryPass } from './sanctuary-pass.ts';
import { auroraOver } from '../world/aurora.ts';
import { createEmberDusk } from '../world/ember-dusk.ts';
import { midnightOver } from '../world/midnight-look.ts';
import { skyLightOver } from '../world/sky-light.ts';
import { impressionOver } from '../world/impressionism.ts';
import { DUG_WINDOW_CELLS } from '../world/dug-volume.ts';
import { bedHolding, SAND_BEDS } from '../world/sand-bed.ts';
import { SAND_RIPPLE } from '../world/sand-params.ts';
import { createHaloPass } from './halo-pass.ts';
import { createFinishPass } from './finish-pass.ts';
import { createOcclusionPass } from './occlusion-pass.ts';
import { offsetInView, offsetLens, type Offset } from './temporal.ts';
import { createFigurePass } from './figure-pass.ts';
import { createWendigoPass, type WendigoMesh } from './wendigo-pass.ts';
import { createBreaPass } from './brea-pass.ts';
import { createNightwingPass } from './nightwing-pass.ts';
import { createEmberPass } from './ember-pass.ts';
import { createMedusaPass } from './medusa-pass.ts';
import type { Medusa } from '../world/medusa.ts';
import { createGiantPass } from './giant-pass.ts';
import { createGiantWaterPass } from './giant-water-pass.ts';
import { FRAME } from './frame-layout.ts';
import { createGlowTreePass } from './glow-tree-pass.ts';
import { createFlowerPass } from './flower-pass.ts';
import { createLandmarkPass } from './landmark-pass.ts';
import { createForestPainter } from './forest-pass.ts';
import { createForestShelf } from './forest-shelf.ts';
import { createCloudShadePass, createPassingShadeMaps, shadeLens } from './passing-shade.ts';
import { createTreeShadeMap } from './tree-shade.ts';
import { createTreeShadePass } from './tree-shade-pass.ts';
import { createGrassPass } from './grass-pass.ts';
import { createPortalPass } from './portal-pass.ts';
import { createFogPass } from './fog-pass.ts';
import { createSandPass } from './sand-pass.ts';
import { createWindTexture } from './wind-texture.ts';
import { createViewPipeline, type Runs } from './view-pipeline.ts';
import type { FrameView, RenderStats, PassName } from './view.ts';
import { createStopwatch, type PartCosts } from './stopwatch.ts';
import { createStormDebrisPass } from './storm-debris-pass.ts';
import { createTerrainPass } from './terrain-pass.ts';
import { createWorldResources } from './world-resources.ts';


export type { FigureShot, FrameView, PassName, PortalWindow, RenderStats } from './view.ts';
export { PASSES } from './view.ts';

export interface Renderer {
  readonly render: (view: FrameView, output: GPUTexture, skipped?: ReadonlySet<PassName>) => RenderStats;
  readonly carry: (passage: Passage) => void;
  readonly growTree: (seconds: number) => void;
  readonly settleGas: (seconds: number) => void;
  readonly showRays: (isShown: boolean) => void;
  readonly timeParts: (isWatched: boolean) => void;
  readonly partCosts: () => PartCosts;
}

export interface Ways {
  readonly groundMap: Pick<GroundMap, 'texels'>;
  readonly butterflies: Float32Array<ArrayBuffer>;
}

export interface SkyDwellers {
  readonly whales: readonly Whale[];
  readonly medusas: readonly Medusa[];
}

export function createRenderer(device: GPUDevice, format: GPUTextureFormat, planet: Planet, figureMesh: FigureMesh, boneCount: number, wendigoMesh: WendigoMesh, giant: GiantAsset, whale: WhaleAsset, sky: SkyDwellers, treeSite: TreeSite, rocks: Pick<Rocks, 'all' | 'models'>, ways: Ways): Renderer {
  const frameData = new Float32Array(FRAME.floats);
  const luts = createAtmosphereLuts(device);
  const sands = Array.from({ length: SAND_BEDS }, () => createSandPass(device));
  const wind = createWindTexture(device);
  const treeShadeMap = createTreeShadeMap(device);
  const passing = createPassingShadeMaps(device);
  const world = createWorldResources(device, planet, frameData.byteLength, luts, sands, wind, treeShadeMap, passing, ways.groundMap.texels);
  const shelf = createForestShelf(device, planet.seed);
  const rockShelf = createRockShelf(device, rocks.models);
  const forest = createForestPainter(device, world, planet.seed);
  const treeShade = createTreeShadePass(device, treeShadeMap, shelf, createRockShade(device, treeShadeMap, rocks.all, rockShelf));
  const rockPainter = createRockPainter(device, world, planet.seed, rocks.all, rockShelf);
  const terrain = createTerrainPass(device, world, planet);
  const figure = createFigurePass(device, world, planet.seed, figureMesh, boneCount);
  const wendigo = createWendigoPass(device, world, planet.seed, wendigoMesh);
  const giants = createGiantPass(device, world, planet.seed, giant);
  const giantWater = createGiantWaterPass(device, world, planet.seed);
  const brea = createBreaPass(device, world, planet.seed);
  const nightwings = createNightwingPass(device, world, planet.seed);
  const embers = createEmberPass(device, world, planet.seed);
  const emberDusk = createEmberDusk(planet.seed);
  const creatures = createCreaturePass(device, world, planet.seed);
  const boats = createRowboatPass(device, world, planet.seed);
  const noise = createCloudNoise(device, planet.seed);
  const cloudShade = createCloudShadePass(device, world.frame, noise, passing.clouds);
  const whales = createSpaceWhalePass(device, world, noise, planet.seed, whale, sky.whales);
  const medusas = createMedusaPass(device, world.frame, noise, sky.medusas);
  const ships = createShipPass(device, world, planet.seed);
  const greatShip = createGreatShipPass(device, world, planet.seed);
  const plumes = createPlumePass(device, world, planet.seed);
  const sanctuaries = createSanctuaryPass(device, world, planet.seed);
  const pits = createPitPass(device, world, planet.seed);
  let dugShown = -1;
  const occlusion = createOcclusionPass(device, world.frame);
  const fog = createFogPass(device, world, planet.seed);
  const composite = createCompositePass(device, occlusion, world.frame, world.ripples, noise, luts, whales.rays, fog.volume, planet.seed);
  const glowTree = createGlowTreePass(device, world.frame, treeSite);
  const casters = new Float32Array(CASTER_FLOATS);
  const stopwatch = createStopwatch(device);
  let isTimed = false;
  let frameIndex = 0;
  let offset: Offset = [0, 0];

  const put = (name: string, values: ArrayLike<number>): void => {
    frameData.set(values, FRAME.offsets[name]);
  };

  const describe = (view: FrameView, output: GPUTexture): void => {
    const lens = offsetLens(view, offset);
    put('viewProjection', lens.viewProjection);
    put('inverseViewProjection', lens.inverseViewProjection);
    put('camera', [...view.camera, view.seconds]);
    put('sun', [...view.sun, view.sunIntensity]);
    const aurora = auroraOver(view.camera, view.sun, planet.seed, view.seconds);
    const impression = impressionOver(view.camera, view.sun, planet.seed);
    put('lightTint', [...impression.light, impression.veil]);
    put('shadeTint', [...impression.shade, impression.snow]);
    const midnight = midnightOver(view.camera, view.centre, view.sun, planet.seed);
    put('midnightDark', [...midnight.dark, midnight.strength]);
    put('midnightMiddle', [...midnight.middle, midnight.flare]);
    put('midnightPale', [...midnight.pale, 0]);
    put('midnightToward', [...midnight.toward, 0]);
    const ember = emberDusk.over(view.camera, view.centre, view.sun);
    put('ember', [...ember.toward, ember.strength]);
    embers.upload(ember);
    const shade = shadeLens(view.centre, view.camera, view.sun);
    put('sunRight', [...shade.right, shade.cloudsHeld]);
    put('sunOver', [...shade.over, 0]);
    put('meadowShade', shade.meadow);
    const skyLight = skyLightOver(view.camera, view.sun, planet.seed);
    put('skyToward', [...skyLight.toward, 0]);
    put('skyAway', [...skyLight.away, 0]);
    put('skyAcross', [...skyLight.across, skyLight.saturn]);
    put('groundBounce', [...skyLight.bounce, 0]);
    put('auroraLow', [...aurora.low, aurora.strength]);
    put('auroraHigh', [...aurora.high, 0]);
    put('auroraStorm', [aurora.storm.flux, aurora.storm.energy, aurora.storm.pulsing, aurora.storm.red]);
    put('walker', [...view.walker, 0]);
    put('centre', [...view.centre, 0]);
    const bed = bedHolding(view.sandBeds, view.centre, view.sandBedPressed);
    world.showSandBed(bed);
    put('sand', [...view.sandBeds[bed]!.centre, view.sandBeds[bed]!.face, view.seconds * SAND_RIPPLE.driftMetresPerSecond]);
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

  const finish = createFinishPass(device, format);
  const pipeline = createViewPipeline(
    device,
    { butterflies: createButterflyPass(device, world, planet.seed, ways.butterflies), terrain, sanctuaries, pits, debris: createStormDebrisPass(device, world, planet.seed, treeSite.base), creatures, boats, wendigo, giants, giantWater, nightwings, brea, embers, medusas, whales, ships, greatShip, plumes, figure, fog, composite, glowTree, occlusion, halo: createHaloPass(device, world.frame), finish },
    { grass: (layer) => createGrassPass(device, world, planet.seed, layer), flowers: () => createFlowerPass(device, world, planet.seed), landmarks: () => createLandmarkPass(device, world, planet.seed), trees: () => forest.passFor(shelf), rocks: rockPainter.pass, fireflies: () => createFireflyPass(device, world, planet.seed), solids: () => Object.values(SOLID_LAYERS).map((layer) => createSolidPass(device, world, planet.seed, layer)), portal: () => createPortalPass(device, world.frame) },
    passing.meadow,
    stopwatch,
    describe,
  );

  const upload = (view: FrameView): void => {
    wind.write(view.wind);
    device.queue.writeBuffer(world.ripples, 0, view.ripples);
    device.queue.writeBuffer(world.giantPrints, 0, view.giantPrints);
    figure.upload(view.figureBones);
    packBodyCasters(view.casting, casters);
    sanctuaries.upload(view.sanctuaries, casters);
    device.queue.writeBuffer(world.casters, 0, casters);
    wendigo.upload(view.wendigo);
    giants.upload(view.giants);
    giantWater.upload(view.shedding);
    brea.upload(view.blots, view.blotCount);
    ships.upload(view);
    greatShip.upload(view.pieces);
    plumes.upload(view.puffs, view.puffCount);
    nightwings.upload(view.nightwings);
    whales.upload(view.seconds, view.camera, view.sun);
    whales.strike(view.struck);
    creatures.upload(view.creatureCapsules, view.creatureCapsuleCount);
    boats.upload(view.boats);
    if (view.dug.revision === dugShown) return;
    dugShown = view.dug.revision;
    device.queue.writeTexture({ texture: world.dug }, view.dug.cells() as Uint8Array<ArrayBuffer>, { bytesPerRow: DUG_WINDOW_CELLS, rowsPerImage: DUG_WINDOW_CELLS }, [DUG_WINDOW_CELLS, DUG_WINDOW_CELLS, DUG_WINDOW_CELLS]);
    pits.upload(view.dug.pit());
  };

  return {
    carry: finish.carry,
    growTree: glowTree.settle,
    settleGas: whales.settle,
    showRays: whales.showRays,
    timeParts: (isWatched) => {
      isTimed = isWatched;
    },
    partCosts: stopwatch.costs,
    render: (view, output, skipped = new Set()) => {
      const runs: Runs = (name) => {
        stopwatch.part(name);
        return !skipped.has(name);
      };
      stopwatch.wind(isTimed);
      frameIndex += 1;
      offset = offsetInView(frameIndex, output.width, output.height);
      const finishShot = { steady: { viewProjection: view.viewProjection, inverseViewProjection: view.inverseViewProjection }, camera: view.camera, sun: view.sun, seconds: view.seconds, frameIndex, prism: view.prism, ember: emberDusk.strengthOver(view.camera, view.centre, view.sun), tree: { base: treeSite.base, rage: view.treeRage }, whiteness: view.whiteness };
      upload(view);
      return pipeline.draw(view, output, runs, finishShot, (encoder) => {
        if (runs('tree shade')) treeShade.renew(encoder, view.trees, view.walker, view.sun);
        if (runs('cloud shade')) cloudShade(encoder, view);
        if (runs('sand')) sands[view.sandBedPressed]!.step(encoder, view.sand);
        if (runs('whales')) whales.stir(encoder, view.seconds);
        if (runs('medusas')) medusas.step(encoder, view);
        if (runs('glow tree')) glowTree.grow(encoder, view.seconds, view.detail, view.treeRage);
      });
    },
  };
}
