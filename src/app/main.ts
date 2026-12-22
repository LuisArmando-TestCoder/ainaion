import figureBytes from '../../assets/figure.bin';
import { parseFigureMesh } from '../engine/body/figure-mesh.ts';
import { FIGURE_BONES } from '../engine/body/figure-rig.ts';
import { STEP_SECONDS, startFixedStepLoop } from '../engine/clock/fixed-step.ts';
import { between, type Snapshot } from './interpolation.ts';
import { createGpuContext } from '../engine/gpu/context.ts';
import { createRenderer, type FrameView, type PassName, type RenderStats } from '../engine/gpu/renderer.ts';
import { profileFrames } from './profiler.ts';
import { createSimulation, planetGround, startDirection } from '../engine/physics/simulation.ts';
import { sunDirection } from '../engine/world/sky.ts';
import { add, distanceBetween, normalize, scale as scaled, sub, type Vec3 } from '../engine/math/vec3.ts';
import { headOf } from '../engine/life/creature.ts';
import { buildPlanet } from '../engine/world/planet.ts';
import { WORLD_SEED } from '../engine/world/terrain-params.ts';
import { createSandFeed, packSand } from '../engine/physics/sand-feed.ts';
import { localClock } from '../engine/world/sky.ts';
import { bindCheatPanel } from './cheat-panel.ts';
import { secondsUntil } from './cheats.ts';
import { clockText } from './clock-text.ts';
import { treeSiteNear } from '../engine/world/glow-tree.ts';
import { groundKindAt } from '../engine/world/ground-kind.ts';
import { meadowHomeNear, pastureOf } from '../engine/world/home.ts';
import { nearestPlace, ringAround } from '../engine/world/places.ts';
import { SWIM } from '../engine/anim/swim.ts';
import { SAND_FLOATS } from '../engine/world/sand-params.ts';
import { RIPPLE_FLOATS } from '../engine/physics/ripples.ts';
import { elapsedMilliseconds, measure } from '../engine/clock/stopwatch.ts';
import { detailOf, highestLevel, nextScale, pixelRatioOf, startingScale, strugglingScale } from './render-scale.ts';
import { createStatsOverlay } from './stats-overlay.ts';
import { exposeDebugHandle } from './debug-handle.ts';
import { creatureView } from './creature-camera.ts';
import { createFollowCamera, SPACE_ZOOM, type CameraPose } from './follow-camera.ts';
import { buildFrameView, cameraBeyond, carriedCamera, type Gateways } from './frame-view.ts';
import { eyeHasPassed, eyeThroughOpening, passageThrough, portalPair, solidGround, type Crossing } from '../engine/world/portal.ts';
import { arrivalBeyond, carriedPose, carriedWalker } from '../engine/physics/gateway.ts';
import { createInput } from './input.ts';
import { createHeadingLatch, steerIntent } from './steering.ts';
import { createViewHeading } from './view-heading.ts';
import { createSound } from './audio/sound.ts';

const CAMERA_SIDE_ANGLE = -0.75;
const RESTING_SPEED = 0.05;
const TREE_VIEW_METRES = 60;
const PORTAL_VIEW_METRES = 7;
const GRASSY_MEADOW = 0.05;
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
  const home = measure(timings, 'home', () => meadowHomeNear(startDirection(sunDirection(0)), pastureOf(planet)));
  const treeSite = treeSiteNear(home, planetGround(planet));
  const renderer = measure(timings, 'gpu upload and meshing', () => createRenderer(gpu.device, gpu.format, planet, parseFigureMesh(figureBytes), FIGURE_BONES.length, treeSite));
  const simulation = createSimulation(planetGround(planet), startFrom(params, home));
  simulation.wind.blowHard(params.has('gale'));
  const startZoom = params.has('frozen') ? 1 : SPACE_ZOOM;
  const input = createInput(canvas, 1, CAMERA_SIDE_ANGLE);
  const view = createViewHeading(simulation.walker().forward);
  const sound = createSound();
  const latch = createHeadingLatch();
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat) sound.toggleMute();
  });
  let heading = simulation.walker().forward;
  const camera = createFollowCamera(planet, startZoom);
  const sand = new Float32Array(SAND_FLOATS);
  const sandFeed = createSandFeed();
  const ripples = new Float32Array(RIPPLE_FLOATS);
  let stats: RenderStats = { chunksDrawn: 0, triangles: 0 };

  gpu.device.lost.then((info) => showFailure(`The GPU device was lost: ${info.message}`));
  gpu.device.addEventListener('uncapturederror', (event) => showFailure(`GPU error: ${(event as GPUUncapturedErrorEvent).error.message}`));

  let watched: number | null = null;
  const cameraPose = (): CameraPose => {
    const creature = watched === null ? undefined : simulation.creatures()[watched];
    return creature ? creatureView(creature, camera.pose().fieldOfView) : camera.pose();
  };
  const snapshot = (): Snapshot => ({ body: simulation.body(), camera: cameraPose() });
  const pair = portalPair(planet, home, treeSite.up);
  const meadows = pastureOf(planet);
  const gateways: Gateways = { pair, solid: solidGround(planet), grassy: (point) => meadows.meadow(normalize(point)) > GRASSY_MEADOW };
  let lag: Crossing | null = null;
  const arriveAt = (direction: Vec3, facing?: Vec3): void => {
    simulation.teleport(direction, facing);
    heading = simulation.walker().forward;
    view.carry(() => heading);
    lag = null;
    camera.snap();
    previous = snapshot();
  };
  const passThrough = (before: Vec3): void => {
    const arrival = arrivalBeyond(pair, before, simulation.walker());
    if (!arrival) return;
    simulation.carry(arrival.passage);
    view.carry(arrival.passage.direction);
    latch.carry(arrival.passage.direction);
    heading = arrival.passage.direction(heading);
    previous = { ...previous, body: carriedPose(previous.body, arrival.passage) };
    lag = lag ? null : arrival.crossing;
  };
  const followThrough = (crossing: Crossing): void => {
    const seen = camera.pose();
    camera.aim(eyeThroughOpening(crossing.entry, seen.target, seen.eye));
    if (!eyeHasPassed(crossing.entry, camera.pose().eye)) return;
    const passage = passageThrough(crossing.entry, crossing.exit);
    camera.carry(passage.point);
    previous = { ...previous, camera: carriedCamera(previous.camera, passage) };
    lag = null;
  };
  const cameraInWalkerSpace = (): CameraPose => (lag ? cameraBeyond(camera.pose(), lag.entry, lag.exit) : camera.pose());
  let previous = snapshot();
  let blend = 1;
  const cheatPanel = document.getElementById('cheats');
  if (cheatPanel) {
    bindCheatPanel(cheatPanel, {
      goTo: (place) => {
        const here = normalize(simulation.walker().position);
        const gate = place === 'portal' ? pair?.near : place === 'far-portal' ? pair?.far : undefined;
        const there = gate ? normalize(add(gate.origin, scaled(gate.normal, PORTAL_VIEW_METRES))) : place === 'tree' ? ringAround(treeSite.up, TREE_VIEW_METRES)[0] : place === 'portal' || place === 'far-portal' ? undefined : nearestPlace(planet, place, here, SWIM.depth);
        if (!there) return false;
        arriveAt(there, gate && scaled(gate.normal, -1));
        return true;
      },
      setHour: (hour) => simulation.skip(secondsUntil(hour, localClock(simulation.walker().position, simulation.seconds()))),
      lockSprint: input.lockSprint,
      blowHard: simulation.wind.blowHard,
    });
  }

  let stepMilliseconds = 0;
  const step = (seconds: number): void => {
    stepMilliseconds = elapsedMilliseconds(() => advance(seconds));
  };
  const advance = (seconds: number): void => {
    previous = snapshot();
    const controls = input.read(seconds);
    const seen = cameraInWalkerSpace();
    const cameraForward = sub(seen.target, seen.eye);
    const steerBy = latch.reference(controls.move, cameraForward, normalize(simulation.walker().position));
    const before = simulation.walker().position;
    simulation.step(steerIntent(controls.move, steerBy, simulation.walker()), seconds);
    heading = view.step(simulation.walker(), cameraForward, controls.looking, seconds);
    passThrough(before);
    const walker = simulation.walker();
    const ears = cameraInWalkerSpace();
    sound.update({ ears: { position: ears.eye, forward: normalize(sub(ears.target, ears.eye)), up: ears.up }, breath: simulation.breath(), mouth: simulation.body().head, noises: simulation.noises(), water: simulation.nearestWater(), ground: groundKindAt(planet, walker.position), windAt: simulation.wind.at }, seconds);
    const back = lag && passageThrough(lag.exit, lag.entry);
    camera.update(back ? carriedWalker(walker, back) : walker, { heading: back ? back.direction(heading) : heading, yaw: controls.orbit, pitch: controls.pitch, zoom: controls.zoom, resting: Math.abs(walker.speed) < RESTING_SPEED }, seconds);
    if (lag) followThrough(lag);
  };

  const viewFor = (output: GPUTexture, detail: number): FrameView => {
    const shown = between(previous, snapshot(), blend);
    const seconds = simulation.seconds();
    packSand(sandFeed.next({ ...simulation.walker(), feet: simulation.footDrags() }, simulation.footprints.at(seconds), simulation.footprints.count(), seconds, (position) => groundKindAt(planet, position)), sand);
    return buildFrameView(simulation, { camera: shown.camera, body: shown.body, aspect: output.width / output.height, blend, detail, lag }, sand, ripples, gateways);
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
    watchCreature: (index) => {
      watched = index;
      previous = snapshot();
    },
    drawInto,
    growTree: renderer.growTree,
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
        creatures: simulation.creatures().map((creature) => ({ mood: creature.mind.chore ?? creature.mind.mood, metres: Number(distanceBetween(headOf(creature), walker.position).toFixed(1)) })),
      };
    },
  });
  document.body.dataset.state = 'running';
  if (params.has('frozen')) return;
  startFixedStepLoop({ step, draw });
}

start().catch((error: unknown) => showFailure(error instanceof Error ? error.message : String(error)));
