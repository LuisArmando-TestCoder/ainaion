/** @central The composition root. Every system is created and wired here once: planet, simulation, renderer, camera, input, sound, portal travel and the menu. The fixed step runs in `advance`, the picture is built in `viewFor`. Restarting ends one playthrough through its signal, which lets go of everything it held, and begins another. */
import figureBytes from '../../assets/figure.bin';
import wendigoBytes from '../../assets/wendigo.bin';
import giantBytes from '../../assets/giant.bin';
import whaleBytes from '../../assets/whale.bin';
import { SWIM } from '../engine/anim/index.ts';
import { FIGURE_BONES, parseFigureMesh } from '../engine/body/index.ts';
import { createWorkbench, elapsedMilliseconds, startFixedStepLoop, STEP_SECONDS, timed } from '../engine/clock/index.ts';
import { compiled, createFigureShape, createGpuContext, createRendererPatiently, createWhiteRoomPass, type FrameView, FOUNDATION, type PassName, type RenderStats, WHOLLY_OPEN } from '../engine/gpu/index.ts';
import { FLOCK, headOf, keepsOffTrail, parseGiant, parseWendigo } from '../engine/life/index.ts';
import { add, anyPerpendicular, atOnce, distanceBetween, dot, hurried, normalize, type Patient, rotateAround, scale as scaled, sub, type Vec3 } from '../engine/math/index.ts';
import { carriedPose, carriedSelf, doorPair, createSandPlaces, createSimulation, createGiants, createTrodden, giantRoutePatiently, createWendigo, packSand, planetGround, RIPPLE_FLOATS, upOf } from '../engine/physics/index.ts';
import { buildPlanet, createDugVolume, FIRST_HOME, createSight, createVolume, groundKindAt, localClock, meadowHomeNear, nearestGardenGate, nearestPillarField, nearestPlace, pastureOf, PLANET, archesNear, gardenDoors, gardenPairNear, nearestPair, beforeSun, nextCrossing, type WhaleCrossing, CROSSING, parseWhale, type Portal, type PortalPair, ringAround, SAND_FLOATS, type Sight, sightAmong, solidGround, sunDirection, surfaceRadius, treeSiteNear, type Whale, whaleAt, createWhaleHerd, WORLD_SEED, treeRooms, clearOfGrounds, clearOfTrunk, createForest, createRocksPatiently, butterfliesOver, createPathsPatiently, pathViewNear, createGroundMapPatiently, clearingsOf, PATHS, GROUND_MAP, MEDUSA_FLOCKS, createMedusaShoal, type GroundKind, type Place, PLACES, FOREST, nearestMossyWood, PORTAL, SEA_RADIUS, type Storm, stormAt, stormLight, stormQuake } from '../engine/world/index.ts';
import { between, type Snapshot } from './interpolation.ts';
import { profileFrames } from './profiler.ts';
import { type CheatPlace, hourOf, secondsUntil } from './cheats.ts';
import { createOpening, leanLeft, type Opening } from './opening.ts';
import { createRoomScene, type Scene } from './room-scene.ts';
import { createWhiteRoom, OPEN_SIGHT, passageBetween, ROOM_ZOOM } from './white-room.ts';
import { bindMenu, type Switch, SWITCHES } from './menu-panel.ts';
import { createMenuMotion } from './menu-motion.ts';
import { createReadout } from './readout.ts';
import { detailOf, highestLevel, nextScale, pixelRatioOf, startingScale, strugglingScale } from './render-scale.ts';
import { exposeDebugHandle } from './debug-handle.ts';
import { BESIDE_GIANT, BESIDE_WHALE, creatureView, giantView, monsterView, whaleView, shipView } from './creature-camera.ts';
import { type CameraPose, carriedCamera, createFollowCamera } from './follow-camera.ts';
import { createDigging } from './digging.ts';
import { createSanctuaries, SANCTUARY_PLAY } from './sanctuaries.ts';
import { createSkyFlock } from './sky-flock.ts';
import { buildFrameView } from './frame-view.ts';
import { createShownGiants } from './giants-shown.ts';
import { type Gateways, lensOf } from './portal-views.ts';
import { createPointOfView } from './point-of-view.ts';
import { createPortalTravel, sightThrough } from './portal-travel.ts';
import { createInput } from './input.ts';
import { createHeadingLatch, steerIntent } from './steering.ts';
import { createEnding } from './ending.ts';
import { createViewHeading } from './view-heading.ts';
import { createSound } from './audio/sound.ts';
import { createWalls } from './audio/walls.ts';
import { type HeardWhale } from './audio/whale-loudness.ts';

const CAMERA_SIDE_ANGLE = -0.75;
const START_ZOOM = 1;
const RESTING_SPEED = 0.05;
const TREE_VIEW_METRES = 84;
const PORTAL_VIEW_METRES = 7;
const VIEW_ROOM = { grounds: 8, rocks: 24 } as const;
const FORMATION_LOOK_UP = -0.12;
const isGround = (place: CheatPlace): place is Place => (PLACES as readonly string[]).includes(place);
const MONSTER_VIEW_METRES = 10;
const GLADES = { home: 7, glowTree: 24 } as const;
const GIANT_VIEW_METRES = 95;
const GIANT_LOOK_UP = 0.3;
const MEDUSA_VIEW = { besideMetres: 62, lookUp: 0.8, lookAside: 0.4 } as const;
const WORK_MILLISECONDS = { inTheRoom: 14, inTheWorld: 4 } as const;
const STRUGGLING_DETAIL = detailOf(strugglingScale());
function showFailure(message: string): void {
  if (document.body.dataset.state === 'failed') return;
  const notice = document.getElementById('notice');
  if (notice) notice.textContent = message;
  document.body.dataset.state = 'failed';
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

interface Look {
  readonly aside: number;
  readonly up: number;
}

function startFrom(params: URLSearchParams, home: Vec3): Vec3 {
  const at = params.get('at')?.split(',').map(Number);
  return at?.length === 3 && at.every(Number.isFinite) ? normalize(at as unknown as Vec3) : home;
}

function whalesHeard(whales: readonly Whale[], ears: Vec3, seconds: number): readonly HeardWhale[] {
  const sun = sunDirection(seconds);
  return whales.map((whale) => {
    const pose = whaleAt(whale, seconds);
    return { at: pose.at, lengthMetres: whale.lengthMetres, beforeSun: beforeSun(pose, whale.lengthMetres, sun, ears) };
  });
}

async function begin(signal: AbortSignal, restart: () => void): Promise<void> {
  const canvas = document.getElementById('world');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing #world canvas.');
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') ?? WORLD_SEED);
  const isFrozen = params.has('frozen');
  const isFilmed = params.get('frozen') === 'opening';
  const opensInTheRoom = !isFrozen || isFilmed;
  const opensBySun = opensInTheRoom && !params.has('at');
  const gpu = await createGpuContext(canvas);
  if (signal.aborted) return;
  signal.addEventListener('abort', () => gpu.device.destroy(), { once: true });
  gpu.device.lost.then((info) => {
    if (!signal.aborted) showFailure(`The GPU device was lost: ${info.message}`);
  });
  gpu.device.addEventListener('uncapturederror', (event) => showFailure(`GPU error: ${(event as GPUUncapturedErrorEvent).error.message}`), { signal });

  const roomPass = createWhiteRoomPass(gpu.device, gpu.format);
  const room = createWhiteRoom(roomPass, sunDirection(0));
  let isMenuOpen = (): boolean => false;
  const input = createInput(canvas, START_ZOOM, opensBySun ? CROSSING.lookAside : CAMERA_SIDE_ANGLE, () => !isMenuOpen(), signal);
  let seeing = OPEN_SIGHT;
  const clearShare: Sight['clearShare'] = (from, to) => seeing.clearShare(from, to);
  const camera = createFollowCamera({ clearShare, clear: (from, to) => clearShare(from, to) === 1 }, START_ZOOM);
  const view = createViewHeading(room.simulation.walker().forward);
  const latch = createHeadingLatch();
  const roomScene = createRoomScene(gpu.device, roomPass, room, { input, camera, view, latch });
  let scene: Scene = roomScene;
  let paceOfTime = (): number => 1;
  let scale = startingScale();
  const present = (): GPUTexture => {
    const ratio = pixelRatioOf(scale);
    return gpu.present(Math.max(1, Math.floor(canvas.clientWidth * ratio)), Math.max(1, Math.floor(canvas.clientHeight * ratio)));
  };
  const bench = createWorkbench();
  const lay = async <Result>(work: Patient<Result>): Promise<Result> => (isFrozen ? hurried(work) : bench.lay(work));
  let drawWorld: ((blend: number, frameSeconds: number) => void) | undefined;
  if (!isFrozen) {
    startFixedStepLoop({
      step: (seconds) => scene.step(seconds),
      draw: (blend, frameSeconds) => {
        if (drawWorld) drawWorld(blend, frameSeconds);
        else if (roomPass.isReady()) roomScene.draw(present(), blend);
        bench.workFor(drawWorld ? WORK_MILLISECONDS.inTheWorld : WORK_MILLISECONDS.inTheRoom);
      },
      timeScale: () => paceOfTime(),
    }, signal);
  }

  const timings: Record<string, number> = {};
  const built = async <Result>(name: string, work: Patient<Result>): Promise<Result> => {
    const result = await lay(timed(timings, name, work));
    signal.throwIfAborted();
    return result;
  };
  const figure = await built('figure', atOnce(() => createFigureShape(gpu.device, parseFigureMesh(figureBytes), FIGURE_BONES.length)));
  room.welcome(figure);
  const planet = await built('planet', atOnce(() => buildPlanet(seed)));
  const home = await built('home', atOnce(() => meadowHomeNear(FIRST_HOME, pastureOf(planet))));
  const treeSite = await built('tree site', atOnce(() => treeSiteNear(home, planetGround(planet))));
  const radiusUnder = (direction: Vec3): number => surfaceRadius(planet, direction);
  const doors = gardenDoors(seed);
  const sanctuaries = await built('sanctuaries', atOnce(() => createSanctuaries(seed)));
  const route = await built('giants', giantRoutePatiently(planet, treeSite.up));
  const offTrail = keepsOffTrail(route, PLANET.radius);
  const clearGround = clearOfGrounds(planet, [{ up: home, metres: GLADES.home }, { up: treeSite.up, metres: GLADES.glowTree }]);
  const pathGround = clearOfGrounds(planet, [{ up: treeSite.up, metres: GLADES.glowTree }]);
  const freeGround = (direction: Vec3, metres: number): boolean => clearGround(direction, metres) && offTrail(direction, metres);
  const rocks = await built('rocks', createRocksPatiently(planet, freeGround));
  const paths = await built('paths', createPathsPatiently(planet, { isClear: (direction, metres) => pathGround(direction, metres) && !rocks.near(direction, metres), aside: rocks.clearOf }));
  const groundMap = await built('ground map', createGroundMapPatiently(paths, [...rocks.all.map(({ up, reach }) => ({ up, radius: reach })), ...clearingsOf(seed)]));
  const forest = await built('forest', atOnce(() => createForest(planet, (direction, metres) => freeGround(direction, metres) && !rocks.crowdsTrees(direction, metres) && groundMap.pathMetres(direction) > Math.min(metres + PATHS.treesBeside, GROUND_MAP.reach * 0.99))));
  const start = startFrom(params, home);
  await built('trees at the start', forest.plantAround(start, FOREST.onArrivalMetres));
  const wendigoAsset = await built('wendigo', atOnce(() => parseWendigo(wendigoBytes)));
  const giantAsset = await built('giant', atOnce(() => parseGiant(giantBytes)));
  const whaleAsset = await built('whale', atOnce(() => parseWhale(whaleBytes)));
  const skyline = (direction: Vec3): number => Math.max(surfaceRadius(planet, direction), rocks.topAt(direction));
  const herd = await built('herd', atOnce(() => createWhaleHerd(planet, scaled(start, surfaceRadius(planet, start)), 0, skyline)));
  const shoal = await built('medusas', atOnce(() => createMedusaShoal(MEDUSA_FLOCKS, { skyline: (direction) => Math.max(SEA_RADIUS, skyline(direction)), closed: treeRooms(treeSite) }, start, 0)));
  const butterflies = await built('butterflies', atOnce(() => butterfliesOver(paths, planet)));
  const renderer = await built('gpu upload', createRendererPatiently(gpu.device, gpu.format, planet, { figure, wendigo: wendigoAsset, giant: giantAsset, whale: whaleAsset, herd: herd.whales, medusas: shoal.medusas }, treeSite, rocks, { groundMap, butterflies }));
  const meshing = built('meshing', renderer.furnish());
  const dug = createDugVolume();
  const trodden = createTrodden();
  const simulation = createSimulation(planetGround(planet, sanctuaries.standing, dug, forest, trodden, rocks), start, undefined, treeSite.base);
  const { ground } = simulation;
  const kindUnder = (position: Vec3): GroundKind => ground.kindAt?.(normalize(position)) ?? groundKindAt(planet, position);
  const skyFlock = createSkyFlock(simulation.walker().position, simulation.seconds(), treeRooms(treeSite), herd.whales);
  const wendigo = createWendigo(wendigoAsset, simulation.monster(), simulation.ground);
  const giants = createGiants(giantAsset, planet, treeSite.up, simulation.ripples, route);
  const shownGiants = createShownGiants(giants, giantAsset);
  const motion = createMenuMotion(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sound = createSound(signal);
  signal.addEventListener('abort', sound.close, { once: true });
  let heading = simulation.walker().forward;
  const standing = solidGround(planet);
  const volume = createVolume((point) => (standing(point) && !dug.dugAt(point)) || rocks.holds(point));
  const sight = sightAmong(createSight(volume), sanctuaries.standing);
  const walls = createWalls(sight);
  const digging = createDigging(planet, dug, volume, kindUnder);
  const pointOfView = createPointOfView();
  const sand = new Float32Array(SAND_FLOATS);
  const sandPlaces = createSandPlaces();
  const ripples = new Float32Array(RIPPLE_FLOATS);
  let stats: RenderStats = { chunksDrawn: 0, triangles: 0 };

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
      camera.carry,
      renderer.carry,
      (passage) => pointOfView.carry(passage.direction),
      (passage) => {
        previous = { ...previous, camera: carriedCamera(previous.camera, passage) };
      },
    ],
  });
  const standAt = (direction: Vec3, facing?: Vec3): void => {
    forest.plantFrom(direction, FOREST.onArrivalMetres);
    simulation.teleport(clearOfTrunk(forest, rocks.clearOf(direction)), facing);
    heading = simulation.walker().forward;
    view.carry(() => heading);
    travel.rejoin();
  };
  const arriveAt = (direction: Vec3, facing?: Vec3): void => {
    standAt(direction, facing);
    camera.snap();
    hasArrived = true;
  };
  let previous = snapshot();
  let hasArrived = false;
  let blend = 1;
  const greetShips = (): boolean => {
    const here = simulation.walker().position;
    const leader = skyFlock.summon(here, simulation.seconds());
    arriveAt(normalize(here), normalize(sub(leader, here)));
    input.lookTo(0, FLOCK.greetedLookingUp);
    return true;
  };
  const ending = createEnding({
    heart: treeSite.base,
    simulation,
    terrain: { under: ground.under, waterRadius: SEA_RADIUS },
    keptOff: doors.map(({ portal }) => ({ at: portal.origin, metres: PORTAL.width })),
    wakeAt: arriveAt,
  });
  const stormHere = (): Storm => stormAt(treeSite.base, simulation.walker().position);
  const crossingAhead = (): WhaleCrossing | null => nextCrossing(planet, normalize(simulation.walker().position), simulation.seconds(), { skyline, isOpen: (direction) => freeGround(direction, VIEW_ROOM.grounds) && !rocks.near(direction, VIEW_ROOM.rocks) });
  const lookAtCrossing = ({ direction, sun }: WhaleCrossing): Look => ({ aside: CROSSING.lookAside, up: Math.asin(dot(direction, sun)) + CROSSING.lookAbove });
  const goToCrossing = (crossing: WhaleCrossing, arrive: typeof arriveAt): void => {
    simulation.skip(crossing.seconds - CROSSING.leadSeconds - simulation.seconds());
    arrive(crossing.direction, crossing.sun);
    herd.lay(simulation.walker().position, simulation.seconds());
  };
  const watchCrossing = (): boolean => {
    const crossing = crossingAhead();
    if (!crossing) return false;
    goToCrossing(crossing, arriveAt);
    const { aside, up } = lookAtCrossing(crossing);
    input.lookTo(aside, up);
    return true;
  };
  const speedElement = document.getElementById('stats');
  const menu = bindMenu(
    document.body,
    {
      goTo: (place) => {
        if (ending.phase() !== 'free') return false;
        if (place === 'whale-rays') return watchCrossing();
        if (place === 'ships') return greetShips();
        if (place === 'medusas') {
          const under = normalize(shoal.middleOf(0));
          const toward = anyPerpendicular(under);
          arriveAt(normalize(add(under, scaled(toward, MEDUSA_VIEW.besideMetres / PLANET.radius))), scaled(toward, -1));
          input.lookTo(MEDUSA_VIEW.lookAside, MEDUSA_VIEW.lookUp);
          return true;
        }
        if (place === 'ship-formation') {
          skyFlock.shiftFormation();
          return true;
        }
        if (place === 'ship-stunt') {
          greetShips();
          skyFlock.flyStunt();
          return true;
        }
        const here = normalize(simulation.walker().position);
        const gate = place === 'portal' ? pair?.near : place === 'far-portal' ? pair?.far : undefined;
        const there = gate ? normalize(add(gate.origin, scaled(gate.normal, PORTAL_VIEW_METRES))) : place === 'tree' ? ringAround(treeSite.up, TREE_VIEW_METRES)[0] : isGround(place) ? nearestPlace(planet, place, here, SWIM.depth) : undefined;
        const wood = place === 'wood' ? nearestMossyWood(forest, here) ?? nearestMossyWood(forest, home) : undefined;
        if (wood) {
          arriveAt(wood);
          return true;
        }
        const formation = place === 'canyon' || place === 'mountain' ? rocks.viewOf(place, here) : place === 'path' || place === 'sand-grass' ? pathViewNear(paths, planet, here, place === 'path' ? 'meadow' : 'sand') : undefined;
        if (formation) {
          arriveAt(formation.at, sub(formation.toward, formation.at));
          input.lookTo(0, FORMATION_LOOK_UP);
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
        if (place === 'giant') {
          const [giant] = giants.each;
          const { up, right } = giant!.route.at(giant!.travelled());
          arriveAt(normalize(add(up, scaled(right, GIANT_VIEW_METRES / PLANET.radius))), scaled(right, -1));
          input.lookTo(0, GIANT_LOOK_UP);
          return true;
        }
        const colonnade = place === 'pillars' ? nearestPillarField(here, planet.seed) : undefined;
        if (colonnade) {
          arriveAt(colonnade);
          return true;
        }
        if (!there) return false;
        arriveAt(there, place === 'tree' ? sub(treeSite.up, there) : gate && scaled(gate.normal, -1));
        if (place === 'tree') input.lookTo(0, 0);
        return true;
      },
      setHour: (hour) => simulation.skip(secondsUntil(hourOf(hour, simulation.walker().position), localClock(simulation.walker().position, simulation.seconds()))),
      restart,
      turn: {
        sprint: input.lockSprint,
        wind: simulation.wind.blowHard,
        rays: renderer.showRays,
        eyes: (isOn) => {
          if (pointOfView.isFirstPerson() !== isOn) pointOfView.toggle();
        },
        sound: (isOn) => sound.setMuted(!isOn),
        speed: (isOn) => speedElement?.toggleAttribute('data-pinned', isOn),
      },
    },
    signal,
  );
  const atFirst: Readonly<Record<Switch, boolean>> = { sprint: false, wind: params.has('gale'), rays: true, eyes: false, sound: true, speed: params.has('stats') };
  SWITCHES.forEach((name) => menu.press(name, atFirst[name]));
  isMenuOpen = menu.isOpen;
  paceOfTime = motion.pace;

  let opening: { readonly plants: Opening; readonly leansUp: number } | undefined;
  const stepOpening = (seconds: number): void => {
    if (!opening) return;
    const secondsBefore = room.secondsOpen();
    room.step(seconds);
    room.follow(simulation.walker().position);
    input.nudge(opening.leansUp * (leanLeft(secondsBefore) - leanLeft(room.secondsOpen())));
    opening.plants.step(room.secondsOpen(), seconds);
    if (!room.isGone()) return;
    document.body.dataset.state = 'running';
    if (!opening.plants.isComplete()) return;
    opening = undefined;
    roomPass.close();
  };
  const enterFromRoom = (crossing: WhaleCrossing | null): void => {
    const roomHeading = roomScene.heading();
    if (crossing) goToCrossing(crossing, standAt);
    const look = crossing ? lookAtCrossing(crossing) : { aside: CAMERA_SIDE_ANGLE, up: 0 };
    const { orbit, pitch } = input.looks();
    const walker = simulation.walker();
    const passage = passageBetween({ at: room.simulation.walker().position, facing: roomHeading }, { at: walker.position, facing: rotateAround(walker.forward, upOf(walker), look.aside - orbit) });
    simulation.embody(carriedSelf(room.simulation.self(), passage));
    heading = passage.direction(roomHeading);
    view.carry(() => heading);
    latch.carry(passage.direction);
    camera.carry(passage);
    seeing = sightThrough(sight, travel.lag);
    room.open(passage);
    previous = snapshot();
    opening = { plants: createOpening(renderer.hasArrived), leansUp: look.up + pitch };
    scene = worldScene;
    if (!isFrozen) drawWorld = draw;
  };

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
    ending.step(seconds);
    simulation.step(ending.intent(steerIntent(controls.move, steerBy, simulation.walker()), seconds), seconds);
    document.body.dataset.ending = ending.phase();
    document.body.toggleAttribute('data-asks', ending.phase() === 'led' && (controls.move.ahead !== 0 || controls.move.aside !== 0));
    wendigo.step(simulation.monster(), seconds);
    herd.step(simulation.walker().position, simulation.seconds());
    shoal.step(simulation.walker().position, simulation.seconds());
    skyFlock.step(simulation.walker().position, simulation.seconds(), seconds);
    giants.step(seconds, simulation.seconds(), simulation.wind.at, [cameraPose().eye, ...(pair ? [pair.near.origin, pair.far.origin] : [])]);
    trodden.step(giants.each, simulation.walker().position);
    shownGiants.look(cameraPose().eye, cameraPose().fieldOfView, seconds);
    heading = view.step(simulation.walker(), cameraForward, controls.looking, seconds);
    travel.beingMoved(before, simulation.walker().position);
    stepOpening(seconds);
    if (!travel.lag()) {
      pair = pairInPlay();
      arches = archesInPlay();
    }
    digging.step(simulation.walker(), controls.move.digging && ending.phase() === 'free', seconds);
    const walker = simulation.walker();
    const ears = travel.inBeingSpace(camera.pose());
    const whales = whalesHeard(herd.whales, ears.eye, simulation.seconds());
    const treading = giants.heard();
    const { head } = simulation.body();
    sound.update({ ears: { position: ears.eye, forward: normalize(sub(ears.target, ears.eye)), up: ears.up }, breath: simulation.breath(), mouth: head, noises: [...simulation.noises(), ...wendigo.noises()], limbsInWater: simulation.limbsInWater(), giants: treading, water: simulation.nearestWater(), pouring: sanctuaries.pouringAt(ears.eye), whales, walls: walls.step(head, [...whales.map(({ at }) => at), ...treading.map(({ position }) => position)], seconds), ground: kindUnder(walker.position), windAt: simulation.wind.at }, seconds);
    const quake = sanctuaries.quakeAt(walker.position) + stormQuake(stormHere().share);
    if (quake > 0) camera.quake(quake);
    const followed = travel.followed(walker, heading);
    camera.update(followed.walker, { heading: followed.heading, yaw: controls.orbit, pitch: controls.pitch, zoom: opening ? Math.min(controls.zoom, ROOM_ZOOM) : controls.zoom, resting: Math.abs(walker.speed) < RESTING_SPEED }, seconds);
    camera.look(pointOfView.view(camera.pose(), followed.walker.position, followed.walker.forward, seconds));
    camera.aim(travel.squeezedEye(camera.pose(), seconds));
    travel.cameraMoved(camera.pose().eye, followed.walker.position);
    if (hasArrived) previous = snapshot();
    hasArrived = false;
  };

  const viewFor = (output: GPUTexture, detail: number): FrameView => {
    const shown = between(previous, snapshot(), blend);
    const seconds = simulation.seconds();
    packSand(sandPlaces.next({ ...simulation.walker(), feet: simulation.footDrags() }, simulation.footprints.at(seconds), simulation.footprints.count(), seconds, kindUnder), sand);
    return buildFrameView(simulation, wendigo, shownGiants, { camera: shown.camera, body: shown.body, aspect: output.width / output.height, blend, detail, lag: travel.lag(), emergingFrom: travel.emergingFrom() }, { pressing: sand, beds: sandPlaces.beds(), pressed: sandPlaces.active(), giantPrints: trodden.shown(shown.camera.eye) }, ripples, gateways(), digging.view(), sanctuaries.shown(), { prism: motion.prism(), treeRage: stormLight(stormHere().share), whiteness: ending.light(), opening: opening?.plants.shown(room.secondsOpen()) ?? WHOLLY_OPEN }, { ...skyFlock.shown(blend), medusas: shoal.poses(blend) }, forest.plots());
  };
  const drawInto = (output: GPUTexture, skipped: ReadonlySet<PassName> = new Set(), detail = 1): void => {
    if (!opening || room.isGone()) {
      stats = renderer.render(viewFor(output, detail), output, skipped);
      return;
    }
    const shown = between(previous, snapshot(), blend);
    const shot = room.shot(shown.camera, shown.body, output.width / output.height, blend);
    stats = renderer.render(viewFor(output, detail), output, skipped, (encoder, being) => roomPass.draw(encoder, output, shot, being));
    room.pictureShown();
  };
  const worldScene: Scene = {
    step,
    draw: (output, stepBlend) => {
      blend = stepBlend;
      drawInto(output);
    },
  };

  const readout = createReadout(document.getElementById('clock'), speedElement);
  const draw = (stepBlend: number, frameSeconds: number): void => {
    blend = stepBlend;
    motion.step(frameSeconds, menu.isOpen());
    sound.slow(motion.openness());
    if (!opening) scale = nextScale(scale, frameSeconds, highestLevel(devicePixelRatio));
    const output = present();
    const isSpeedShown = menu.isOpen() || speedElement?.hasAttribute('data-pinned') === true;
    renderer.timeParts(isSpeedShown);
    drawInto(output, new Set(), detailOf(scale));
    readout.record({ frameSeconds, width: output.width, height: output.height, triangles: stats.triangles, stepMilliseconds, partCosts: renderer.partCosts() }, localClock(simulation.walker().position, simulation.seconds()), isSpeedShown);
  };

  exposeDebugHandle({
    device: gpu.device,
    format: gpu.format,
    step: (seconds) => scene.step(seconds),
    enterWorld: () => enterFromRoom(crossing),
    stepSeconds: STEP_SECONDS,
    skip: simulation.skip,
    setView: (zoom, orbit, pitch = 0) => {
      input.setZoom(zoom);
      camera.snap();
      camera.update(simulation.walker(), { heading, yaw: CAMERA_SIDE_ANGLE + orbit, pitch, zoom, resting: false }, 0);
    },
    watchCreature: (index) => watch(index === null ? null : () => creatureView(simulation.creatures()[index]!, camera.pose().fieldOfView)),
    watchWhale: (index, standpoint = BESIDE_WHALE) => watch(index === null ? null : () => whaleView(herd.whales[index]!, simulation.seconds(), standpoint, camera.pose().fieldOfView)),
    watchShip: (index, standpoint) => watch(index === null ? null : () => shipView(skyFlock.flock().ships[index]!, standpoint, camera.pose().fieldOfView)),
    watchMonster: (standpoint) => watch(standpoint === null ? null : () => monsterView(simulation.monster(), standpoint, camera.pose().fieldOfView)),
    watchGiant: (index, sight = BESIDE_GIANT) => watch(index === null ? null : () => giantView(giants.each[index]!, sight, camera.pose().fieldOfView)),
    drawInto: (output) => scene.draw(output, 1),
    timeParts: renderer.timeParts,
    partCosts: renderer.partCosts,
    openMenu: (seconds) => motion.step(seconds, true),
    growTree: renderer.growTree,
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
        isCameraFollowingThrough: travel.lag() !== null,
        blocked: walker.blocked,
        chunksDrawn: stats.chunksDrawn,
        triangles: stats.triangles,
        buildMilliseconds: timings,
        ruins: sanctuaries.growths(),
        ships: { formation: skyFlock.flock().formation.shape, stunt: skyFlock.flock().stunt?.name, pace: skyFlock.flock().throttle.speed.value },
        monster: { errand: simulation.monster().errand, metres: Number(distanceBetween(simulation.monster().at, walker.position).toFixed(1)), openness: simulation.monster().door?.openness ?? 0 },
        giants: giants.each.map((giant, index) => ({ metres: Number(distanceBetween(giant.middle(), walker.position).toFixed(1)), awake: giant.isAwake(), travelled: Number(giant.travelled().toFixed(1)), levels: shownGiants.shown(0, 1)[index]!.levels.map(({ level }) => level) })),
        creatures: simulation.creatures().map((creature) => ({ mood: creature.mind.chore ?? creature.mind.mood, metres: Number(distanceBetween(headOf(creature), walker.position).toFixed(1)) })),
      };
    },
  });
  const crossing = opensBySun ? crossingAhead() : null;
  if (crossing) await built('trees at the crossing', forest.plantAround(crossing.direction, FOREST.onArrivalMetres));
  if (isFrozen) {
    await meshing;
    await compiled(gpu.device);
    if (!isFilmed) {
      seeing = sightThrough(sight, travel.lag);
      camera.snap();
      scene = worldScene;
    }
    document.body.dataset.state = 'running';
    return;
  }
  const failed = (error: unknown): void => {
    if (!signal.aborted) showFailure(messageOf(error));
  };
  Promise.all([meshing, compiled(gpu.device)]).catch(failed);
  while (!signal.aborted && !(room.isGathered() && FOUNDATION.every(renderer.hasArrived))) await nextFrame();
  if (!signal.aborted) enterFromRoom(crossing);
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function play(): void {
  const playing = new AbortController();
  const restart = (): void => {
    playing.abort();
    play();
  };
  document.body.dataset.state = 'loading';
  begin(playing.signal, restart).catch((error: unknown) => {
    if (!playing.signal.aborted) showFailure(messageOf(error));
  });
}

play();
