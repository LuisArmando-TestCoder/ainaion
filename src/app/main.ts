/** @central The composition root. Every system is created and wired here once: planet, simulation, renderer, camera, input, sound, portal travel and the cheat panel. The fixed step runs in `advance`, the picture is built in `viewFor`. */
import figureBytes from '../../assets/figure.bin';
import wendigoBytes from '../../assets/wendigo.bin';
import whaleBytes from '../../assets/whale.bin';
import { SWIM } from '../engine/anim/index.ts';
import { FIGURE_BONES, parseFigureMesh } from '../engine/body/index.ts';
import { elapsedMilliseconds, measure, startFixedStepLoop, STEP_SECONDS } from '../engine/clock/index.ts';
import { createGpuContext, createRenderer, type FrameView, type PassName, type RenderStats } from '../engine/gpu/index.ts';
import { headOf, parseWendigo } from '../engine/life/index.ts';
import { add, distanceBetween, dot, normalize, scale as scaled, sub, type Vec3 } from '../engine/math/index.ts';
import { carriedPose, doorPair, createSandPlaces, createSimulation, createWendigo, packSand, planetGround, RIPPLE_FLOATS } from '../engine/physics/index.ts';
import { buildPlanet, clearOfGrounds, clearOfTrunk, createDugVolume, createForest, FIRST_HOME, createSight, createVolume, groundKindAt, localClock, meadowHomeNear, nearestGardenGate, nearestMossyWood, nearestPillarField, nearestPlace, pastureOf, archesNear, gardenDoors, gardenPairNear, nearestPair, nextCrossing, CROSSING, parseWhale, type Portal, type PortalPair, ringAround, SAND_FLOATS, sightAmong, solidGround, surfaceRadius, treeSiteNear, WHALES, WORLD_SEED } from '../engine/world/index.ts';
import { between, type Snapshot } from './interpolation.ts';
import { profileFrames } from './profiler.ts';
import { bindCheatPanel } from './cheat-panel.ts';
import { hourOf, secondsUntil } from './cheats.ts';
import { clockText } from './clock-text.ts';
import { detailOf, highestLevel, nextScale, pixelRatioOf, startingScale, strugglingScale } from './render-scale.ts';
import { createStatsOverlay } from './stats-overlay.ts';
import { exposeDebugHandle } from './debug-handle.ts';
import { BESIDE_WHALE, creatureView, monsterView, whaleView } from './creature-camera.ts';
import { createFollowCamera, SPACE_ZOOM, type CameraPose } from './follow-camera.ts';
import { createDigging } from './digging.ts';
import { createSanctuaries, SANCTUARY_PLAY } from './sanctuaries.ts';
import { buildFrameView } from './frame-view.ts';
import { carriedCamera, type Gateways, lensOf } from './portal-views.ts';
import { createPointOfView, POINT_OF_VIEW } from './point-of-view.ts';
import { createPortalTravel } from './portal-travel.ts';
import { createInput } from './input.ts';
import { createHeadingLatch, steerIntent } from './steering.ts';
import { createViewHeading } from './view-heading.ts';
import { createSound } from './audio/sound.ts';

const CAMERA_SIDE_ANGLE = -0.75;
const RESTING_SPEED = 0.05;
const TREE_VIEW_METRES = 60;
const PORTAL_VIEW_METRES = 7;
const MONSTER_VIEW_METRES = 10;
const GLADES = { home: 7, glowTree: 24 } as const;
const STRUGGLING_DETAIL = detailOf(strugglingScale());
function showFailure(message: string): void {
  const notice = document.getElementById('notice');
  if (notice) notice.textContent = message;
  document.body.dataset.state = 'failed';
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function startFrom(params: URLSearchParams, home: Vec3): Vec3 {
  const at = params.get('at')?.split(',').map(Number);
  return at?.length === 3 && at.every(Number.isFinite) ? normalize(at as unknown as Vec3) : home;
}

async function start(): Promise<void> {
  const canvas = document.getElementById('world');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing #world canvas.');
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') ?? WORLD_SEED);
  const gpu = await createGpuContext(canvas);
  await nextFrame();
  const timings: Record<string, number> = {};
  const planet = measure(timings, 'planet', () => buildPlanet(seed));
  const home = measure(timings, 'home', () => meadowHomeNear(FIRST_HOME, pastureOf(planet)));
  const treeSite = treeSiteNear(home, planetGround(planet));
  const radiusUnder = (direction: Vec3): number => surfaceRadius(planet, direction);
  const doors = gardenDoors(seed);
  const sanctuaries = createSanctuaries(seed);
  const forest = createForest(planet, clearOfGrounds(planet, [{ up: home, metres: GLADES.home }, { up: treeSite.up, metres: GLADES.glowTree }]));
  forest.plantFrom(startFrom(params, home));
  const wendigoAsset = parseWendigo(wendigoBytes);
  const renderer = measure(timings, 'gpu upload and meshing', () => createRenderer(gpu.device, gpu.format, planet, parseFigureMesh(figureBytes), FIGURE_BONES.length, wendigoAsset, parseWhale(whaleBytes), treeSite));
  const dug = createDugVolume();
  const simulation = createSimulation(planetGround(planet, sanctuaries.standing, dug, forest), startFrom(params, home));
  const wendigo = createWendigo(wendigoAsset, simulation.monster(), simulation.ground);
  simulation.wind.blowHard(params.has('gale'));
  const startZoom = params.has('frozen') ? 1 : SPACE_ZOOM;
  const input = createInput(canvas, 1, CAMERA_SIDE_ANGLE);
  const view = createViewHeading(simulation.walker().forward);
  const sound = createSound();
  const latch = createHeadingLatch();
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat) sound.toggleMute();
    if (event.code === POINT_OF_VIEW.toggleKey && !event.repeat) pointOfView.toggle();
  });
  let heading = simulation.walker().forward;
  const standing = solidGround(planet);
  const volume = createVolume((point) => standing(point) && !dug.dugAt(point));
  const sight = sightAmong(createSight(volume), sanctuaries.standing);
  const digging = createDigging(planet, dug, volume);
  const camera = createFollowCamera(sight, startZoom);
  const pointOfView = createPointOfView();
  const sand = new Float32Array(SAND_FLOATS);
  const sandPlaces = createSandPlaces();
  const ripples = new Float32Array(RIPPLE_FLOATS);
  let stats: RenderStats = { chunksDrawn: 0, triangles: 0 };

  gpu.device.lost.then((info) => showFailure(`The GPU device was lost: ${info.message}`));
  gpu.device.addEventListener('uncapturederror', (event) => showFailure(`GPU error: ${(event as GPUUncapturedErrorEvent).error.message}`));

  let watched: (() => CameraPose) | null = null;
  const cameraPose = (): CameraPose => (watched ? watched() : camera.pose());
  const watch = (view: (() => CameraPose) | null): void => {
    watched = view;
    previous = snapshot();
  };
  const snapshot = (): Snapshot => ({ body: simulation.body(), camera: cameraPose() });
  let pair: PortalPair | null = gardenPairNear(doors, home);
  const pairInPlay = (): PortalPair | null => {
    const { door } = simulation.monster();
    const here = simulation.walker().position;
    return nearestPair(here, [gardenPairNear(doors, here), sanctuaries.pair(), door && doorPair(door)]);
  };
  const archesInPlay = (): readonly Portal[] => archesNear(doors, simulation.walker().position, pair, sanctuaries.pair());
  let arches = archesInPlay();
  const gateways = (): Gateways => ({ pair, arches, sight });
  const travel = createPortalTravel(() => pair, {
    being: [
      simulation.carry,
      () => sanctuaries.crossed(pair),
      (passage) => view.carry(passage.direction),
      (passage) => latch.carry(passage.direction),
      (passage) => {
        heading = passage.direction(heading);
        previous = { ...previous, body: carriedPose(previous.body, passage) };
      },
    ],
    camera: [
      (passage) => camera.carry(passage.point),
      (passage) => pointOfView.carry(passage.direction),
      (passage) => {
        previous = { ...previous, camera: carriedCamera(previous.camera, passage) };
      },
    ],
  });
  const arriveAt = (direction: Vec3, facing?: Vec3): void => {
    simulation.teleport(clearOfTrunk(forest, direction), facing);
    heading = simulation.walker().forward;
    view.carry(() => heading);
    travel.rejoin();
    camera.snap();
    previous = snapshot();
  };
  let previous = snapshot();
  let blend = 1;
  const watchCrossing = (): boolean => {
    const crossing = nextCrossing(planet, simulation.seconds());
    if (!crossing) return false;
    simulation.skip(crossing.seconds - CROSSING.leadSeconds - simulation.seconds());
    arriveAt(crossing.direction, crossing.sun);
    input.lookTo(CROSSING.lookAside, Math.asin(dot(crossing.direction, crossing.sun)));
    return true;
  };
  const cheatPanel = document.getElementById('cheats');
  if (cheatPanel) {
    bindCheatPanel(cheatPanel, {
      goTo: (place) => {
        if (place === 'whale-rays') return watchCrossing();
        const here = normalize(simulation.walker().position);
        const gate = place === 'portal' ? pair?.near : place === 'far-portal' ? pair?.far : undefined;
        const there = gate ? normalize(add(gate.origin, scaled(gate.normal, PORTAL_VIEW_METRES))) : place === 'tree' ? ringAround(treeSite.up, TREE_VIEW_METRES)[0] : place === 'portal' || place === 'far-portal' || place === 'ruins' || place === 'wood' || place === 'garden' || place === 'pillars' || place === 'monster' ? undefined : nearestPlace(planet, place, here, SWIM.depth);
        const wood = place === 'wood' ? nearestMossyWood(forest, here) : undefined;
        if (wood) {
          arriveAt(wood);
          return true;
        }
        const garden = place === 'garden' ? nearestGardenGate(here, planet.seed) : undefined;
        if (garden) {
          arriveAt(garden.at, garden.facing);
          return true;
        }
        const ruins = place === 'ruins' ? sanctuaries.wayIn(here, radiusUnder) : undefined;
        if (ruins) {
          arriveAt(ruins.at, ruins.facing);
          input.lookTo(0, SANCTUARY_PLAY.lookUp);
          return true;
        }
        if (place === 'monster') {
          const { at, heading: ahead } = simulation.monster();
          arriveAt(normalize(add(at, scaled(ahead, MONSTER_VIEW_METRES))), scaled(ahead, -1));
          return true;
        }
        const colonnade = place === 'pillars' ? nearestPillarField(here, planet.seed) : undefined;
        if (colonnade) {
          arriveAt(colonnade);
          return true;
        }
        if (!there) return false;
        arriveAt(there, gate && scaled(gate.normal, -1));
        return true;
      },
      setHour: (hour) => simulation.skip(secondsUntil(hourOf(hour, simulation.walker().position), localClock(simulation.walker().position, simulation.seconds()))),
      lockSprint: input.lockSprint,
      blowHard: simulation.wind.blowHard,
      showRays: renderer.showRays,
    });
  }

  let stepMilliseconds = 0;
  const step = (seconds: number): void => {
    stepMilliseconds = elapsedMilliseconds(() => advance(seconds));
  };
  const advance = (seconds: number): void => {
    previous = snapshot();
    forest.plantFrom(normalize(simulation.walker().position));
    const controls = input.read(seconds);
    const seen = travel.inBeingSpace(camera.pose());
    const cameraForward = sub(seen.target, seen.eye);
    const steerBy = latch.reference(controls.move, cameraForward, normalize(simulation.walker().position));
    const before = simulation.walker().position;
    sanctuaries.step(before, { ...lensOf(seen, canvas.clientWidth / Math.max(1, canvas.clientHeight)), eye: seen.eye, sight, isCaughtUp: !travel.lag() }, seconds);
    sanctuaries.newRipples().forEach((spot) => simulation.ripples.add(spot, simulation.seconds(), SANCTUARY_PLAY.rippleStrength));
    simulation.step(steerIntent(controls.move, steerBy, simulation.walker()), seconds);
    wendigo.step(simulation.monster(), seconds);
    heading = view.step(simulation.walker(), cameraForward, controls.looking, seconds);
    travel.beingMoved(before, simulation.walker().position);
    if (!travel.lag()) {
      pair = pairInPlay();
      arches = archesInPlay();
    }
    digging.step(simulation.walker(), controls.move.digging, seconds);
    const walker = simulation.walker();
    const ears = travel.inBeingSpace(camera.pose());
    sound.update({ ears: { position: ears.eye, forward: normalize(sub(ears.target, ears.eye)), up: ears.up }, breath: simulation.breath(), mouth: simulation.body().head, noises: [...simulation.noises(), ...wendigo.noises()], limbsInWater: simulation.limbsInWater(), water: simulation.nearestWater(), pouring: sanctuaries.pouringAt(ears.eye), ground: groundKindAt(planet, walker.position), windAt: simulation.wind.at }, seconds);
    const quake = sanctuaries.quakeAt(walker.position);
    if (quake > 0) camera.quake(quake);
    const followed = travel.followed(walker, heading);
    camera.update(followed.walker, { heading: followed.heading, yaw: controls.orbit, pitch: controls.pitch, zoom: controls.zoom, resting: Math.abs(walker.speed) < RESTING_SPEED }, seconds);
    camera.look(pointOfView.view(camera.pose(), followed.walker.position, followed.walker.forward, seconds));
    camera.aim(travel.squeezedEye(camera.pose()));
    travel.cameraMoved(camera.pose().eye);
  };

  const viewFor = (output: GPUTexture, detail: number): FrameView => {
    const shown = between(previous, snapshot(), blend);
    const seconds = simulation.seconds();
    packSand(sandPlaces.next({ ...simulation.walker(), feet: simulation.footDrags() }, simulation.footprints.at(seconds), simulation.footprints.count(), seconds, (position) => groundKindAt(planet, position)), sand);
    return buildFrameView(simulation, wendigo, { camera: shown.camera, body: shown.body, aspect: output.width / output.height, blend, detail, lag: travel.lag() }, { pressing: sand, beds: sandPlaces.beds(), pressed: sandPlaces.active() }, ripples, gateways(), digging.view(), sanctuaries.shown(), forest.plots());
  };
  const drawInto = (output: GPUTexture, skipped: ReadonlySet<PassName> = new Set(), detail = 1): void => {
    stats = renderer.render(viewFor(output, detail), output, skipped);
  };

  const clockElement = document.getElementById('clock');
  const showClock = (): void => {
    const text = clockText(localClock(simulation.walker().position, simulation.seconds()));
    if (clockElement && clockElement.textContent !== text) clockElement.textContent = text;
  };
  const statsElement = document.getElementById('stats');
  const overlay = statsElement ? createStatsOverlay(statsElement, params.has('stats')) : undefined;
  let scale = startingScale();
  const draw = (stepBlend: number, frameSeconds: number): void => {
    blend = stepBlend;
    scale = nextScale(scale, frameSeconds, highestLevel(devicePixelRatio));
    const ratio = pixelRatioOf(scale);
    const output = gpu.present(Math.max(1, Math.floor(canvas.clientWidth * ratio)), Math.max(1, Math.floor(canvas.clientHeight * ratio)));
    drawInto(output, new Set(), detailOf(scale));
    showClock();
    overlay?.record({ frameSeconds, width: output.width, height: output.height, pixelRatio: ratio, chunks: stats.chunksDrawn, triangles: stats.triangles, stepMilliseconds });
  };

  exposeDebugHandle({
    device: gpu.device,
    format: gpu.format,
    step,
    stepSeconds: STEP_SECONDS,
    setView: (zoom, orbit, pitch = 0) => {
      input.setZoom(zoom);
      camera.snap();
      camera.update(simulation.walker(), { heading, yaw: CAMERA_SIDE_ANGLE + orbit, pitch, zoom, resting: false }, 0);
    },
    watchCreature: (index) => watch(index === null ? null : () => creatureView(simulation.creatures()[index]!, camera.pose().fieldOfView)),
    watchWhale: (index, standpoint = BESIDE_WHALE) => watch(index === null ? null : () => whaleView(WHALES[index]!, simulation.seconds(), standpoint, camera.pose().fieldOfView)),
    watchMonster: (standpoint) => watch(standpoint === null ? null : () => monsterView(simulation.monster(), standpoint, camera.pose().fieldOfView)),
    drawInto,
    growTree: (seconds) => {
      renderer.growTree(seconds);
      renderer.layTrees();
    },
    settleGas: () => renderer.settleGas(simulation.seconds()),
    profile: (output, frames) =>
      profileFrames(
        { device: gpu.device, step: () => step(STEP_SECONDS), buildView: () => viewFor(output, STRUGGLING_DETAIL), render: (target, skipped) => drawInto(target, skipped, STRUGGLING_DETAIL) },
        output,
        frames,
      ),
    state: () => {
      const walker = simulation.walker();
      return {
        position: [...walker.position],
        footprints: simulation.footprints.at(simulation.seconds()).length,
        seconds: simulation.seconds(),
        blocked: walker.blocked,
        chunksDrawn: stats.chunksDrawn,
        triangles: stats.triangles,
        buildMilliseconds: timings,
        ruins: sanctuaries.growths(),
        monster: { errand: simulation.monster().errand, metres: Number(distanceBetween(simulation.monster().at, walker.position).toFixed(1)), openness: simulation.monster().door?.openness ?? 0 },
        creatures: simulation.creatures().map((creature) => ({ mood: creature.mind.chore ?? creature.mind.mood, metres: Number(distanceBetween(headOf(creature), walker.position).toFixed(1)) })),
      };
    },
  });
  document.body.dataset.state = 'running';
  if (params.has('frozen')) return;
  startFixedStepLoop({ step, draw });
}

start().catch((error: unknown) => showFailure(error instanceof Error ? error.message : String(error)));
