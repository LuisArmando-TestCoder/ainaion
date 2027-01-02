/** @central The composition root. Every system is created and wired here once: planet, simulation, renderer, camera, input, sound, portal travel and the menu. The fixed step runs in `advance`, the picture is built in `viewFor`. Restarting ends one playthrough through its signal, which lets go of everything it held, and begins another. */
import femaleBytes from '../../assets/figure-female.bin';
import maleBytes from '../../assets/figure.bin';
import wendigoBytes from '../../assets/wendigo.bin';
import giantBytes from '../../assets/giant.bin';
import whaleBytes from '../../assets/whale.bin';
import lineModelBytes from '../../assets/line-models.bin';
import surveyBytes from '../../assets/survey.bin';
import clothBytes from '../../assets/cloths.bin';
import { SWIM } from '../engine/anim/index.ts';
import { type BodyPose, DRAWN_BONES, lungFill, massCentre, otherBody, parseFigureMesh } from '../engine/body/index.ts';
import { stepDiary } from '../engine/math/index.ts';
import { createOncePicture, millisecondsNow, startFixedStepLoop, STEP_SECONDS, createWorkbench, type Row, timed } from '../engine/clock/index.ts';
import { cardAnswers, createGpuContext, type FrameView, type PassName, type RenderStats, compiled, createFigureShape, createRendererPatiently, createWhiteRoomPass, FOUNDATION } from '../engine/gpu/index.ts';
import { airPast, type Puff, BAT, BAT_ROW_FLOATS, placeOf, LITTLE_GIANT, createNewts, createFloatingBook, BOOK_ROW, FLOCK, giantSpeed, headOf, NEWT_ROW_FLOATS, type Newts, parseGiant, routeThrough, parseWendigo, createMeetings, type GiantMeeting, singingShare, HOMECOMING, STILLNESS } from '../engine/life/index.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, length, normalize, scale as scaled, sub, tangentPart, type Capsule, type Restore, type Vec3, atOnce, hurried, type Patient } from '../engine/math/index.ts';
import { carriedPose, createFallenOaks, createHighland, withFeltBuildings, withHighland, createCaverns, doorPair, createSandPlaces, createSimulation, createHandling, createThrown, createThrust, jetsOnWater, createGiants, giantsAsBodies, giantsToClimb, whalesToClimb, createTrodden, createWendigo, packSand, planetGround, withMeadowFloors, withPlantedTrees, RIPPLE_FLOATS, createBoating, createGliding, createTimbers, ROWS_PER_BOAT, carriedSelf, createSeating, createLittleGiant, createDodging, createPageGathering, limbsOf, flowingWorld, createLandingDents, wavesOfFalls, wingsAtLens, FLYING_LENS, HEAVY_THINGS } from '../engine/physics/index.ts';
import { allFires, builtFires, laidFires, passingFires, snowFires, createSnowStands, SNOW_WILD_SOLIDS, templeFires, hotelFires, isInHotel, STANDING_FIRES, CALM_AIR, diceOf, type FeltAir, type PageView, CHAPTER_SIGNS, daysUntilMist, DAY_SECONDS, spacePlace, type Landmark, LANDMARK_VIEW, VOLUNA_LANDMARKS, volunaAt, besideOther, NO_BRIDGES, withStones, listenToRivers, bookHome, hotelGround, hotelRests, hotelsLaid, createHotelGuests, createRootsView, layRootGround, layTrunks, rootsShelter, greatCaveShelter, RIFT, ROOT_SPACE, rootSpace, planRoots, type SiteLand, CAVE_SPACE, caveSiteNearPatiently, caveSpace, CAVE_MEDUSA_ROW, type CaveMedusas, createCaveMedusas, climateAt, createCaveView, eyesThrough, metresFromNearest, widened, planCave, planGallery, shapeCave, caveShelter, createShelter, sanctuaryPlace, shrinePlace, shrineUnder, sightInShrines, createFences, gardenBenchesOn, hangingWoods, walkwaysOf, sierraTrails, sierraViewNear, buildPlanet, FIRST_HOME, nextEveningView, createDugVolume, createSight, createVolume, dustOf, groundMixAt, groundsAt, asMatter, type MatterHere, type GroundMix, mostIn, PURE, mesasPatiently, type GardenGate, looksAcrossAt, nearestGardenGate, nearestPillarField, nearestPlace, PLANET, archesNear, gardenDoors, gardenPairNear, type OpenWay, wayInPlay, seenBy, seenByAny, beforeSun, nextCrossing, CROSSING, parseWhale, type Portal, type PortalPair, ringAround, SAND_FLOATS, sightAmong, solidGround, solidWorld, sunDirection, surfaceRadius, type Whale, whaleAt, createPlanetTurn, createWhaleHerd, WORLD_SEED, treeRooms, clearOfTrunk, createForest, createWoods, WOODS, butterfliesOver, pathViewNear, clearingsOf, PATHS, GROUND_MAP, MEDUSA_FLOCKS, createMedusaShoal, createMedusaVisit, type GroundKind, type Place, PLACES, FOREST, nearestMossyWood, PORTAL, passageThrough, SEA_RADIUS, clearOfTrees, clearOfSnowWild, KINDS, type Storm, stormAt, stormLight, stormQuake, treetopOf, trunkRoom, lidOver, sanctuaryWaters, shoreSideOf, type WhaleCrossing, type Sight, rockModelsPatiently, rocksFrom, createGroundMapPatiently, buildTimber, landPlaceAt, sightInTemple, FAR_HALL, snowfallOver, templeGrounds, templeOn, isOnMeadow, templeFloorAt, templeTopAt, templeLidAt, templeView, treeGateOf, TREE_VIEW, treeViewOn, unpackDrapes, withGalleries, REVEALING_TREE, mossyWoodPatiently, restingPlacesOf, restsIn, THING_ROW_FLOATS, type Crossing, crossingOf, comingOut, inPortal, timeZoneAt, streetKeptClear, lampPostsOn, laySandPillars, gardenFurnitureOn, SAND_SOLIDS, GARDEN_FURNITURE, allStanding, BOOK, openWaterOf, fallsAmong, runningIn, CAVE_RIVER, RIFT_RIVER, strandedOn, riverBoats, clearOfBerths, lakeBoat, boatsByPlaces, heldBook, CHALET_GROUNDS, telescopeOfHotel, FLYING_LENS_ROW_FLOATS, type Passage, deepRoom, deepWishes, type DeepPlace, isDeepPlace, standingView, streetView, templeHallView } from '../engine/world/index.ts';
import { frameNumber, type PlanetName, starMapOf } from '../game/space.ts';
import { bodiesBetween, headingOf, keepingOff } from '../engine/camera/index.ts';
import { createRng } from '../engine/rng/index.ts';
import { boatsBetween, type BoatsNoted, notedBoats } from './boats-shown.ts';
import { carriedThings, notedThings, thingsBetween, thingsNow, type ThingsNoted } from './worn-things.ts';
import { between, type Snapshot } from './interpolation.ts';
import { profileFrames } from './profiler.ts';
import { type CheatHour, type CheatPlace, hourOf, secondsUntil } from './cheats.ts';
import { secondsToLight, STAIRS_VIEW, stairsViews } from './stairs-view.ts';
import { freeGroundOn, landRadius, sitesOn, surveyPatiently, unpackSurvey } from './survey.ts';
import { createFirstHints, type FirstHints, type Hint } from './first-hints.ts';
import { type Arrival, createArrival, type Destination, gateBefore, MEETING, meetingSong, paceBefore, risesBefore, walksToHost } from './first-meeting.ts';
import { createWallLayer } from './laid-walls/wall-layer.ts';
import { createRaising } from './raising/raising.ts';
import { layStonesBeside } from './stones/stones.ts';
import { createMaskCarver } from './skull-mask/mask-carver.ts';
import { createCloseTrees } from './close-trees/close-trees.ts';
import { createEntrance } from './entrance.ts';
import { createRoomScene, type Scene } from './room-scene.ts';
import { createWornBody } from './worn-body.ts';
import { createHungGarments } from './garments/hung-garments.ts';
import { createWhiteRoom, OPEN_SIGHT, ROOM_ZOOM } from './white-room.ts';
import { bindMenu, type Switch, SWITCHES } from './menu-panel.ts';
import { menuPictures } from './pictures/catalogue.ts';
import { unpackLineModels } from './pictures/line-models.ts';
import { createMenuMotion } from './menu-motion.ts';
import { bindHourSlider, type HeldHour } from './hour-slider.ts';
import { createLifeTape, LIFE_TAPE, type Moment } from './life-tape.ts';
import { createTimeHand } from './time-hand.ts';
import { createFrameLedger, isHeldByProcessor, paceAfter, startingPace } from './frame-ledger.ts';
import { createReadout } from './readout.ts';
import { detailOf, highestLevel, nextScale, pixelRatioOf, RENDER_SCALE, startingScale, strugglingScale } from './render-scale.ts';
import { createInBetween, type InBetween } from './in-between.ts';
import { type AtDoor, exposeDebugHandle } from './debug-handle.ts';
import { BESIDE_GIANT, BESIDE_WHALE, besideGreatShip, creatureView, giantView, monsterView, whaleView, shipView } from './creature-camera.ts';
import { type CameraPose, carriedCamera, createFollowCamera, zoomOverVoluna } from './follow-camera.ts';
import { createDigging } from './digging.ts';
import { createSanctuaries, SANCTUARY_PLAY } from './sanctuaries.ts';
import { createSkyFlock } from './sky-flock.ts';
import { createPortalMaking, type PortalHelp } from './portal-making.ts';
import { openPortalKeep } from './portal-keep.ts';
import { createHallMeeting } from './hall-meeting.ts';
import { createRevealing } from './revealing.ts';
import { bindWayChooser } from './way-chooser.ts';
import { FREE_SPOT, freeSpotNear, isFreeSpot, isLandmark, landmarksPatiently, placeOnVoluna, volunaOutlooks } from './voluna-outlooks.ts';
import { createPageLaying } from './page-places.ts';
import { passesByPlace } from './pass-places.ts';
import { createWays, FOUND_LANDS, FOUND_WAYS, outlookFrom, type Outlooks, type Standing, type Viewpoint, type Way } from './ways.ts';
import type { Footing } from '../engine/world/index.ts';
import { createShipAdventure } from './ship-adventure.ts';
import { createCabinet } from './laboratory/cabinet.ts';
import { lens as lensGlass } from '../engine/mappings/index.ts';
import { atomsIn } from '../engine/matter/index.ts';
import { createShipLaboratory } from './ship-laboratory.ts';
import { createClassroom } from './classroom/classroom.ts';
import { openLessonKeep } from './classroom/lesson-keep.ts';
import { landOver, lessonPlaceOn } from './classroom/lesson-place.ts';
import { createRadar } from './radar.ts';
import { createFlightMarks } from './flight-marks.ts';
import { createShipWords } from './ship-words.ts';
import { createNightwingObstacles } from './nightwing-obstacles.ts';
import { NIGHTWING_CROSSING } from './nightwing-crossing.ts';
import { NIGHTWING_VIEW, type NightwingView, nightwingView } from './nightwing-view.ts';
import { createNightwings } from './nightwings.ts';
import { createFirePlay, FIRE_PLAY } from './fires.ts';
import { buildFrameView } from './frame-view.ts';
import { createShownGiants } from './giants-shown.ts';
import { createShownLittleGiant } from './little-giant-shown.ts';
import { type Gateways, lensesOf, lensOf, type RoomSeen } from './portal-views.ts';
import { createOwnEyes } from './own-eyes.ts';
import { createPointOfView } from './point-of-view.ts';
import { createPortalTravel, sightThrough } from './portal-travel.ts';
import { type Controls, createInput } from './input.ts';
import { type BoatHelp, createBoatHint, createRowersEyes, createRowingHands } from './rowing.ts';
import { createFallHint, FALL_PLAY, fallAskOf, type FallHelp, metresLeft } from './fall-play.ts';
import { createFallReplay } from './fall-replay.ts';
import { createFallTape } from './fall-tape.ts';
import { CLIMB_PLAY, climbAskOf, isOnColossus, tremblingOf, type ClimbHelp, createClimbHint, createHeeding, isMount, type MountPlace } from './climb-play.ts';
import { createSeatHint, LAID_GLIDE, type SeatHelp } from './resting.ts';
import { createTelescopePlay, type TelescopeHelp, type TelescopePlay } from './telescope-play.ts';
import { BOOK_GLIDES, bookFound, type BookHelp, createBookHint, createReadingEye, isBookNear } from './book-play.ts';
import { besideTheGlider, createGliderHint, GLIDER_PLAY, type GliderHelp, staffInOwnSight } from './glider-play.ts';
import { type BoardHelp, createBoardHint, streaksAt } from './board-play.ts';
import { createHeadingLatch, type Look, riderAskOf, steerIntent } from './steering.ts';
import { landingDust } from './landing-dust.ts';
import { createLiftRide } from './lift-ride.ts';
import { createLookingRound } from './looking-round.ts';
import { createWayKeeper, turnedFrom } from './way-keeping.ts';
import { createEnding } from './ending.ts';
import { createRemembering } from './remembering.ts';
import { createViewHeading, isMoving, VIEW_FOLLOW } from './view-heading.ts';
import { RECORDINGS } from './audio/music/recordings.ts';
import { createSound } from './audio/sound.ts';
import { DUET } from '../game/duet.ts';
import { QUIET, type Told } from '../game/told.ts';
import { createListener, hasMusic } from './listening.ts';
import { volunaSongAt } from './own-songs.ts';
import { createStoryteller, showingOf, tellStoryAgain } from './loading-story.ts';
import { type CardLosses, cardIsBack, createCardLosses } from './card-losses.ts';
import { hearWhales } from './audio/whale-loudness.ts';
import caveThread from './caves/cave-thread.ts?thread';
import { createRootGrowth } from './roots/root-growth.ts';
import { workedOutBeside } from './beside.ts';
import { ALONE, companyOf } from './company.ts';
import { createSharedWays, SHARED_WAYS, sharedBy } from './shared-ways.ts';
import { stepsBeside } from './people-steps.ts';
import { boardToShare } from './shared-boards.ts';
import type { Own, Person, SharedBoard } from '../engine/net/index.ts';
import { createFarLands, FAR_LANDS, type FarLand, landsBefore, type PlaceGround, type Reached } from './far-lands.ts';
import { airshipPiecesFlesh, besideStone, besideThings, builtFlesh, createRoomFlesh, createSolidFlesh, caveFlesh, createTrailFlesh, type Flesh, createBridgeFlesh, createFeltWalls, createForestFlesh, createGiantFlesh, createPaintedFlesh, createRoadFlesh, createSanctuaryFlesh, createTempleFlesh, createWoodFlesh, hotelFlesh, loadCavePatiently, type LoneTree, type RootLand } from '../engine/mesh/index.ts';
import { caveAirOf, caveEchoOf } from './audio/cave-voice.ts';
import { batsLiveAt, createBatPlay } from './caves/bat-play.ts';
import { CAVE_PLAY, createCavePlay, type Standpoint } from './caves/cave-play.ts';
import { worksToHang } from './gallery/pieces.ts';
import { VIEW_PICTURES } from './gallery/view-pictures.ts';
import { type Life, lifeFrom } from './life-keep/life.ts';
import { createLifeWriter, type LifeKeep, NO_LIFE_KEEP, openLifeKeep } from './life-keep/life-keep.ts';
import { createLifeRecorder } from './life-keep/life-parts.ts';
import { createWalls } from './audio/walls.ts';
import { type HeardWhale } from './audio/whale-loudness.ts';

const keepsOff = (direction: Vec3, metres: number, spots: readonly Vec3[]): boolean => spots.every((spot) => distanceBetween(direction, normalize(spot)) * PLANET.radius > metres);
const CAMERA_SIDE_ANGLE = -0.75;
const START_ZOOM = 1;
const RESTING_SPEED = 0.05;
const PORTAL_VIEW_METRES = 7;
const VIEW_ROOM = { grounds: 8, rocks: 24, portals: 3 } as const;
const FORMATION_LOOKS_UP: Partial<Readonly<Record<CheatPlace, number>>> = { mountain: 0.16, temple: 0.08, sierra: 0.06 };
const FORMATION_LOOK_UP = -0.12;
const isGround = (place: CheatPlace): place is Place => (PLACES as readonly string[]).includes(place);
const MONSTER_VIEW_METRES = 10;
const MONSTER_EYES = 1.6;
const GIANT_VIEW_METRES = 95;
const GIANT_LOOK_UP = 0.3;
const CROWN_CLEARED = 0.7;
const WRECK_SEED = 17;
const EVENING_LOOK_UP = 0;
const SHIP_OVER_VOLUNA = { crownMetres: 6, overCrowns: 34, standsInFilm: 0.2 } as const;
const MEETING_LOOK = { aside: 0.3, up: 0.9 } as const;
const WRECK_VIEW_METRES = 24;
const WADING_METRES = 0.25;
const STILL_AIR: Vec3 = [0, 0, 0];
const HOST_SHADOW_RADIUS = 0.16;
const COMES_FIRST: readonly PassName[] = ['wendigo', 'brea', 'portal'];
const FIRST_ROCK_RADIUS = 5;
const HOMECOMING_VIEW = { behindMetres: 9, besideMetres: 2.5 } as const;
const MEDUSA_VIEW = { besideMetres: 12, lookUp: 0.5, lookAside: 0.35 } as const;
const SANCTUARY_WATER_METRES = 3;
const WORK_MILLISECONDS = { underTheStory: 8, inTheRoom: 14, inTheWorld: 4, whereTreesAreMissing: 10 } as const;
const FROZEN_TURNS = 16;
const LESSON_VIEW = { lookUp: -0.12, zoom: 1.3 } as const;
const STRUGGLING_DETAIL = detailOf(strugglingScale());
const isLittleGiantAbout = ({ giants }: Life): boolean => giants !== undefined && giants.little !== 'elsewhere';
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function showFailure(message: string): void {
  if (document.body.dataset.state === 'failed') return;
  const notice = document.getElementById('notice');
  if (notice) notice.textContent = message;
  document.body.dataset.state = 'failed';
}

const LOADING_MARK = 'ainaion';
const reached = (milestone: string): void => void performance.mark(`${LOADING_MARK} ${milestone}`);
const marking = <Result>(milestone: string, work: Promise<Result>): Promise<Result> => work.then((result) => {
  reached(milestone);
  return result;
});

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

const OPENING_LEAP_SECONDS = 13;
function startFrom(params: URLSearchParams, home: Vec3): Vec3 {
  const at = params.get('at')?.split(',').map(Number);
  return at?.length === 3 && at.every(Number.isFinite) ? normalize(at as unknown as Vec3) : home;
}

function whalesHeard(whales: readonly Whale[], ears: Vec3, seconds: number, sun: Vec3): readonly HeardWhale[] {
  return whales.map((whale) => {
    const pose = whaleAt(whale, seconds);
    return { at: pose.at, lengthMetres: whale.lengthMetres, beforeSun: beforeSun(pose, whale.lengthMetres, sun, ears) };
  });
}

const seedOf = (params: URLSearchParams): number => Number(params.get('seed') ?? WORLD_SEED);

function lifeKeepOf(params: URLSearchParams): LifeKeep {
  const isStaged = (params.has('frozen') && params.get('frozen') !== 'life') || params.has('at') || document.body.dataset.opens !== undefined;
  return isStaged ? NO_LIFE_KEEP : openLifeKeep(seedOf(params));
}

interface Playthrough {
  readonly signal: AbortSignal;
  readonly keep: LifeKeep;
  readonly comeBack: () => Life | undefined;
  readonly restart: () => void;
  readonly losses: CardLosses;
  readonly loseCard: (life: Life | undefined, reason: string) => void;
}

async function begin({ signal, keep, comeBack, restart, losses, loseCard }: Playthrough): Promise<void> {
  const canvas = document.getElementById('world');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing #world canvas.');
  const params = new URLSearchParams(location.search);
  const seed = seedOf(params);
  const isFrozen = params.has('frozen');
  const isFilmed = params.get('frozen') === 'opening';
  const opensBySun = (!isFrozen || isFilmed) && !params.has('at');
  const gpu = await createGpuContext(canvas);
  if (signal.aborted) return;
  reached('card');
  signal.addEventListener('abort', () => gpu.device.destroy(), { once: true });
  const life = comeBack();
  const meetsTheWendigo = opensBySun && !life && document.body.dataset.opens === undefined;
  let lifeNow = (): Life | undefined => undefined;
  gpu.device.lost.then((info) => {
    if (!signal.aborted) loseCard(lifeNow(), info.message);
  });
  const unlessCardIsLost = (report: () => void): void => {
    void nextFrame().then(() => {
      if (!signal.aborted) report();
    });
  };
  const failed = (error: unknown): void => unlessCardIsLost(() => showFailure(reasonOf(error)));
  gpu.device.addEventListener('uncapturederror', (event) => showFailure(`Error del carta graphic: ${(event as GPUUncapturedErrorEvent).error.message}`), { signal });

  const roomPass = createWhiteRoomPass(gpu.device, gpu.format);
  const firstLook: Look = opensBySun ? { aside: CROSSING.lookAside, up: CROSSING.lookAbove + (CROSSING.horizon[0] + CROSSING.horizon[1]) / 2 } : { aside: CAMERA_SIDE_ANGLE, up: 0 };
  const entrance = createEntrance(scaled(FIRST_HOME, -PLANET.radius), sunDirection(0), firstLook);
  const wornBody = createWornBody();
  const clothed = { ...wornBody, ...createHungGarments(signal) };
  const room = createWhiteRoom(roomPass, entrance, wornBody);
  const isWorldShown = (): boolean => document.body.dataset.state === 'running';
  let isPageOpen = (): boolean => false;
  const input = createInput(canvas, START_ZOOM, firstLook.aside, () => !isPageOpen(), signal);
  let seeing = OPEN_SIGHT;
  let limbsAround: readonly Capsule[] = [];
  const clearShare: Sight['clearShare'] = (from, to) => Math.min(seeing.clearShare(from, to), bodiesBetween(limbsAround, from, to));
  const camera = createFollowCamera({ clearShare, clear: (from, to) => clearShare(from, to) === 1 }, START_ZOOM);
  const view = createViewHeading(entrance.facing);
  const latch = createHeadingLatch();
  const roomScene = createRoomScene(gpu.device, roomPass, room, entrance, { input, camera, view, latch, lead: meetsTheWendigo ? (walker) => walksToHost(walker, room.simulation.monster()) : undefined });
  const invitation = document.getElementById('invitation');
  let firstHints: FirstHints | undefined;
  const invite = (hints: readonly Hint[]): void => {
    const asked = hints.join(' ');
    if (invitation && invitation.dataset.asks !== asked) invitation.dataset.asks = asked;
  };
  const stepInRoom = (seconds: number): void => {
    roomScene.step(seconds);
    room.simulation.seenFrom(camera.pose().eye);
  };
  let scene: Scene = { step: stepInRoom, draw: roomScene.draw };
  let paceOfTime = (): number => 1;
  let scale = startingScale();
  let pace = startingPace;
  const present = (): GPUTexture => {
    const ratio = pixelRatioOf(scale);
    return gpu.present(Math.max(1, Math.floor(canvas.clientWidth * ratio)), Math.max(1, Math.floor(canvas.clientHeight * ratio)));
  };
  const storyteller = createStoryteller();
  let isEverythingReady = (): boolean => false;
  const bench = createWorkbench();
  const lay = async <Result>(work: Patient<Result>, row?: Row): Promise<Result> => (isFrozen ? hurried(work) : bench.lay(work, row));
  const cavesWorkedOut = workedOutBeside(caveThread, loadCavePatiently, lay, signal);
  let drawWorld: ((blend: number, frameSeconds: number) => void) | undefined;
  const ledger = createFrameLedger();
  const oncePicture = createOncePicture();
  const turnTheWorld = (seconds: number): void => {
    stepDiary.step(millisecondsNow, () => scene.step(seconds));
    if (isFrozen) bench.workTurns(FROZEN_TURNS);
  };
  if (!isFrozen) {
    startFixedStepLoop({
      step: (seconds, isLastBeforePicture) => {
        oncePicture.turn(isLastBeforePicture);
        if (storyteller.hasEnded()) ledger.spend('simulation', () => turnTheWorld(seconds));
      },
      draw: (blend, frameSeconds) => {
        const showing = showingOf({ isWorldOpen: drawWorld !== undefined, isRoomReady: roomPass.isReady(), isStoryOver: storyteller.hasEnded() });
        if (showing === 'world') ledger.spend('drawing', () => drawWorld?.(blend, frameSeconds));
        if (showing === 'room') roomScene.draw(present(), blend);
        if (showing === 'story') storyteller.giveWayToRoom({ isReady: isEverythingReady(), isComingBack: life !== undefined });
        const isBare = showing === 'world' && (volunaWoods.isBehind() || woods.isBehind() || farLands.isAwaiting());
        ledger.spend('building', () => bench.workFor(WORK_MILLISECONDS[isBare ? 'whereTreesAreMissing' : showing === 'world' ? 'inTheWorld' : showing === 'room' ? 'inTheRoom' : 'underTheStory']));
        ledger.close();
      },
      timeScale: () => paceOfTime(),
      stopped: (error) => unlessCardIsLost(() => {
        keep.forget();
        showFailure(`Le mundo se ha arrestate con un error. Recarga le pagina pro continuar. ${reasonOf(error)}`);
      }),
    }, signal);
  }

  const timings: Record<string, number> = {};
  const built = async <Result>(name: string, work: Patient<Result>): Promise<Result> => {
    const result = await lay(timed(timings, name, work));
    signal.throwIfAborted();
    reached(name);
    return result;
  };
  const figureMeshes = await lay(atOnce(() => ({ female: parseFigureMesh(femaleBytes), male: parseFigureMesh(maleBytes) })));
  const figure = await built('figure', atOnce(() => createFigureShape(gpu.device, figureMeshes, wornBody.name(), DRAWN_BONES.length)));
  wornBody.dress(figure);
  room.welcome(figure);
  const planet = await built('planet', atOnce(() => buildPlanet(seed)));
  await built('mesas', mesasPatiently(seed));
  const sites = await built('sites', atOnce(() => sitesOn(planet)));
  const { home, tree: treeSite } = sites;
  const models = await built('rock shapes', rockModelsPatiently(seed));
  const survey = await built('survey', seed === WORLD_SEED ? atOnce(() => unpackSurvey(surveyBytes)) : surveyPatiently(planet, sites, models));
  const radiusUnder = (direction: Vec3): number => surfaceRadius(planet, direction);
  const doors = gardenDoors(seed);
  const sanctuaries = await built('sanctuaries', atOnce(() => createSanctuaries(seed)));
  const feltWalls = createFeltWalls();
  const raise = createRaising(signal, lay);
  const sanctuaryFlesh = createSanctuaryFlesh(sanctuaries.standing, feltWalls);
  const { paths, moorings } = survey;
  const route = routeThrough(survey.route);
  const freeGround = freeGroundOn(planet, sites, route);
  const rocks = await built('rocks', atOnce(() => rocksFrom(planet, models, survey.rocks, freeGround)));
  const timberwork = await built('timber', atOnce(() => buildTimber(survey.timber, rocks.all, models, landRadius(planet, rocks), (up) => landPlaceAt(planet, up))));
  const trails = await built('sierra trails', atOnce(() => sierraTrails(planet)));
  const fences = createFences(planet, trails);
  const benches = await built('garden benches', atOnce(() => gardenBenchesOn(planet)));
  const temple = templeOn(planet);
  const caveLand: SiteLand = {
    radiusAt: radiusUnder,
    sea: SEA_RADIUS,
    mountains: rocks.all.filter(({ kind }, index) => (kind === 'mesa' || kind === 'butte') && !survey.timber.stairs.some(({ rock }) => rock === index)),
    rockAt: (direction) => rocks.topAt(direction),
    isFree: (direction, metres) => freeGround(direction, metres) && !rocks.near(direction, metres) && fences.topAt(direction) < radiusUnder(direction) && keepsOff(direction, metres + 2, [...paths.flatMap(({ points }) => points), ...moorings.map(({ up }) => up), ...timberwork.feet.map(({ at }) => at)]),
  };
  const caveSite = await built('cave site', caveSiteNearPatiently(home, caveLand));
  const riftSite = await built('rift site', caveSiteNearPatiently(home, { ...caveLand, mountains: caveLand.mountains.filter(({ up, reach }) => distanceBetween(up, normalize(caveSite.foot)) * PLANET.radius > reach + RIFT.keepsFromCaves) }));
  const rootsRoom = rootSpace(riftSite);
  const rootsView = createRootsView(rootsRoom);
  const voluna = buildPlanet(seed, volunaAt(rootsRoom));
  const starMap = starMapOf(planet.recipe, voluna.recipe);
  await built('chalet', voluna.recipe.chalet?.layPatiently(seed) ?? atOnce(() => undefined));
  await built('voluna ways', voluna.recipe.trails?.layPatiently(seed) ?? atOnce(() => undefined));
  const riverBerths = [...(voluna.recipe.rivers ? riverBoats(voluna.recipe.rivers, seed) : []), ...[voluna.recipe.chalet?.berthOf(seed)].filter((berth) => berth !== undefined)];
  const isOffBerths = clearOfBerths(riverBerths);
  const volunaWoods = createWoods(voluna, { isClear: (direction, metres) => isOffBerths(direction, metres) && (voluna.recipe.trails?.isClearOfBridges(direction, metres, seed) ?? true) && (voluna.recipe.chalet?.metresFrom(direction, seed) ?? Infinity) > CHALET_GROUNDS.keepsTreesOff + metres, pathMetres: () => GROUND_MAP.reach });
  const fallenOaks = createFallenOaks({ near: volunaWoods.fallenNear, lieOf: (oak) => volunaWoods.lyingOf(oak)!, lay: volunaWoods.lay }, { groundAt: (up) => surfaceRadius(voluna, up), trunksNear: volunaWoods.trunksNear });
  const ofBridges = withStones(voluna.recipe.trails?.groundOf(seed) ?? NO_BRIDGES, createBridgeFlesh(voluna.recipe.trails?.bridgesOf(seed) ?? [], feltWalls, seed));
  const roadFlesh = createRoadFlesh(seed);
  const bridgeGround = [roadFlesh.ground, voluna.recipe.chalet?.groundOf(seed) ?? NO_BRIDGES, voluna.recipe.airship?.groundOf(seed, airshipPiecesFlesh) ?? NO_BRIDGES, hotelGround(rootsRoom, hotelFlesh)].reduce(besideOther, ofBridges);
  let wrecks: Pick<ReturnType<typeof createShipAdventure>, 'topAt'> = { topAt: () => -Infinity };
  let airFelt = CALM_AIR;
  const airInTrees: FeltAir = { over: (position) => airFelt.over(position), seconds: () => airFelt.seconds() };
  const volunaFlesh = createWoodFlesh(volunaWoods, airInTrees);
  let loneTree: () => LoneTree | undefined = () => undefined;
  const paintedFlesh = createPaintedFlesh({ ruins: sanctuaries.standing, lone: () => loneTree() });
  const giantFlesh = createGiantFlesh(rootsRoom, airInTrees);
  const rootsThings = createRoomFlesh(rootsRoom);
  const highland = createHighland(rootsRoom, (up) => Math.max(surfaceRadius(voluna, up), volunaWoods.topAt(up), fallenOaks.topAt(up), wrecks.topAt(up, 'voluna')), bridgeGround, openWaterOf(voluna), undefined, volunaFlesh, besideThings(giantFlesh, rootsThings));
  const caveShape = await built('cave shape', atOnce(() => shapeCave(planCave())));
  const caveRoom = caveSpace(caveSite, caveShape.bounds);
  const caveView = createCaveView(caveRoom, caveShape);
  const gallery = planGallery();
  const caveThings = createRoomFlesh(caveRoom);
  const caverns = createCaverns(caveRoom, caveShape, gallery, () => !simulation.book.hasBook(), caveThings);
  const beneath = withHighland(caverns, highland, fallenOaks.kept);
  const riftMiddle = normalize(rootsRoom.riftWorldOf(RIFT.mound.centre));
  const openGround: typeof freeGround = (direction, metres) => freeGround(direction, metres) && distanceBetween(direction, riftMiddle) * PLANET.radius > metres + RIFT.clears;
  const walkways = walkwaysOf(timberwork, temple);
  const woods = createWoods(planet, { isClear: (direction, metres) => openGround(direction, metres) && !rocks.near(direction, metres), pathMetres: (direction) => groundMap.pathMetres(direction) });
  const groundMap = await built('ground map', createGroundMapPatiently([...paths, ...trails.map(({ path }) => path)], [...rocks.all.map(({ up, reach }) => ({ up, radius: reach })), { up: riftMiddle, radius: RIFT.bare }, ...clearingsOf(seed)], [...(temple ? templeGrounds(temple) : []), ...walkways.lowPlaces((direction) => surfaceRadius(planet, direction))]));
  const sandPillars = await built('sand pillars', atOnce(() => laySandPillars(planet, groundMap.pathMetres)));
  const furnishings = allStanding([gardenFurnitureOn(planet), lampPostsOn(planet), createSnowStands(planet, seed), sandPillars]);
  const furnishingFlesh = createSolidFlesh({ ...GARDEN_FURNITURE, ...SNOW_WILD_SOLIDS, ...SAND_SOLIDS }, furnishings.near);
  const forest = await built('forest', atOnce(() => createForest(planet, (direction, metres) => woods.thickness(direction) < WOODS.leastShare && openGround(direction, metres) && !rocks.crowdsTrees(direction, metres) && groundMap.pathMetres(direction) > Math.min(metres + PATHS.treesBeside, GROUND_MAP.reach * 0.99), hangingWoods(rocks, walkways.isEnteredBy), walkways.isEnteredBy)));
  const stairsAt = stairsViews(timberwork.feet, landRadius(planet, rocks), SEA_RADIUS);
  const isOnVoluna = ({ being: { at }, ship }: Life): boolean => (ship?.ship?.isSeated ? ship.planet === 'voluna' : rootsRoom.reaches(at));
  const opensAtStairs = document.body.dataset.opens === 'stairs' && opensBySun ? stairsAt(0) : undefined;
  const start = opensAtStairs?.at ?? (life ? normalize(isOnVoluna(life) ? rootsRoom.riftFoot : beneath.landOf(life.being.at)) : startFrom(params, home));
  if (!opensBySun) await built('trees at the start', forest.plantAround(start, FOREST.onArrivalMetres));
  const wendigoAsset = await built('wendigo', atOnce(() => parseWendigo(wendigoBytes)));
  const giantAsset = await built('giant', atOnce(() => parseGiant(giantBytes)));
  const whaleAsset = await built('whale', atOnce(() => parseWhale(whaleBytes)));
  const skyline = (direction: Vec3): number => Math.max(surfaceRadius(planet, direction), rocks.topAt(direction));
  const planetTurn = createPlanetTurn();
  const herd = await built('herd', atOnce(() => createWhaleHerd(planet, scaled(start, surfaceRadius(planet, start)), 0, skyline, planetTurn)));
  const treetop = (direction: Vec3): number => {
    const tree = forest.grownAt(direction);
    return tree ? treetopOf(tree) : 0;
  };
  const overTemple = (direction: Vec3): number => (temple ? surfaceRadius(planet, direction) + templeLidAt(temple, direction) : 0);
  const shoal = await built('medusas', atOnce(() => createMedusaShoal(MEDUSA_FLOCKS, { skyline: (direction) => Math.max(SEA_RADIUS, skyline(direction), treetop(direction), lidOver(sanctuaries.standing(), direction), overTemple(direction)), closed: [trunkRoom(treeSite)], sunAt: planetTurn.sunAt }, scaled(start, surfaceRadius(planet, start)), 0)));
  const visit = createMedusaVisit(temple?.shrine, planetTurn.sunSeconds, 0);
  const guests = createHotelGuests(rootsRoom, 0);
  const butterflies = await built('butterflies', atOnce(() => butterfliesOver(paths, planet)));
  const startsAt: Vec3 = life?.being.at ?? scaled(start, PLANET.radius);
  const passPlaces = passesByPlace({ temple: temple?.foot, caveMouth: caveSite.foot, rift: rootsRoom.riftFoot, isInCaves: caverns.holds, isAmongRoots: rootsRoom.reaches });
  const cloths = unpackDrapes(clothBytes);
  const renderer = await built('gpu upload', createRendererPatiently(gpu.device, gpu.format, planet, { figure, wendigo: wendigoAsset, giant: giantAsset, whale: whaleAsset, herd: herd.whales, medusas: [...shoal.medusas, ...visit.medusas, ...guests.medusas] }, treeSite, rocks, { farFromTheStart: new Set(passPlaces.far(startsAt)), groundMap, sandPillars, butterflies, woods, layCloser: createCloseTrees(signal), indexWall: feltWalls.hearing(createWallLayer(signal)), carveMask: createMaskCarver(signal), raise: paintedFlesh.hearing(raise), timber: timberwork, roots: rootsView, beyondRoots: voluna, beyondWoods: volunaWoods, caves: { view: caveView, works: worksToHang(planGallery().slots.length, VIEW_PICTURES) } }, trails, temple && { ...temple, cloths }));
  const landmarks = await built('landmarks', landmarksPatiently(voluna));
  const meshing = built('meshing', renderer.furnish());
  let newts: Newts | undefined;
  let newtsGlide: InBetween | undefined;
  let caveMedusas: CaveMedusas | undefined;
  let caveMedusasGlide: InBetween | undefined;
  const book = createFloatingBook(bookHome(caveShape), seed);
  const bookGlide = createInBetween(BOOK_ROW.floats, BOOK_GLIDES.floating);
  const dug = createDugVolume();
  const standing = solidGround(planet);
  const isFirm = (point: Vec3): boolean => standing(point) && !dug.dugAt(point);
  const volume = createVolume(solidWorld([
    { technique: 'height', holds: isFirm },
    { technique: 'height', holds: rocks.holds },
    { technique: 'volume', holds: beneath.holdsRock },
  ]));
  const stonesLaid = layStonesBeside(rocks, seed, startsAt, lay, signal).then(volume.forget);
  await (isFrozen ? stonesLaid : built('stone at the start', rocks.readyAround(startsAt)));
  const cavesLoading = cavesWorkedOut.then((load) => {
    signal.throwIfAborted();
    renderer.openCaves(load);
    caverns.open(load.floor, load);
    caveThings.take(caveFlesh(load));
    highland.raise();
    newts = createNewts(load.dens, { radius: CAVE_SPACE.radius, worldOf: caveRoom.worldOf, localOf: caveRoom.localOf });
    newtsGlide = createInBetween(newts.rows().length, { stride: NEWT_ROW_FLOATS, farthestMove: 0.5 });
    caveMedusas = createCaveMedusas(load.medusas, caveShape);
    caveMedusasGlide = createInBetween(caveMedusas.rows().length, { stride: CAVE_MEDUSA_ROW.floats, farthestMove: 0.5 });
    volume.forget();
  });
  let isRiftWooded = isFrozen;
  const growWoodsAhead = async (): Promise<void> => {
    await lay(volunaWoods.growReady(normalize(rootsRoom.riftFoot)), 'now');
    isRiftWooded = true;
    await lay(volunaFlesh.growPatiently());
    const { 'giant-forest': wood, ...others } = voluna.recipe.places(seed);
    for (const place of [wood, ...Object.values(others)]) if (place) await lay(volunaWoods.growReady(place.up));
  };
  const layRoots = ({ skin, cells, waters }: RootLand, trunks?: ReturnType<typeof layTrunks>): void => {
    CAVE_RIVER.take(waters.caves.net);
    RIFT_RIVER.take(waters.rift.net);
    highland.open(layRootGround(skin, cells), trunks);
    boating.layAgain();
  };
  const rootGrowth = createRootGrowth({
    space: rootsRoom,
    inSlices: lay,
    signal,
    takeLand: (land) => {
      layRoots(land);
      renderer.layRoots(land);
    },
    takeWhole: (load) => {
      layRoots(load, layTrunks(load.posts));
      const roads = (voluna.recipe.trails?.roadsOf(seed) ?? []).map((line) => line.map(highland.restOn));
      renderer.openRoots(load, roads);
      lay(roadFlesh.layRoadsPatiently(roads)).catch(failed);
      giantFlesh.take(load);
      rootsThings.take(builtFlesh(load));
      if (!isFrozen) growWoodsAhead().catch(failed);
    },
  }, failed);
  if (life && isOnVoluna(life)) rootGrowth.begin(life.being.at);
  const growRootsRound = (position: Vec3): void => {
    if (caverns.holds(position) || distanceBetween(position, rootsRoom.riftFoot) < RIFT.awakens) rootGrowth.begin(position);
    rootGrowth.follow(position);
  };
  const trodden = createTrodden();
  const landingDents = createLandingDents((direction) => surfaceRadius(planet, direction));
  const clearOfSnow = clearOfSnowWild(seed);
  const trunkAt = (direction: Vec3): { readonly up: Vec3; readonly collar: number } | undefined => {
    const tree = forest.treeAt(direction);
    return tree && { up: tree.up, collar: KINDS[tree.kind].collar * tree.size };
  };
  const overTheWood = (direction: Vec3): number => {
    const tree = forest.treeAt(direction);
    return tree ? KINDS[tree.kind].tall * tree.size * CROWN_CLEARED : 0;
  };
  const shrines = temple ? [temple.shrine] : [];
  const openGardenGate = (from: Vec3): GardenGate | undefined => nearestGardenGate(from, planet.seed, (gate) => !temple || !looksAcrossAt(gate, temple.up));
  const halls = shrines.map(shrinePlace);
  const hollows = [caveShelter(caveRoom, caveShape), rootsShelter(rootsRoom), greatCaveShelter(rootsRoom)];
  const shelter = createShelter(() => [...halls, ...hollows, ...sanctuaries.standing().map(sanctuaryPlace)], skyline);
  const isClearOfPlants: typeof openGround = (direction, metres) => openGround(direction, metres) && !rocks.near(direction, metres) && clearOfTrees(trunkAt, direction, metres) && clearOfSnow(direction, metres);
  const templeFlesh = temple && createTempleFlesh(temple, feltWalls, { raise, skin: { levels: giantAsset.levels, vertices: giantAsset.vertices, indices: giantAsset.indices }, cloths });
  const builtLand = withPlantedTrees(withMeadowFloors(temple, planetGround(planet, sanctuaries.standing, dug, forest, trodden, { topAt: (direction) => Math.max(fences.topAt(direction), furnishings.topAt(direction), wrecks.topAt(direction, 'terra'), temple ? templeTopAt(temple, direction) : -Infinity, templeFlesh?.topAt(direction) ?? -Infinity, woods.topAt(direction)) }, [templeFlesh, sanctuaryFlesh, furnishingFlesh, createTrailFlesh(trails)].reduce<Flesh>((wood, stones) => besideStone(wood, stones), createForestFlesh(forest, planet.seed, airInTrees)), rocks)), paintedFlesh);
  const furnishedLand = withFeltBuildings(builtLand, { isFelt: () => true, topAt: (direction) => Math.max(furnishings.topAt(direction), fences.topAt(direction)), floorAt: (direction) => Math.max(radiusUnder(direction), fences.floorAt(direction)) });
  const land = { ...(temple && templeFlesh ? withFeltBuildings(furnishedLand, { isFelt: templeFlesh.isFelt, topAt: (direction) => templeTopAt(temple, direction), floorAt: (direction) => Math.max(radiusUnder(direction), templeFloorAt(temple, direction)) }) : furnishedLand), shelter };
  const berths = [...moorings.map((mooring) => strandedOn(planet, mooring)), ...riverBerths, lakeBoat(rootsRoom), ...boatsByPlaces(rootsRoom)];
  const timbers = createTimbers(withGalleries(timberwork, temple));
  const boating = createBoating(berths, flowingWorld((position) => beneath.withCaves(timbers.withDecksUnder(land, () => position), () => position, rootsRoom.reaches)), [...sanctuaryWaters(seed, SANCTUARY_WATER_METRES), ...streetKeptClear(planet)]);
  const dodging = createDodging();
  const livedIn = voluna.recipe.chalet?.laidOf(seed);
  const laidPlaces = [...(livedIn ? [livedIn] : []), ...hotelsLaid(rootsRoom)];
  const restsOutside = [...restingPlacesOf(temple), ...(livedIn ? restsIn(livedIn.frame, livedIn.accepts) : []), ...hotelRests(rootsRoom), ...(voluna.recipe.airship?.restsOf(seed) ?? [])];
  const simulation = createSimulation(land, start, opensAtStairs?.toward, treeSite.base, boating, timbers, createGliding(survey.timber.lastCanyon ?? null), beneath, createSeating(() => (caverns.isBeneath() ? caverns.rests() : [...restsOutside, ...benches.rests(simulation.walker().position)])), planetTurn, dodging, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createHandling(laidPlaces), undefined, createThrust((at) => matterUnder(at)));
  airFelt = { over: simulation.wind.over, seconds: simulation.seconds };
  simulation.boarding.give();
  let telescope = undefined as TelescopePlay | undefined;
  const onlooker = (): Vec3 => (telescope?.isInLens() ? telescope.lensAt() : simulation.walker().position);
  const surface = (): Vec3 => beneath.landOf(onlooker());
  if (opensAtStairs) simulation.skip(secondsToLight(start, simulation.seconds()));
  if (life) {
    simulation.skip(life.being.seconds);
    planetTurn.face(life.being.sunSeconds, life.being.seconds);
  }
  const { ground } = simulation;
  const snowfallHeard = (position: Vec3, openness: number): number => (adventure.isSeated() ? 0 : openness * snowfallOver(normalize(position), surfaceRadius(planet, normalize(position)), planet.seed));
  const mixUnder = (position: Vec3): GroundMix => (temple && isOnMeadow(temple, position) ? PURE.grass : timbers.holds(position) ? PURE.wood : ground.mixAt?.(normalize(position)) ?? groundMixAt(planet, position));
  const matterUnder = (at: Vec3): MatterHere => {
    const mix = mixUnder(at);
    if (highland.holds(at) && ground.isOpenAir?.(at) !== false) return groundsAt(voluna, normalize(at), mix, Infinity);
    if (!caverns.isBeneath() && !(temple && isOnMeadow(temple, at))) return groundsAt(planet, normalize(at), mix, groundMap.pathMetres(normalize(at)));
    return asMatter(mix.grass ? { 'sod on stone': 1 } : mix.wood ? PURE.wood : { 'cave floor': 1 });
  };
  const kindUnder = (position: Vec3): GroundKind => mostIn(mixUnder(position));
  const skyFlock = createSkyFlock(simulation.walker().position, simulation.seconds(), treeRooms(treeSite), herd.whales, planetTurn.sunAt);
  const isLaboratoryFirst = document.body.dataset.opens === 'laboratory';
  const cabinet = isLaboratoryFirst ? createCabinet('ainaion-laboratory', atomsIn('stone', FIRST_ROCK_RADIUS)) : createCabinet('ainaion-hold');
  const laboratory = createShipLaboratory(document.body, cabinet, { canMine: isLaboratoryFirst, world: gpu.device }, () => !menu.isOpen() && isWorldShown(), signal);
  const volunaCrown = (up: Vec3): number => {
    const tree = volunaWoods.trunkWithin(up, SHIP_OVER_VOLUNA.crownMetres);
    return tree ? SHIP_OVER_VOLUNA.overCrowns : 0;
  };
  const isVolunaOpen = (up: Vec3): boolean => isFreeSpot(voluna, volunaWoods, up) && !(voluna.recipe.openings ?? []).some((opening) => opening.measure(up, seed) > 0);
  const standsOn = (): PlanetName => (rootsRoom.reaches(simulation.walker().position) ? 'voluna' : 'terra');
  const adventure = createShipAdventure({
    hold: cabinet.hold,
    flock: skyFlock,
    world: {
      landing: {
        isFree: (direction, metres) => isClearOfPlants(direction, metres),
        isOpenWay: (direction) => !rocks.near(direction, 0.7),
        groundRadius: radiusUnder,
        seaRadius: SEA_RADIUS,
      },
      dustAt: (position) => dustOf(mixUnder(position), planet.recipe.pathEarth).colour,
      isOnSand: () => digging.atHand(simulation.walker()) === 'sand',
      touchesStone: (direction, metres) => rocks.near(direction, metres) || kindUnder(direction) === 'rock',
      isWading: (position) => radiusUnder(normalize(position)) < SEA_RADIUS - WADING_METRES,
      nearestOf: (need, from) => {
        const land = nearestPlace(planet, need === 'iron' ? 'rock' : need === 'sand' ? 'sand' : 'water', from, SWIM.depth);
        return need === 'iron' ? rocks.all.reduce((best, { up }) => (best === null || dot(up, from) > dot(best, from) ? up : best), land) : land;
      },
      chance: createRng(WRECK_SEED),
    },
    map: starMap,
    worldSeconds: simulation.seconds,
    otherShips: () => company.vessels(),
    standsOn,
    awaits: (planet) => {
      if (planet !== 'voluna' || farLands.isReady('voluna')) return false;
      rootGrowth.begin(onlooker());
      return true;
    },
    spaces: {
      terra: { surfaceRadius: (direction) => skyline(direction) + overTheWood(direction), seaRadius: SEA_RADIUS, rooms: treeRooms(treeSite), pullAt: (at) => starMap.pullAt(spacePlace('terra', at), simulation.seconds()) },
      voluna: { surfaceRadius: (direction) => surfaceRadius(voluna, direction) + volunaCrown(direction), seaRadius: voluna.recipe.shape.radius + voluna.recipe.terrain.seaLevel, rooms: [], pullAt: (at) => starMap.pullAt(spacePlace('voluna', at), simulation.seconds()) },
    },
    landings: {
      voluna: {
        isFree: (direction, metres) => [direction, ...[0.5, 1].flatMap((share) => ringAround(direction, share * metres, undefined, voluna.recipe.shape.radius))].every(isVolunaOpen),
        isOpenWay: isVolunaOpen,
        groundRadius: (direction) => surfaceRadius(voluna, direction),
        seaRadius: voluna.recipe.shape.radius - SHIP_OVER_VOLUNA.standsInFilm,
        ballRadius: voluna.recipe.shape.radius,
      },
    },
    standOnDeck: (place, facing) => perchAt(place, facing),
    steppedOut: (toward) => {
      perchAt(simulation.walker().position, normalize(tangentPart(toward, normalize(simulation.walker().position))));
      input.lookTo(0, 0);
    },
    sunAt: () => simulation.sun(),
    boarded: () => input.centreStick(),
    meeting: (at) => {
      const here = simulation.walker().position;
      const toward = normalize(sub(at, here));
      arriveAt(normalize(here), toward);
      input.lookTo(MEETING_LOOK.aside, Math.asin(dot(toward, normalize(here))) * MEETING_LOOK.up);
    },
  });
  wrecks = adventure;
  const marks = createFlightMarks(document.getElementById('marks'));
  const radar = createRadar(document.getElementById('radar'));
  const words = createShipWords(document.getElementById('journey'));
  const wendigo = createWendigo(wendigoAsset, simulation.monster(), simulation.groundUnder(() => simulation.monster().at), {
    wears: () => otherBody(wornBody.name()),
    wind: simulation.wind,
    ripples: simulation.ripples,
    seconds: simulation.seconds,
    stormHeart: treeSite.base,
  });
  simulation.lendLegs(wendigo.legs);
  const host = createWendigo(wendigoAsset, room.simulation.monster(), room.simulation.ground);
  const giants = createGiants(giantAsset, planet, treeSite.up, simulation.ripples, route);
  const shownGiants = createShownGiants(giants, giantAsset, planet);
  simulation.climbing.meet([...giantsToClimb(giantAsset, giants.each), ...whalesToClimb(whaleAsset, herd)]);
  const heeding = createHeeding();
  const littleGiant = createLittleGiant(giantAsset, simulation.groundUnder, simulation.walker().position);
  const shownLittleGiant = createShownLittleGiant(littleGiant, giantAsset, caveView);
  const meetings = createMeetings(DUET.seconds);
  let parent: number | null = null;
  const obstacles = createNightwingObstacles(giants, wendigo);
  const nightwings = createNightwings({ seed, groundRadius: (up) => Math.max(SEA_RADIUS, radiusUnder(up)), holds: rocks.mayHold, trees: forest.plots });
  const lens = lensGlass.createLens();
  const motion = createMenuMotion(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sound = createSound(signal, RECORDINGS);
  signal.addEventListener('abort', sound.close, { once: true });
  const hands = createRowingHands();
  const rowersEyes = createRowersEyes();
  const boatHint = createBoatHint();
  const gliderHint = createGliderHint();
  const boardHint = createBoardHint();
  const fallHint = createFallHint();
  const seatHint = createSeatHint();
  const climbHint = createClimbHint();
  const bookHint = createBookHint();
  const readingEye = createReadingEye();
  const laidGlide = createInBetween(simulation.handling.rows().length, LAID_GLIDE);
  let showsStreaks = true;
  let heading = simulation.walker().forward;
  const isVolunaLand = highland.landWith(solidGround(voluna));
  const isLand = (point: Vec3): boolean => isFirm(point) || isVolunaLand(point);
  const sight = beneath.sight(sightInShrines(sightInTemple(sightAmong(createSight(volume), sanctuaries.standing), temple), shrines));
  const cavePlay = createCavePlay(caveShape, caverns);
  const batPlay = createBatPlay(caveRoom, sight, (place) => {
    if (!caverns.holds(place)) return false;
    const [across, , inward] = caveRoom.localOf(place);
    const depth = caveShape.column(across, inward)?.depth;
    return depth !== undefined && batsLiveAt(depth);
  }, caveShape.plan.clefts, dodging);
  const batsGlide = createInBetween(BAT.most * BAT_ROW_FLOATS, { stride: BAT_ROW_FLOATS, farthestMove: 0.5 });
  const walls = createWalls(sight);
  const listener = createListener({ seed, temple, tree: treeSite.base, standing: sanctuaries.standing, plots: forest.plots, butterflies, sight });
  const digging = createDigging(planet, dug, volume, kindUnder);
  const pointOfView = createPointOfView();
  const ownEyes = createOwnEyes();
  const sand = new Float32Array(SAND_FLOATS);
  const sandPlaces = createSandPlaces();
  const thrown = createThrown();
  const ripples = new Float32Array(RIPPLE_FLOATS);
  let stats: RenderStats = { detail: 1, chunksDrawn: 0, triangles: 0 };

  let watched: (() => CameraPose) | null = null;
  const cameraPose = (): CameraPose => (watched ? watched() : (telescope?.pose(camera.pose()) ?? camera.pose()));
  const watch = (view: (() => CameraPose) | null): void => {
    watched = view;
    previous = snapshot();
  };
  let isInRoom = false;
  let arrival: Arrival | undefined;
  let wayOut: Crossing | undefined;
  const metresPast = (feet: Vec3): number => (wayOut ? inPortal(wayOut.exit, feet)[2] : 0);
  const metresSeenPast = (point: Vec3): number => (wayOut && travel.lag() ? -inPortal(wayOut.entry, point)[2] : metresPast(point));
  let doorSeenFrom: Vec3 = room.simulation.walker().position;
  const being = (): typeof simulation => (isInRoom ? room.simulation : simulation);
  const hostsDoor = (): PortalPair | null => {
    const { door } = room.simulation.monster();
    return (isInRoom || arrival) && door ? comingOut('back', doorPair(door), doorSeenFrom) : null;
  };
  const wendigosDoor = (): PortalPair | null => {
    const { door } = simulation.monster();
    if (caverns.holds(simulation.walker().position)) doorSeenFrom = simulation.walker().position;
    if (!door) return null;
    if (caverns.holds(door.here.ground)) return comingOut('front', doorPair(door), doorSeenFrom);
    return caverns.holds(door.there.ground) ? comingOut('front', doorPair({ ...door, here: door.there, there: door.here }), doorSeenFrom) : doorPair(door);
  };
  const holdsCamera = (): boolean => isInRoom || (arrival !== undefined && travel.lag() !== null);
  const fallTape = createFallTape(STEP_SECONDS);
  const fallReplay = createFallReplay(fallTape, STEP_SECONDS);
  const snapshot = (): Snapshot & { readonly things: ThingsNoted; readonly boats: BoatsNoted } => {
    const body = wornBody.fitted(being());
    return { body, hands: being().hands(), camera: cameraPose(), things: notedThings(simulation, wornBody, body.pelvis, caverns.holds(simulation.walker().position) ? 1 : 0), boats: notedBoats(boating, berths.length * ROWS_PER_BOAT, simulation.seconds(), body.pelvis) };
  };
  let pair: PortalPair | null = gardenPairNear(doors, home);
  const passage = rootsRoom.passInto(caveRoom.door, planRoots().pass);
  const farLands = createFarLands({
    caves: { canStand: caverns.isOpen, canShow: renderer.areCavesOpen, hasTrees: () => true, begin: () => undefined },
    voluna: { canStand: highland.isOpen, canShow: renderer.areRootsOpen, hasTrees: () => isRiftWooded, begin: () => rootGrowth.begin(onlooker()) },
  }, () => menu.close());
  const cavesDoor = (): PortalPair | null => farLands.door(passage, FAR_LANDS);
  const riftDoor = (): PortalPair | null => farLands.door(rootsRoom.pair, FAR_LANDS);
  const archedWays = (): readonly OpenWay[] => [sanctuaries.pair(), making.pair(), riftDoor(), ...sharedWays.pairs()];
  const openWays = (here: Vec3): readonly OpenWay[] => [gardenPairNear(doors, here), wendigosDoor(), cavesDoor(), ...archedWays()];
  const aspectShown = (): number => canvas.clientWidth / Math.max(1, canvas.clientHeight);
  const pairInPlay = (): PortalPair | null => {
    if (isInRoom || arrival) return hostsDoor();
    const here = onlooker();
    const lens = lensOf(cameraPose(), aspectShown());
    return wayInPlay(openWays(here), { here, eye: lens.camera, sees: seenBy(lens) });
  };
  const archesInPlay = (): readonly Portal[] => (isInRoom || arrival) ? (pair ? [pair.near, pair.far] : []) : archesNear(doors, onlooker(), pair, ...archedWays());
  const footing = { under: ground.under, waterRadius: SEA_RADIUS };
  const footingAt = (place: Vec3): Footing => ({ under: simulation.groundUnder(() => place).under, waterRadius: SEA_RADIUS });
  const lookingOut = (at: Vec3 | null | undefined): Viewpoint | undefined => (at ? outlookFrom(at, footingAt(at)) : undefined);
  const seenFrom = (view: { readonly at: Vec3; readonly toward: Vec3 } | undefined): Viewpoint | undefined => view && { at: view.at, toward: sub(view.toward, view.at) };
  const beyondRift = voluna.recipe.places(seed);
  const volunaLand = { room: rootsRoom, radius: voluna.recipe.shape.radius, places: beyondRift, landmarks };
  const isAbsent = (name: string | undefined): boolean => isLandmark(name) && volunaLand.landmarks[name].length === 0;
  const standsFree = (up: Vec3): boolean => isFreeSpot(voluna, volunaWoods, up);
  const overVoluna = volunaOutlooks(volunaLand);
  const overLandmarks = Object.fromEntries(VOLUNA_LANDMARKS.map((name) => [name, (from: Vec3) => atOnce(() => overVoluna[name](from))])) as unknown as Pick<Outlooks, Landmark>;
  const outlooks: Outlooks = {
    garden: (from) => atOnce(() => {
      const gate = openGardenGate(from);
      return gate && { at: gate.at, toward: gate.facing };
    }),
    wood: function* (from) {
      return lookingOut(yield* mossyWoodPatiently(forest, from));
    },
    grass: (from) => atOnce(() => lookingOut(nearestPlace(planet, 'grass', from, SWIM.depth))),
    sand: (from) => atOnce(() => lookingOut(nearestPlace(planet, 'sand', from, SWIM.depth))),
    snow: (from) => atOnce(() => lookingOut(nearestPlace(planet, 'snow', from, SWIM.depth))),
    canyon: (from) => atOnce(() => seenFrom(rocks.viewOf('canyon', from))),
    mountain: (from) => atOnce(() => seenFrom(rocks.viewOf('mountain', from))),
    temple: () => atOnce(() => seenFrom(temple && templeView(temple))),
    sierra: (from) => atOnce(() => seenFrom(sierraViewNear(trails, from))),
    water: (from) => atOnce(() => {
      const boat = boating.nearest(from);
      const shore = boat && shoreSideOf(planet, boat);
      return shore ? { at: shore, toward: sub(boat.up, shore) } : undefined;
    }),
    tree: () => atOnce(() => {
      const at = treeViewOn(planet, treeSite);
      return { at, toward: sub(treeSite.up, at) };
    }),
    ruins: (from) => atOnce(() => {
      const wayIn = sanctuaries.wayIn(from, radiusUnder);
      return wayIn && { at: wayIn.at, toward: wayIn.facing };
    }),
    pillars: (from) => atOnce(() => lookingOut(nearestPillarField(from, planet.seed))),
    jungle: () => atOnce(overVoluna.jungle),
    'giant-forest': () => atOnce(overVoluna['giant-forest']),
    prairie: () => atOnce(overVoluna.prairie),
    salt: () => atOnce(overVoluna.salt),
    cave: () => atOnce(overVoluna.cave),
    roots: () => atOnce(overVoluna.roots),
    ...overLandmarks,
  };
  const isFreeOnTerra = (direction: Vec3, way: Way): boolean => (way === 'temple' || freeGround(direction, VIEW_ROOM.portals)) && !rocks.near(direction, VIEW_ROOM.portals) && clearOfTrees(trunkAt, direction, VIEW_ROOM.portals) && clearOfSnow(direction, VIEW_ROOM.portals);
  const ways = createWays({
    home,
    footingAt,
    plantAround: (direction, metres, land) => (land === 'terra' ? forest.plantAround(direction, metres) : volunaWoods.growAhead(direction)),
    isLandOpen: (planet) => planet === 'terra' || farLands.isReady('voluna'),
    isFree: (direction, way) => (isLandmark(way) ? standsFree(direction) : FOUND_LANDS[way].planet === 'voluna' || isFreeOnTerra(direction, way)),
    others: () => [...doors.map(({ portal }) => portal), ...sanctuaries.portals],
    find: outlooks,
  });
  const landsAround = (at: Vec3): readonly FarLand[] => {
    if (caverns.holds(at)) return ['caves'];
    return beneath.holds(at) || rootsRoom.reaches(at) ? ['voluna'] : [];
  };
  const isOnFarPlanet = (at: Vec3): boolean => landsAround(at).includes('voluna');
  const MEADOW_TREES: PlaceGround = { isReady: forest.isWhole, begin: () => undefined };
  const treesRound = (at: Vec3): PlaceGround => {
    const up = normalize(at);
    return { isReady: () => volunaWoods.isReady(up), begin: () => void lay(volunaWoods.growBefore(up), 'now').catch(failed) };
  };
  const landsOf = (...ends: readonly Portal[]): readonly FarLand[] => ends.flatMap(({ origin }) => landsAround(origin));
  const sharedWays = createSharedWays({
    isReady: ({ near, far }) => farLands.door({ near, far }, landsOf(near, far)) !== null && [near, far].every(({ origin }) => !isOnFarPlanet(origin) || treesRound(origin).isReady()),
    prepare: ({ near, far }) => {
      if (landsOf(near, far).includes('voluna')) rootGrowth.begin(onlooker());
      for (const { origin } of [near, far]) if (isOnFarPlanet(origin)) treesRound(origin).begin();
      for (const { origin } of [near, far]) if (landsAround(origin).length === 0) lay(forest.plantAround(normalize(origin), SHARED_WAYS.plants)).catch(failed);
    },
  });
  const making = createPortalMaking({
    footingAt: (place) => (highland.holds(place) ? footingAt(place) : footing),
    others: () => [...doors.map(({ portal }) => portal), ...sanctuaries.portals, ...sharedWays.pairs().flatMap(({ near, far }) => [near, far])],
    isClear: (from, to) => sight.clear(from, to) && revealing.isOffRoots(to),
    ready: ways.ready,
    keep: openPortalKeep(seed),
  });
  const pages = createPageGathering({ groundUnder: simulation.groundUnder, windAt: simulation.wind.at, chance: diceOf(seed, 29) });
  const pageLaying = createPageLaying({
    home,
    find: outlooks,
    footingAt,
    isLandOpen: (land) => land === 'terra' || farLands.isReady('voluna'),
    plantAround: (direction, metres, land) => (land === 'terra' ? forest.plantAround(direction, metres) : volunaWoods.growNear(direction, metres)),
    isFree: (direction, way) => (FOUND_LANDS[way].planet === 'voluna' ? standsFree(direction) : isFreeOnTerra(direction, way)),
    isGathered: (chapter) => simulation.book.chapters().includes(chapter),
    lay: pages.lay,
  });
  const pageView = (): PageView => {
    const pose = cameraPose();
    return { eye: pose.eye, toward: sub(pose.target, pose.eye), sees: seenBy(lensOf(pose, aspectShown())), isClear: sight.clear };
  };
  const tendPages = (seconds: number): void => {
    const work = pageLaying.workWanted(simulation.walker().position);
    if (work) lay(work).catch(failed);
    const { book } = simulation;
    const { rows, rods } = thingsNow(notedThings(simulation, wornBody, simulation.body().pelvis));
    const { at, turn, scale: size } = heldBook(rows.book);
    const limbs = (): ReturnType<typeof limbsOf> => limbsOf(wornBody.name(), { pose: simulation.body(), hands: simulation.hands() }, rods);
    const arrived = pages.step(simulation.walker().position, { at, turn, size }, pageView(), seconds, limbs);
    if (arrived) book.gather(arrived);
  };
  const revealing = createRevealing(survey.revealingTree, sanctuaries.treeSeed, making);
  loneTree = revealing.standing;
  const standingAt = (at: Vec3): Standing => {
    if (caverns.holds(at)) return { at: overVoluna.cave().at, planet: 'voluna' };
    return { at, planet: highland.holds(at) ? 'voluna' : 'terra' };
  };
  const tendWays = (): void => {
    const { position: at } = simulation.walker();
    const work = ways.workWanted(adventure.isSeated() ? undefined : standingAt(at), making.isOwned() || revealing.isNear());
    if (work) lay(work).catch(failed);
  };
  const isBookFloating = (): boolean => !simulation.book.hasBook() && caverns.isOpen();
  const [bookX, bookY, bookZ] = bookHome(caveShape);
  const underBook = caveRoom.worldOf([bookX, bookY - BOOK.hovers, bookZ]);
  const hallMeeting = createHallMeeting({
    gate: temple ? treeGateOf(temple) : null,
    isClear: sight.clear,
    raiseHost: simulation.raiseHost,
    giveBook: () => simulation.takeBook(bookFound(book.row(), caveRoom)),
  });
  const watchHalls = (): void => {
    const { position } = simulation.walker();
    const { eye, target } = travel.inBeingSpace(camera.pose());
    hallMeeting.step({ being: position, eye, toward: sub(target, eye), isInHalls: caverns.holds(position), book: isBookFloating() ? underBook : null, host: simulation.monster() });
  };
  let picked: Way | undefined;
  let arches = archesInPlay();
  const roomSeen = (): RoomSeen | undefined => (isInRoom || arrival ? { floor: room.floor(), seconds: room.simulation.seconds(), holdsCamera: holdsCamera() } : undefined);
  const isPastDoor = (): boolean => arrival !== undefined && !travel.lag() && metresPast(camera.pose().eye) < 0;
  const gateways = (): Gateways => ({ ...(isPastDoor() ? { pair: null, arches: [] } : { pair, arches }), sight: holdsCamera() ? OPEN_SIGHT : sight, isLand, room: roomSeen() });
  let passages = 0;
  const travel = createPortalTravel(() => pair, {
    being: [
      (passage) => (isInRoom ? simulation.embody(carriedSelf(room.simulation.self(), passage)) : simulation.carry(passage)),
      () => sanctuaries.crossed(pair),
      () => void (passages += 1),
      (passage) => view.carry(passage.direction),
      (passage) => latch.carry(passage.direction),
      (passage) => {
        heading = passage.direction(heading);
        previous = { ...previous, body: carriedPose(previous.body, passage), things: carriedThings(previous.things, passage) };
      },
    ],
    camera: [
      camera.carry,
      renderer.carry,
      (passage) => pointOfView.carry(passage.direction),
      (passage) => ownEyes.carry(passage.direction),
      (passage) => {
        previous = { ...previous, camera: carriedCamera(previous.camera, passage) };
      },
    ],
  }, () => arrival !== undefined);
  const throughDoorway = (from: Vec3, to: Vec3): Passage | null => {
    const [before, after] = [from, to].map((at) => sub(at, scaled(normalize(at), PORTAL.walkerMiddle))) as [Vec3, Vec3];
    const crossing = pair && crossingOf(pair, before, after);
    return crossing && passageThrough(crossing.entry, crossing.exit);
  };
  let lensStands: Vec3 = rootsRoom.riftFoot;
  const underLens = simulation.groundUnder(() => lensStands);
  const telescopeSite = telescopeOfHotel(rootsRoom);
  telescope = telescopeSite && createTelescopePlay(telescopeSite, {
    clearShare: keepingOff(sight.clearShare, FLYING_LENS.room),
    groundUnder: (at) => {
      lensStands = at;
      return Math.max(SEA_RADIUS, underLens.under(normalize(at)).radius);
    },
    passageOver: throughDoorway,
  }, input);
  const standAt = (direction: Vec3, facing?: Vec3): void => {
    telescope?.leave();
    simulation.teleport(shrineUnder(shrines, direction) ? direction : clearOfTrunk(forest, rocks.clearOf(direction)), facing);
    heading = simulation.walker().forward;
    view.carry(() => heading);
    travel.rejoin();
  };
  const arriveAt = (direction: Vec3, facing?: Vec3): void => {
    standAt(direction, facing);
    camera.snap();
    pointOfView.lookAhead();
    hasArrived = true;
  };
  const perchAt = (place: Vec3, facing: Vec3): void => {
    arriveAt(normalize(place), facing);
    rootsRoom.settle(place);
    simulation.teleport(place, facing);
    heading = simulation.walker().forward;
    view.carry(() => heading);
    camera.snap();
  };
  const underStones = landOver((direction) => Math.max(SEA_RADIUS, skyline(direction), temple ? templeTopAt(temple, direction) : -Infinity));
  const classroom = createClassroom({
    page: document.body,
    place: temple && lessonPlaceOn(temple, underStones.topAt),
    land: underStones,
    keep: openLessonKeep(),
    standThere: ({ feet, toward }) => {
      perchAt(feet, toward);
      input.lookTo(0, LESSON_VIEW.lookUp);
      input.setZoom(LESSON_VIEW.zoom);
    },
    being: () => simulation.walker().position,
    now: simulation.seconds,
  }, signal);
  let previous = snapshot();
  let hasArrived = false;
  let blend = 1;
  let listening: Told = QUIET;
  let leapsAlone = 0;
  let wasFlyingOverVoluna = false;
  const openInHyperdrive = (): void => {
    if (!adventure.greatShipNear(simulation.walker().position)) return;
    adventure.launch();
    leapsAlone = OPENING_LEAP_SECONDS;
  };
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
  const remembering = createRemembering({ simulation, phase: ending.phase, memories: CHAPTER_SIGNS });
  const stormHere = (): Storm => stormAt(treeSite.base, simulation.walker().position);
  const crossingAhead = (): WhaleCrossing | null => {
    const crossing = nextCrossing(planet, normalize(simulation.walker().position), planetTurn.sunSeconds(simulation.seconds()), { skyline, isOpen: (direction) => openGround(direction, VIEW_ROOM.grounds) && !rocks.near(direction, VIEW_ROOM.rocks) });
    return crossing && { ...crossing, seconds: planetTurn.lifeSeconds(crossing.seconds) };
  };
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
  const watchEvening = (): boolean => {
    const view = nextEveningView(planet, planetTurn.sunSeconds(simulation.seconds()), (direction) => openGround(direction, VIEW_ROOM.grounds) && !rocks.near(direction, VIEW_ROOM.rocks));
    if (!view) return false;
    simulation.skip(planetTurn.lifeSeconds(view.seconds) - simulation.seconds());
    arriveAt(view.at, view.toward);
    input.lookTo(0, EVENING_LOOK_UP);
    return true;
  };
  const untilHour = (hour: CheatHour, at: Vec3): number => secondsUntil(hourOf(hour, at), simulation.clockAt(at));
  const flockViewFrom = (from: Vec3): NightwingView | undefined =>
    nightwingView(nightwings.nearestAt(from, (at) => simulation.seconds() + untilHour('midnight', at)), {
      isFree: (spot) => openGround(spot, 2) && !rocks.near(spot, 3) && radiusUnder(spot) > SEA_RADIUS,
      groundRadius: radiusUnder,
      topRadius: (up) => Math.max(skyline(up), treetop(up)),
    });
  let stairsSeen = opensAtStairs ? 1 : 0;
  const watchStairs = (): boolean => {
    const shown = stairsAt(stairsSeen++);
    if (!shown) return false;
    arriveAt(shown.at, shown.toward);
    input.lookTo(0, STAIRS_VIEW.lookUp);
    return true;
  };
  const boatElement = document.getElementById('boat');
  boatElement?.addEventListener('click', () => {
    if (boatElement.dataset.shows === 'rise') input.turnWings();
    else input.stepAboard();
    boatElement.blur();
  }, { signal });
  const showBoatHelp = (help: BoatHelp): void => {
    if (!boatElement || boatElement.dataset.help === help) return;
    boatElement.dataset.help = help;
    if (help !== 'none') boatElement.dataset.shows = help;
  };
  const gliderElement = document.getElementById('glider');
  gliderElement?.addEventListener('click', () => {
    input.turnWings();
    gliderElement.blur();
  }, { signal });
  const showGliderHelp = (help: GliderHelp): void => {
    if (!gliderElement || gliderElement.dataset.help === help) return;
    gliderElement.dataset.help = help;
    if (help !== 'none') gliderElement.dataset.shows = help;
  };
  const boardElement = document.getElementById('board');
  boardElement?.addEventListener('click', () => {
    input.turnRide();
    boardElement.blur();
  }, { signal });
  const showBoardHelp = (help: BoardHelp): void => {
    if (!boardElement || boardElement.dataset.help === help) return;
    boardElement.dataset.help = help;
    if (help !== 'none') boardElement.dataset.shows = help;
  };
  const fallElement = document.getElementById('fall');
  const altitudeElement = document.getElementById('altitude');
  fallElement?.addEventListener('click', () => {
    input.watchAgain();
    fallElement.blur();
  }, { signal });
  const showFallHelp = (help: FallHelp): void => {
    if (fallElement && fallElement.dataset.help !== help) fallElement.dataset.help = help;
  };
  const showAltitude = (above: number | null): void => {
    const left = above === null ? '' : metresLeft(above);
    if (altitudeElement && altitudeElement.textContent !== left) altitudeElement.textContent = left;
  };
  const bookElement = document.getElementById('book');
  bookElement?.addEventListener('click', () => {
    if (simulation.book.stage() === 'reading' && !remembering.mayTurn()) input.turnOn();
    else input.takeBook();
    bookElement.blur();
  }, { signal });
  const showBookHelp = (help: BookHelp): void => {
    if (!bookElement || bookElement.dataset.help === help) return;
    bookElement.dataset.help = help;
    if (help !== 'none') bookElement.dataset.shows = help;
  };
  let medusasStirredAt: number | undefined;
  const noteLittleFriend = (): void => {
    medusasStirredAt = littleGiant.isFriend() || littleGiant.isHome() ? (medusasStirredAt ?? simulation.seconds()) : undefined;
  };
  const nearBook = (): boolean => isBookFloating() && caverns.holds(simulation.walker().position) && isBookNear(book.row(), simulation.walker().position, caveRoom);
  const pageInReach = (): string | undefined => (simulation.book.stage() === 'reading' || simulation.book.stage() === 'taking' ? undefined : pages.near(simulation.walker().position));
  const reachForBook = (): void => {
    const page = pageInReach();
    if (page) pages.gather(page);
    else if (!nearBook() || !simulation.takeBook(bookFound(book.row(), caveRoom))) simulation.turnReading();
  };
  const minds = (controls: Controls): void => {
    if (controls.reads && !pages.isFlying()) reachForBook();
    if (controls.holdsBook) simulation.turnBook();
    if (controls.turns !== 0 && !making.isChoosing()) simulation.turnPage(controls.turns > 0 ? 1 : -1);
  };
  const watchHomecoming = (parentIndex: number): boolean => {
    const { at, heading: way } = giants.each[parentIndex]!.trail(HOMECOMING.behindMetres);
    const aside = scaled(cross(way, normalize(at)), HOMECOMING_VIEW.besideMetres);
    const place = add(at, add(scaled(way, -HOMECOMING_VIEW.behindMetres), aside));
    arriveAt(normalize(place), sub(at, place));
    input.lookTo(0, CAVE_PLAY.lookUp);
    return true;
  };
  const standBeforeRift = (): boolean => {
    perchAt(normalize(rootsRoom.riftWorldOf([0, 0, -RIFT.seenFrom])), rootsRoom.inward);
    input.lookTo(0, RIFT.lookUp);
    return true;
  };
  const isLittleGiantOut = (): boolean => littleGiant.isFriend() || littleGiant.isHome();
  const visitLittleGiant = (): boolean => {
    if (littleGiant.isFriend()) {
      littleGiant.call();
      return true;
    }
    if (littleGiant.isHome() && parent !== null) return watchHomecoming(parent);
    const waits = cavePlay.littleOnesPlace(caveRoom);
    if (!waits) return false;
    perchAt(add(waits.at, scaled(waits.facing, CAVE_PLAY.before.little)), scaled(waits.facing, -1));
    input.lookTo(0, CAVE_PLAY.lookUp);
    return true;
  };
  const facingOn = ({ at, toward }: Viewpoint): Standpoint => ({ at, facing: toward });
  const timesShown = new Map<CheatPlace, number>();
  const comingOf = <Each>(name: CheatPlace, all: readonly Each[]): Each | undefined => all[(timesShown.get(name) ?? 0) % all.length];
  const nextOf = <Each>(name: CheatPlace, all: readonly Each[]): Each | undefined => {
    const coming = comingOf(name, all);
    timesShown.set(name, (timesShown.get(name) ?? 0) + 1);
    return coming;
  };
  const groundBefore = (place: CheatPlace): PlaceGround => {
    const up = isLandmark(place) ? comingOf(place, volunaLand.landmarks[place])?.up : beyondRift[place]?.up;
    return up ? treesRound(up) : MEADOW_TREES;
  };
  const standpointBefore = (name: Landmark): Standpoint | undefined => {
    const landmark = nextOf(name, volunaLand.landmarks[name]);
    if (!landmark) return undefined;
    if (landmark.isAloft) return { at: placeOnVoluna(landmark, volunaLand), facing: landmark.toward };
    for (const plot of volunaWoods.plotsNear(landmark.up, FREE_SPOT.grown)) volunaWoods.plotAt(plot, 'standing');
    const up = freeSpotNear(landmark.up, volunaLand.radius, standsFree);
    return { at: scaled(up, surfaceRadius(voluna, up) + LANDMARK_VIEW.overGround), facing: landmark.toward };
  };
  const standpointAt = (place: CheatPlace): Standpoint | undefined => {
    if (place === 'cave') return cavePlay.firstCave(caveRoom);
    if (place === 'gallery') return cavePlay.galleryDoor(caveRoom);
    if (place === 'story-dome') return cavePlay.storyDome(caveRoom);
    if (place === 'roots') return facingOn(overVoluna.roots());
    if (isLandmark(place)) return standpointBefore(place);
    const named = beyondRift[place];
    return named && { at: placeOnVoluna(named, volunaLand), facing: named.toward };
  };
  const underPlateau = deepRoom(rootsRoom, { floorUnder: (at) => scaled(normalize(at), footingAt(at).under(normalize(at)).radius), isClear: sight.clear });
  const viewDeepPlace = (place: DeepPlace): boolean => {
    const wish = nextOf(place, deepWishes(rootsRoom)[place]);
    if (!wish) return false;
    rootsRoom.settle(wish.stands);
    const { at, toward, pitch } = standingView(wish, underPlateau);
    perchAt(at, toward);
    input.lookTo(0, pitch);
    return true;
  };
  const enterTempleHall = (): boolean => {
    if (!temple) return false;
    const { at, toward } = templeHallView(temple);
    perchAt(at, toward);
    input.lookTo(0, FORMATION_LOOK_UP);
    return true;
  };
  const watchDrownedStreet = (): boolean => {
    const { at, toward } = streetView();
    arriveAt(at, toward);
    input.lookTo(0, 0);
    return true;
  };
  const enterFarLand = (place: CheatPlace): boolean => {
    const there = standpointAt(place);
    if (!there) return false;
    if (place === 'misty-coast') simulation.skip(daysUntilMist(simulation.seconds() / DAY_SECONDS, voluna.seed) * DAY_SECONDS);
    perchAt(there.at, there.facing);
    input.lookTo(0, beyondRift[place]?.pitch ?? (isLandmark(place) ? LANDMARK_VIEW.pitch : CAVE_PLAY.lookUp));
    return true;
  };
  const liftBy = (metres: number): void => {
    const rise = scaled(normalize(simulation.walker().position), metres);
    simulation.carry({ point: (at) => add(at, rise), direction: (way) => way });
    camera.snap();
  };
  const knockOver = (speed: number = HEAVY_THINGS.trial.speed): void => {
    const { forward } = simulation.walker();
    simulation.sprawling.strike({ at: simulation.body().chest, way: forward, speed, kilograms: HEAVY_THINGS.trial.kilograms });
  };
  [fallenOaks, adventure.solids, giantsAsBodies(giants.each), pages.company].forEach(simulation.accompany);
  const fallFromTheSky = (): boolean => {
    const there = overVoluna[FALL_PLAY.over](simulation.walker().position);
    if (!there) return false;
    perchAt(there.at, there.toward);
    liftBy(FALL_PLAY.from);
    input.lookTo(0, FALL_PLAY.lookUp);
    fallHint.forget();
    return true;
  };
  const telescopeElement = document.getElementById('telescope');
  telescopeElement?.addEventListener('click', () => {
    input.takeSeat();
    telescopeElement.blur();
  }, { signal });
  const showTelescopeHelp = (help: TelescopeHelp): void => {
    if (telescopeElement && telescopeElement.dataset.help !== help) telescopeElement.dataset.help = help;
  };
  const chooser = bindWayChooser(document.body, (way) => (picked = way), input.makePortal, signal);
  const liftRide = createLiftRide({ page: document.body, palace: voluna.recipe.airship, seed, isFree: () => !isInRoom && !arrival && !adventure.isSeated() }, signal);
  const seatElement = document.getElementById('seat');
  seatElement?.addEventListener('click', () => {
    input.takeSeat();
    seatElement.blur();
  }, { signal });
  const showSeatHelp = (help: SeatHelp): void => {
    if (seatElement && seatElement.dataset.help !== help) seatElement.dataset.help = help;
  };
  const climbElement = document.getElementById('climb');
  climbElement?.addEventListener('click', () => {
    if (simulation.climbing.isClimbing()) input.takeSeat();
    climbElement.blur();
  }, { signal });
  const showClimb = (help: ClimbHelp, grip: number): void => {
    if (!climbElement) return;
    if (climbElement.dataset.help !== help) climbElement.dataset.help = help;
    climbElement.toggleAttribute('data-grips', grip < 1);
    climbElement.style.setProperty('--grip', grip.toFixed(2));
  };
  const letGoOrSit = (): void => {
    if (!simulation.climbing.letGo()) simulation.tendAtHand();
  };
  const standOnBack = (place: MountPlace): boolean => {
    if (!simulation.mount(CLIMB_PLAY.mounts[place])) return false;
    heading = simulation.walker().forward;
    view.carry(() => heading);
    camera.snap();
    pointOfView.lookAhead();
    hasArrived = true;
    input.lookTo(0, CLIMB_PLAY.lookUp);
    return true;
  };
  const standBeforeGiant = (): boolean => {
    const giant = giants.each[0]!;
    const { up, right, ahead } = giant.route.at(giant.travelled() + CLIMB_PLAY.before.ahead);
    arriveAt(normalize(add(up, scaled(right, CLIMB_PLAY.before.aside / PLANET.radius))), scaled(ahead, -1));
    input.lookTo(0, CLIMB_PLAY.before.lookUp);
    return true;
  };
  const speedElement = document.getElementById('stats');
  const company = companyOf(document, signal, { bake: () => stepsBeside(figureMeshes, lay, signal), failed }, simulation.handling);
  const visitNearest = (): Reached => {
    const nearest = () => company.meetingPlace(simulation.walker().position);
    const found = nearest();
    if (!found) return 'nowhere';
    return farLands.goTo(landsAround(found.at), () => {
      const meeting = nearest();
      if (!meeting) return false;
      ending.release();
      adventure.abandonSeat();
      perchAt(meeting.at, meeting.facing);
      return true;
    }, () => (isOnFarPlanet(found.at) ? treesRound(found.at) : MEADOW_TREES));
  };
  const menu = bindMenu(
    document.body,
    menuPictures(unpackLineModels(lineModelBytes)),
    {
      isMissing: isAbsent,
      planetHere: () => (beneath.holds(simulation.walker().position) ? 'voluna' : 'terra'),
      goTo: (place) => farLands.goTo(place === 'little-giant' && isLittleGiantOut() ? [] : landsBefore(place), () => {
        ending.release();
        adventure.abandonSeat();
        if (place === 'ship-crash' || place === 'great-ship') {
          const from = simulation.walker().position;
          const ship = place === 'great-ship' ? adventure.greatShipNear(from) : adventure.wreckAt();
          if (ship) {
            const around = ringAround(normalize(ship), WRECK_VIEW_METRES);
            const there = around.find((spot) => openGround(spot, 2) && !rocks.near(spot, 3) && clearOfSnow(spot, 9) && radiusUnder(spot) > SEA_RADIUS) ?? around[1]!;
            arriveAt(there, sub(normalize(ship), there));
            input.lookTo(0, 0);
            return true;
          }
          if (place === 'great-ship') return false;
          greetShips();
          adventure.forceCollision();
          return true;
        }
        if (isMount(place)) return standOnBack(place);
        if (place === 'giant-climb') return standBeforeGiant();
        if (place === 'whale-rays') return watchCrossing();
        if (place === 'stairs') return watchStairs();
        if (place === 'evening') return watchEvening();
        const { lastCanyon } = survey.timber;
        if (place === 'glider' && lastCanyon) {
          const { at, facing } = besideTheGlider(lastCanyon);
          perchAt(at, facing);
          input.lookTo(0, GLIDER_PLAY.lookUp);
          return true;
        }
        if (place === 'rift') return standBeforeRift();
        if (place === 'sky-fall') return fallFromTheSky();
        if (place === 'little-giant') return visitLittleGiant();
        if (place === 'temple-hall') return enterTempleHall();
        if (place === 'drowned-street') return watchDrownedStreet();
        if (isDeepPlace(place)) return viewDeepPlace(place);
        if (landsBefore(place).length > 0) return enterFarLand(place);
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
        const there = gate ? normalize(add(gate.origin, scaled(gate.normal, PORTAL_VIEW_METRES))) : place === 'tree' ? treeViewOn(planet, treeSite) : isGround(place) ? nearestPlace(planet, place, here, SWIM.depth, (spot) => hasMusic(temple, scaled(spot, radiusUnder(spot)))) : undefined;
        const boat = place === 'boat' ? boating.nearest(here) : null;
        if (boat) {
          const beside = shoreSideOf(planet, boat);
          arriveAt(beside, sub(boat.up, beside));
          return true;
        }
        const wood = place === 'wood' ? nearestMossyWood(forest, here) : undefined;
        if (wood) {
          arriveAt(wood);
          return true;
        }
        const formation = place === 'temple' ? temple && templeView(temple) : place === 'canyon' || place === 'mountain' ? rocks.viewOf(place, here) : place === 'sierra' ? sierraViewNear(trails, here) : place === 'path' || place === 'sand-grass' ? pathViewNear(paths, planet, here, place === 'path' ? 'meadow' : 'sand') : undefined;
        if (formation) {
          arriveAt(formation.at, sub(formation.toward, formation.at));
          input.lookTo(0, FORMATION_LOOKS_UP[place] ?? FORMATION_LOOK_UP);
          return true;
        }
        const garden = place === 'garden' ? openGardenGate(here) : undefined;
        if (garden) {
          arriveAt(garden.at, garden.facing);
          return true;
        }
        const flockView = place === 'nightwings' ? flockViewFrom(simulation.walker().position) : undefined;
        if (flockView) {
          arriveAt(flockView.at, flockView.toward);
          input.lookTo(NIGHTWING_VIEW.lookAside, flockView.lookUp);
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
        const crossing = place === 'nightwing-giant' ? nightwings.crossing(giants.each.map(({ route }) => route), giants.each[0]!.travelled() + NIGHTWING_CROSSING.meetsAfter * giantSpeed) : undefined;
        if (crossing) giants.skip(crossing.at - giants.each[0]!.travelled() - NIGHTWING_CROSSING.meetsAfter * giantSpeed);
        if (place === 'giant' || crossing) {
          const giant = giants.each[crossing?.track ?? 0]!;
          const { up, right, ahead } = giant.route.at(crossing?.at ?? giant.travelled());
          arriveAt(normalize(add(up, scaled(right, GIANT_VIEW_METRES / PLANET.radius))), add(scaled(right, -1), scaled(ahead, crossing ? NIGHTWING_CROSSING.lookAside : 0)));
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
        if (place === 'tree') input.lookTo(0, TREE_VIEW.lookUp);
        return true;
      }, () => groundBefore(place)),
      setHour: (hour) => {
        tape.clear();
        simulation.skip(untilHour(hour, simulation.walker().position));
      },
      restart,
      openLaboratory: laboratory.open,
      openClassroom: () => {
        ending.release();
        adventure.abandonSeat();
        return classroom.open();
      },
      visitNearest,
      wear: wornBody.wear,
      put: wornBody.put,
      turn: {
        sprint: input.lockSprint,
        wind: simulation.wind.blowHard,
        rays: renderer.showRays,
        eyes: (isOn) => {
          if (pointOfView.isFirstPerson() !== isOn) pointOfView.toggle();
        },
        sound: (isOn) => sound.setMuted(!isOn),
        speed: (isOn) => speedElement?.toggleAttribute('data-pinned', isOn),
        streaks: (isOn) => {
          showsStreaks = isOn;
        },
        company: company.setOn,
      },
    },
    () => !laboratory.isOpen() && isWorldShown(),
    signal,
  );
  const atFirst: Readonly<Record<Switch, boolean>> = { sprint: false, wind: params.has('gale'), rays: true, eyes: false, sound: true, speed: params.has('stats'), streaks: !matchMedia('(prefers-reduced-motion: reduce)').matches, company: true };
  SWITCHES.forEach((name) => menu.press(name, atFirst[name]));
  menu.wear(wornBody.name());
  isPageOpen = () => menu.isOpen() || laboratory.isOpen();
  const lifeRecorder = createLifeRecorder({
    simulation, planetTurn, giants, littleGiant, sanctuaries, boating, timbers, dug, adventure, input, menu, ways, telescope, wornBody,
    parent: { get: () => parent, set: (index) => (parent = index) },
    heading: () => heading,
    stand: (at, forward, faced) => {
      perchAt(at, forward);
      heading = faced;
      view.carry(() => faced);
      herd.lay(simulation.walker().position, simulation.seconds());
    },
  });
  let isEveryoneBack = false;
  const awaited = cavesLoading.then(() => {
    const waits = cavePlay.littleOnesPlace(caveRoom);
    if (waits) littleGiant.waitAt(waits.at, waits.facing);
    if (life) lifeRecorder.resumeLittleGiant(life);
    isEveryoneBack = true;
    rootGrowth.begin(onlooker());
  });
  const isLifeSettled = (): boolean => scene === worldScene && isEveryoneBack && !fallReplay.isPlaying() && !arrival && travel.lag() === null && ending.phase() === 'free' && !adventure.isLed();
  const settledLife = (): Life | undefined => (isLifeSettled() ? lifeRecorder.record() : undefined);
  lifeNow = settledLife;
  const lifeWriter = createLifeWriter(keep, settledLife, window, signal);
  const timeHand = createTimeHand();
  const lifePace = (): number => {
    const pace = timeHand.sunSeconds() === null || scene !== worldScene ? 1 : timeHand.pace();
    return pace < 0 && tape.isEmpty() ? 0 : pace;
  };
  paceOfTime = () => motion.pace() * (fallReplay.isPlaying() ? fallReplay.pace() : revealing.pace() * Math.abs(lifePace()));

  const showWorld = (): void => {
    if (isWorldShown()) return;
    storyteller.end();
    document.body.dataset.state = 'running';
    if (isLaboratoryFirst) laboratory.open();
    if (document.body.dataset.opens === 'hyperdrive') openInHyperdrive();
  };
  const leaveRoom = (): void => {
    seeing = sightThrough(sight, travel.lag);
    scene = worldScene;
    roomPass.close();
  };
  const enterWorld = (): void => {
    leaveRoom();
    if (!isFrozen) drawWorld = draw;
    showWorld();
  };
  const drawThenShow = (stepBlend: number, frameSeconds: number): void => {
    draw(stepBlend, frameSeconds);
    drawWorld = draw;
    showWorld();
  };
  const goOnWith = async (kept: Life): Promise<void> => {
    if (caverns.holds(kept.being.at) || isLittleGiantAbout(kept)) await awaited;
    if (isOnVoluna(kept)) {
      rootGrowth.begin(kept.being.at);
      await rootGrowth.standable();
      await lay(volunaWoods.growReady(normalize(kept.being.at)), 'now');
    } else await lay(forest.plantAround(normalize(kept.being.at), FOREST.onArrivalMetres), 'now');
    signal.throwIfAborted();
    lifeRecorder.resume(kept);
    leaveRoom();
    step(STEP_SECONDS);
    if (!isFrozen) drawWorld = drawThenShow;
  };
  const openAtOnce = (crossing: WhaleCrossing | null): void => {
    if (crossing) goToCrossing(crossing, arriveAt);
    else arriveAt(start, opensAtStairs?.toward);
    const { aside, up } = crossing ? lookAtCrossing(crossing) : opensAtStairs ? { aside: 0, up: STAIRS_VIEW.lookUp } : firstLook;
    input.lookTo(aside, up);
    enterWorld();
  };

  const destinationOf = (crossing: WhaleCrossing | null): Destination =>
    crossing ? { direction: crossing.direction, toward: crossing.sun, look: lookAtCrossing(crossing), whalesAt: crossing.seconds } : { direction: start, toward: simulation.walker().forward, look: firstLook, whalesAt: null };
  const meet = (destination: Destination, isWorldWhole: () => boolean): Scene => {
    const { direction, toward, whalesAt } = destination;
    const doorBy = whalesAt === null ? null : whalesAt - MEETING.whalesAfterDoor;
    if (doorBy !== null) simulation.skip(doorBy - MEETING.doorTakes - simulation.seconds());
    simulation.teleport(direction, toward);
    herd.lay(simulation.walker().position, simulation.seconds());
    const gate = gateBefore(destination, simulation.ground);
    isInRoom = true;
    let hasRisen = false;
    const riseInView = (): void => {
      if (hasRisen || !roomScene.isBeingSteered()) return;
      hasRisen = true;
      const { position } = room.simulation.walker();
      room.levelFloor();
      const { eye, target } = camera.pose();
      room.simulation.raiseHost(risesBefore(position, sub(target, eye), room.simulation.ground), () => ({ gate: isWorldWhole() ? gate : null, isThrough: arrival !== undefined && travel.lag() === null }));
    };
    const arrive = (crossing: Crossing): void => {
      wayOut = crossing;
      const { orbit, pitch } = input.looks();
      arrival = createArrival(destination, crossing.exit.normal, { heading, orbit, pitch });
      input.lookTo(arrival.looks.orbit, -arrival.looks.pitch);
      isInRoom = false;
      seeing = sightThrough(sight, travel.lag, () => OPEN_SIGHT);
      heading = arrival.heading;
      view.carry(() => heading);
    };
    const stepBeforeDoor = (seconds: number): void => {
      previous = snapshot();
      const before = room.simulation.walker().position;
      doorSeenFrom = before;
      stepInRoom(seconds);
      riseInView();
      host.step(room.simulation.monster(), seconds);
      pair = pairInPlay();
      arches = archesInPlay();
      hear(room.simulation, host.noises(), camera.pose(), seconds);
      sound.score(meetingSong(room.simulation.monster(), room.simulation.walker().position));
      if (!pair) return;
      const passed = seconds * paceBefore(doorBy, simulation.seconds());
      stepGiants(passed);
      simulation.step({ forward: 0, turn: 0 }, passed);
      simulation.lullMonster();
      stepLife(passed);
      heading = roomScene.heading();
      travel.beingMoved(before, room.simulation.walker().position);
      const crossing = travel.lag();
      if (crossing) arrive(crossing);
    };
    const stepAfterDoor = (seconds: number): void => {
      room.simulation.step({ forward: 0, turn: 0 }, seconds);
      host.step(room.simulation.monster(), seconds);
      simulation.lullMonster();
      advance(seconds);
      if (!arrival?.isOver()) return;
      arrival = undefined;
      enterWorld();
      firstHints = createFirstHints();
    };
    return { step: (seconds) => (isInRoom ? stepBeforeDoor : stepAfterDoor)(seconds), draw: worldScene.draw };
  };

  const step = (seconds: number): void => {
    farLands.step();
    if (fallReplay.isPlaying()) watchFall(seconds);
    else if (lifePace() < 0) stepBack();
    else advance(seconds);
    lifeWriter.step(seconds);
  };
  const wayKeeper = createWayKeeper(trails);
  const lookingRound = createLookingRound();
  const alongTheWay = (wanted: Vec3): Vec3 => {
    const { position } = simulation.walker();
    const bent = wayKeeper.bent(wanted, position);
    if (bent !== wanted) latch.carry(turnedFrom(wanted, bent, normalize(position)));
    return bent;
  };
  const doorsNow = (): readonly Vec3[] => (pair ? [pair.near.origin, pair.far.origin] : []);
  const stepGiants = (seconds: number): void => giants.step(seconds, simulation.seconds() + seconds, simulation.wind.at, [cameraPose().eye, ...doorsNow()]);
  const growWoods = oncePicture.paced(() => tendWoods());
  const stepSky = oncePicture.paced((seconds) => {
    shoal.step(surface(), simulation.seconds(), [cameraPose().eye, ...doorsNow()]);
    skyFlock.step(surface(), simulation.seconds(), seconds, adventure.strays());
    trodden.step(giants.each, surface(), landingDents(simulation.touchdowns(), simulation.seconds()));
  });
  const stepLife = (seconds: number): void => {
    wendigo.step(simulation.monster(), seconds);
    herd.step(surface(), simulation.seconds());
    const { position: beside } = simulation.walker();
    const seenBeside = onlooker();
    newts?.step(caveRoom.localOf(seenBeside), seconds);
    batPlay.step(simulation.walker(), !simulation.seating.isSeated() && !simulation.gliding.isFlying(), seconds);
    noteLittleFriend();
    caveMedusas?.step(caverns.holds(seenBeside) ? caveRoom.localOf(seenBeside) : undefined, simulation.seconds(), medusasStirredAt === undefined ? 0 : simulation.seconds() - medusasStirredAt, seconds);
    if (caverns.holds(seenBeside)) book.step(caveRoom.localOf(seenBeside), seconds);
    visit.step(surface(), simulation.seconds());
    guests.step(simulation.walker().position, cameraPose().eye, simulation.seconds());
    stepSky(seconds);
    tendPages(seconds);
    bridgeGround?.gates.step([beside, seenBeside], seconds);
    renderer.liftGates(bridgeGround?.gates.lifts() ?? []);
    nightwings.step({ walker: surface(), doors: doorsNow(), sun: simulation.sun(), now: simulation.seconds(), scares: [...(simulation.stillness.now() > STILLNESS.drawnFrom ? [] : [surface()]), ...obstacles.scares()], obstacles: obstacles.near }, seconds);
    shownGiants.look(eyesThrough(cameraPose().eye, pair), cameraPose().fieldOfView, seconds);
  };
  const waters = [...(voluna.recipe.rivers ? [voluna.recipe.rivers.running(seed)] : []), ...[CAVE_RIVER, RIFT_RIVER].map((course) => runningIn(course, rootsRoom.worldOf))];
  const falls = fallsAmong(waters);
  const riversHeard = listenToRivers(waters);
  const rushOfAir = (): { readonly velocity: Vec3 } | null => {
    if (fallReplay.isPlaying()) return fallReplay.now();
    return simulation.falling.now() ?? simulation.boarding.now() ?? (simulation.gliding.isFlying() ? simulation.gliding.flight() : null);
  };
  const hear = (heard: typeof simulation, monsters: ReturnType<typeof wendigo.noises>, ears: CameraPose, seconds: number) => {
    const isOutside = heard === simulation;
    const { position } = heard.walker();
    const whales = whalesHeard(herd.whales, ears.eye, simulation.seconds(), simulation.sun());
    const treading = giants.heard();
    const { head } = heard.body();
    const flown = rushOfAir();
    const feltIn = (wind: (position: Vec3) => Vec3) => (isOutside ? (place: Vec3): Vec3 => (flown ? sub(wind(place), flown.velocity) : wind(place)) : () => STILL_AIR);
    const caveHeard = isOutside && caverns.isOpen() ? caveView.seenFrom(ears.eye, position) : undefined;
    const closeness = walls.step(head, [...whales.map(({ at }) => at), ...treading.map((tread) => tread.position)], seconds);
    const meeting = meetings.now();
    sound.update({ ears: { position: ears.eye, forward: normalize(sub(ears.target, ears.eye)), up: ears.up }, mouth: head, noises: [...heard.noises(), ...monsters], limbsInWater: heard.limbsInWater(), giants: treading, bats: isOutside ? batPlay.heard() : [], ship: adventure.heard(), water: heard.nearestWater(), pouring: sanctuaries.pouringAt(ears.eye), rivers: isOutside ? riversHeard(ears.eye) : [], jets: jetsOnWater(simulation.strikes(), simulation.seconds()), falls: highland.holds(ears.eye) ? falls() : [], cave: caveAirOf(caveHeard, climateAt), shrines, meeting, echo: caveHeard ? caveEchoOf(caveHeard, caveView.gallery) : null, whales, walls: closeness, ground: isOutside ? kindUnder(position) : 'rock', snowfall: isOutside ? snowfallHeard(ears.eye, closeness.openness) : 0, windAt: feltIn(simulation.wind.at), windOver: feltIn(simulation.wind.over) }, seconds);
    return { whales, treading, closeness, caveHeard, meeting };
  };
  const followJourney = (ears: CameraPose, { whales, treading, closeness, caveHeard, meeting }: ReturnType<typeof hear>, seconds: number): void => {
    const walker = simulation.walker();
    const lookingAlong = normalize(sub(ears.target, ears.eye));
    const monster = simulation.monster();
    const { ships, formation } = skyFlock.flock();
    const cave = caveHeard ? { inward: caveHeard.being[2], square: caveHeard.square, depth: caveHeard.depth, toGallery: length(sub(caveHeard.being, caveView.gallery)) } : null;
    listening = listener.step(
      { position: walker.position, speed: walker.speed, airspeed: simulation.gliding.isFlying() ? (simulation.gliding.flight()?.airspeed ?? 0) : simulation.falling.isFalling() || fallReplay.isPlaying() ? length(rushOfAir()?.velocity ?? STILL_AIR) : null, isOnWater: walker.swim > 0.5, isRowing: simulation.isAboard(), isGathering: adventure.state().chapter === 'gathering', ownSong: highland.holds(walker.position) ? volunaSongAt(walker.position, voluna, rootsRoom) : null, isInLaboratory: laboratory.isOpen(), cave, voyage: adventure.voyage() },
      {
        eye: ears.eye,
        forward: lookingAlong,
        medusas: MEDUSA_FLOCKS.map((_, flock) => shoal.middleOf(flock)),
        nightwings: nightwings.flocks().map((flock) => flock.middle()),
        giants: treading.map(({ position }) => position),
        whales: whales.map(({ at }) => at),
        ship: ships[0]?.at ?? null,
        formation: formation.shape,
        wendigo: monster.errand === 'sink' || monster.form === 'human' ? null : add(monster.at, scaled(normalize(monster.at), MONSTER_EYES)),
      },
      {
        sun: simulation.sun(),
        wind: length(simulation.wind.at(simulation.body().head)),
        breathsPerMinute: simulation.breath().breathsPerMinute,
        lungs: lungFill(simulation.breath()),
        openness: closeness.openness,
        whales: Math.max(0, ...hearWhales(whales, ears.eye).map(({ loudness }) => loudness)),
        risen: sanctuaries.risen(),
        happened: [...adventure.heard().events.map(({ kind }) => kind), ...remembering.happened()],
        passages,
        isCameraBehind: travel.lag() !== null,
        meeting,
      },
      seconds,
    );
    sound.score(listening);
  };
  const goHomeAfterTheSong = (): void => {
    const sungWith = meetings.sungWith();
    if (sungWith === null) return;
    parent = sungWith;
    littleGiant.goHome();
  };
  const stepLittleGiant = (crossed: Crossing | null, meeting: GiantMeeting | null, seconds: number): void => {
    const walker = simulation.walker();
    const sees = seenByAny(lensesOf(travel.inBeingSpace(camera.pose()), aspectShown(), pair));
    const eyes = eyesThrough(cameraPose().eye, pair);
    littleGiant.step({
      friend: { at: walker.position, heading: walker.forward, speed: Math.abs(walker.speed), head: simulation.body().head, isOnFoot: simulation.isOnFoot() && (walker.grounded || walker.swim > 0.5) },
      crossed,
      doors: pair,
      isSeen: (at) => sees(at, LITTLE_GIANT.height),
      wind: simulation.wind.at(walker.position),
      song: meeting && { to: meeting.big, share: singingShare(meeting) },
      parent: parent === null ? null : { ...giants.each[parent]!.trail(HOMECOMING.behindMetres), head: giants.each[parent]!.beak() },
      metresAway: (at) => metresFromNearest(eyes, at),
    }, seconds);
    shownLittleGiant.look(eyes, cameraPose().fieldOfView, seconds);
  };
  const followWithCamera = (controls: Controls, seconds: number): void => {
    const walker = simulation.walker();
    const { head } = simulation.body();
    const fall = adventure.isSeated() ? null : simulation.falling.now();
    const isFlying = !adventure.isSeated() && (simulation.gliding.isFlying() || fall !== null);
    const riding = adventure.isSeated() ? null : simulation.boarding.now();
    const isSeated = !adventure.isSeated() && simulation.seating.isSeated();
    const followed = travel.followed(walker, heading);
    const clung = adventure.isSeated() ? null : simulation.climbing.now();
    limbsAround = clung ? simulation.climbing.limbs() : [];
    camera.update(followed.walker, { heading: followed.heading, yaw: controls.orbit, pitch: controls.pitch, zoom: arrival ? Math.min(controls.zoom, ROOM_ZOOM) : cavePlay.zoom(walker.position, highland.isInside() ? zoomOverVoluna(pointOfView.zoom(controls.zoom)) : pointOfView.zoom(controls.zoom)), resting: Math.abs(walker.speed) < RESTING_SPEED, seated: isSeated && simulation.seating.faces() !== null, carriedBy: clung?.carriedBy, isOnColossus: isOnColossus(clung), fallsBy: fall ? scaled(fall.velocity, seconds) : undefined, ridesAt: riding?.pace, gliding: (isFlying && !fall) || simulation.sailing.isAloft() || (!riding && simulation.gliding.stage() === 'open' && !walker.grounded), overSteps: simulation.overSteps(), isUnseen: adventure.isSeated() }, seconds);
    const rower = { walker: followed.walker, head, isAboard: simulation.isAboard() || isFlying || isSeated || riding !== null, facesAhead: isFlying || isSeated || riding !== null, looksLevel: isSeated };
    const feet = wornBody.eyesOver(rowersEyes.standing(rower, seconds));
    camera.look(pointOfView.view(camera.pose(), feet, rowersEyes.facing(rower, controls.orbit, pointOfView.isFirstPerson()), seconds, rowersEyes.lowered(), { turned: controls.turned, isLooking: controls.looking, isMoving: isMoving(followed.walker), isCarried: rower.isAboard }));
    const isBodyElsewhere = adventure.isSeated() || travel.lag() !== null;
    if (isBodyElsewhere) ownEyes.forget();
    else camera.look(ownEyes.view(camera.pose(), { share: pointOfView.atTheEyes(), feet, body: simulation.body(), clings: clung !== null, ground: simulation.ground }, seconds));
    camera.look(readingEye.view(camera.pose(), simulation.book, followed.walker, { turned: controls.turned, zoom: controls.zoom }));
    input.settlePitch(camera.reach(), isMoving(followed.walker), seconds);
    if (!adventure.isSeated()) {
      camera.aim(travel.squeezedEye(camera.pose(), seconds, 1 - pointOfView.atTheEyes()));
      if (arrival) camera.aim(arrival.eyeBefore(camera.pose().target, camera.pose().eye, metresSeenPast));
      travel.cameraMoved(camera.pose().eye, followed.walker.position);
    }
    camera.look(adventure.look(camera.pose(), controls, pointOfView.isFirstPerson(), seconds));
    camera.look(classroom.look(camera.pose(), simulation.sun(), seconds));
  };
  const tape = createLifeTape();
  let stepsSinceBack = LIFE_TAPE.everySteps - 1;
  let drawnSpan: number = STEP_SECONDS;
  let chapterKept = '';
  const darknessAt = (at: Vec3): number => {
    if (caverns.holds(at)) return FIRE_PLAY.darkness.cave;
    return isInHotel(rootsRoom.localOf(at)) ? FIRE_PLAY.darkness.hotel : FIRE_PLAY.darkness.open;
  };
  const standingFires = allFires([passingFires(adventure.flames), snowFires(planet, seed), builtFires(temple ? templeFires(temple) : [], STANDING_FIRES.indoors), builtFires(hotelFires(rootsRoom), STANDING_FIRES.indoors), laidFires(laidPlaces, () => simulation.handling.rows(), STANDING_FIRES.indoors), builtFires(voluna.recipe.chalet?.firesOf(seed) ?? [], STANDING_FIRES.outdoors)]);
  const fires = createFirePlay(standingFires, darknessAt);
  const stepFires = (mayCatch: boolean, seconds: number): void => {
    const body = wornBody.fitted(simulation);
    const isIndoors = isInHotel(rootsRoom.localOf(body.pelvis)) || caverns.holds(body.pelvis);
    fires.step({ body, water: simulation.limbsInWater(), wind: isIndoors ? [0, 0, 0] : simulation.wind.at(body.pelvis), mayCatch, isRolling: simulation.sprawling.isSprawling() }, seconds);
  };
  const keepLife = (): Moment => {
    const headingKept = heading;
    const restores = [simulation, wendigo, herd, shoal, visit, guests, skyFlock, giants, nightwings, littleGiant, view, fires, batPlay, book, pages, liftRide, lens, ...(newts ? [newts] : []), ...(caveMedusas ? [caveMedusas] : [])].map((each) => each.keep());
    return {
      seconds: simulation.seconds(),
      restore: () => {
        restores.forEach((restore) => restore());
        heading = headingKept;
      },
    };
  };
  const stepBack = (): void => {
    stepsSinceBack += 1;
    if (stepsSinceBack < LIFE_TAPE.everySteps) return;
    stepsSinceBack = 0;
    const moment = tape.back();
    if (!moment) return;
    previous = snapshot();
    const passed = simulation.seconds() - moment.seconds;
    moment.restore();
    drawnSpan = -passed;
    trodden.step(giants.each, surface(), landingDents(simulation.touchdowns(), simulation.seconds()));
    shownGiants.look(eyesThrough(cameraPose().eye, pair), cameraPose().fieldOfView, passed);
    shownLittleGiant.look(eyesThrough(cameraPose().eye, pair), cameraPose().fieldOfView, passed);
    const ears = travel.inBeingSpace(camera.pose());
    followJourney(ears, hear(simulation, [], ears, passed), passed);
    followWithCamera(input.read(passed), passed);
  };
  let backFromFall: Restore | undefined;
  const beginFallAgain = (): void => {
    const { restore } = keepLife();
    if (fallReplay.begin()) backFromFall = restore;
  };
  const leaveFallAgain = (): void => {
    fallReplay.end();
    backFromFall?.();
    backFromFall = undefined;
    camera.snap();
    camera.update(simulation.walker(), { heading, yaw: input.looks().orbit, pitch: input.looks().pitch, zoom: input.looks().zoom, resting: false }, 0);
    previous = snapshot();
    showAltitude(null);
    fallHint.forget();
  };
  const watchFall = (seconds: number): void => {
    previous = snapshot();
    drawnSpan = 0;
    const isLeft = input.read(seconds).again;
    const moment = isLeft ? null : fallReplay.step(seconds);
    if (!moment) return leaveFallAgain();
    simulation.showAs({ walker: moment.walker, shown: moment.body, hands: moment.hands });
    wornBody.step({ ...simulation, falling: { ...simulation.falling, isFalling: () => moment.above > 0 } }, seconds);
    camera.look(fallReplay.camera(radiusUnder));
    showFallHelp('watch');
    showAltitude(moment.above > 0 ? moment.above : null);
    tendWoods();
    const ears = camera.pose();
    followJourney(ears, hear(simulation, [], ears, seconds), seconds);
  };
  const airAround = (body: BodyPose): readonly Puff[] => {
    const seen = fallReplay.isPlaying() ? fallReplay.now() : simulation.falling.now();
    return seen ? airPast({ pose: body, centre: massCentre(body), velocity: seen.velocity, spin: seen.spin, density: seen.density }) : [];
  };
  const tendWoods = (): void => {
    const here = onlooker();
    const [around, up] = highland.holds(here) ? [volunaWoods, normalize(here)] as const : [woods, normalize(surface())] as const;
    const isStill = isFrozen && (hasArrived || !around.isReady(up));
    const work = around.growthWanted(up, simulation.seconds());
    if (isStill && work) hurried(work);
    else if (work) bench.lay(work, 'now').catch(failed);
  };
  const isLedAway = (): boolean => ending.phase() !== 'free' || adventure.isLed() || adventure.isSeated() || arrival !== undefined;
  const mayLeaveTheBody = (): boolean => !isLedAway() && !simulation.isAboard() && simulation.isOnFoot() && simulation.walker().grounded && !simulation.gliding.isFlying() && !simulation.seating.isSeated() && !travel.lag();
  const advance = (seconds: number): void => {
    tape.record(keepLife);
    stepsSinceBack = LIFE_TAPE.everySteps - 1;
    drawnSpan = STEP_SECONDS;
    previous = snapshot();
    liftRide.step(simulation.walker().position, seconds);
    growWoods(seconds);
    const asked = input.read(seconds, making.isChoosing() || simulation.book.stage() === 'reading');
    const telescopeScene = { being: simulation.walker().position, mayLook: mayLeaveTheBody(), mustReturn: isLedAway() };
    const own = telescope?.step(asked, telescopeScene, seconds) ?? asked;
    const isAtTelescope = telescopeScene.mayLook && telescope?.isAtHand(telescopeScene.being) === true;
    const controls = arrival ? arrival.controls(own) : own;
    if (arrival) input.lookTo(controls.orbit, -controls.pitch);
    if (firstHints) invite(firstHints.step(controls, seconds));
    const seen = travel.inBeingSpace(camera.pose());
    const cameraForward = readingEye.isHere() ? simulation.walker().forward : headingOf(sub(seen.target, seen.eye), seen.up, normalize(simulation.walker().position));
    simulation.seenFrom(seen.eye);
    const steerBy = latch.reference(controls.move, cameraForward, normalize(simulation.walker().position));
    const looksRound = lookingRound.step({ turned: controls.turned[0], isLooking: controls.looking, move: controls.move, isFirstPerson: pointOfView.isFirstPerson() }, seconds);
    simulation.looksToward(looksRound && !arrival ? cameraForward : null);
    const before = simulation.walker().position;
    sanctuaries.step(before, { ...lensOf(seen, aspectShown()), eye: seen.eye, sight, isCaughtUp: !travel.lag() }, seconds);
    sanctuaries.newRipples().forEach((spot) => simulation.ripples.add(spot, simulation.seconds(), SANCTUARY_PLAY.rippleStrength));
    const lensEye = telescope?.isInLens() ? cameraPose().eye : seen.eye;
    simulation.ripples.pour(wavesOfFalls(falls(), lensEye));
    lens.step(wingsAtLens(simulation.strikes(), simulation.seconds(), lensEye), seconds);
    const isPiloting = adventure.isSeated();
    stepDiary.part('giants', () => stepGiants(seconds));
    if (isPiloting) {
      leapsAlone = controls.helm.leaps ? 0 : Math.max(0, leapsAlone - seconds);
      const { at, forward } = adventure.fly({ ...controls, helm: { ...controls.helm, leaps: controls.helm.leaps || leapsAlone > 0 } }, seconds);
      const isOnVoluna = adventure.planet() === 'voluna';
      if (isOnVoluna !== wasFlyingOverVoluna) hasArrived = true;
      wasFlyingOverVoluna = isOnVoluna;
      rootsRoom.stay(isOnVoluna);
      simulation.ride(at, forward, seconds, isOnVoluna);
      if (isOnVoluna) growRootsRound(at);
    } else {
      ending.step(seconds);
      const isFree = ending.phase() === 'free' && !adventure.isLed();
      if (controls.boards && isFree) simulation.stepAboard();
      if (isFree) {
        if (controls.wings) simulation.turnWings();
        if (controls.staff) simulation.turnStaff();
        if (controls.rides) simulation.turnRide();
        if (controls.holdsBoard) simulation.turnBoard();
        minds(controls);
        if (controls.sits && (simulation.climbing.isClimbing() || (!isAtTelescope && !adventure.hasAtHand()))) letGoOrSit();
      }
      if (controls.reads) remembering.turn();
      const flyer = { bank: controls.move.aside, pitch: controls.move.ahead };
      const isAloft = simulation.sailing.isAloft();
      const oars = hands.oars({ ...controls.hands, hold: controls.hands.hold && !isAloft }, cameraForward, simulation.walker().forward);
      const climbs = isAloft ? controls.hands.climbs : 0;
      const wanted = steerIntent(controls.move, steerBy, simulation.walker(), alongTheWay);
      const steered = arrival ? arrival.intent(wanted, simulation.walker()) : wanted;
      growRootsRound(onlooker());
      simulation.step(ending.intent(adventure.intent(simulation.walker(), { ...steered, oars, climbs, flyer, rider: riderAskOf(controls.move), faller: fallAskOf(controls.move), climber: climbAskOf(controls, cameraForward) }), seconds), seconds);
      const borneBy = simulation.borneBy();
      if (borneBy) camera.carry({ point: (at) => add(at, borneBy), direction: (way) => way });
      wornBody.step(simulation, seconds);
      fallTape.record({ walker: simulation.walker(), body: simulation.body(), hands: simulation.hands(), fall: simulation.falling.now() }, seconds);
      arrival?.step({ metresOut: metresPast(simulation.walker().position), isFollowing: travel.lag() !== null, isDoorGone: hostsDoor() === null }, seconds);
    }
    stepFires(!isPiloting && !arrival && !travel.lag(), seconds);
    document.body.toggleAttribute('data-aboard', isPiloting);
    const isRowing = simulation.isAboard();
    const isCarried = isPiloting || isRowing;
    showBoatHelp(boatHint.step({ isAboard: isRowing, isInReach: !isPiloting && ending.phase() === 'free' && boating.inReach(simulation.walker().position), isAloft: simulation.sailing.isAloft(), mayRise: simulation.sailing.mayRise() }, seconds));
    const fall = isPiloting ? null : simulation.falling.now();
    const isFlying = !isPiloting && (simulation.gliding.isFlying() || fall !== null);
    const mayFall = !isCarried && ending.phase() === 'free' && !arrival;
    showFallHelp(fallHint.step(fall, { isReady: fallTape.isReady() && simulation.walker().grounded, isPlaying: false }, mayFall, seconds));
    showAltitude(fall && fall.above > FALL_PLAY.counts ? fall.above : null);
    if (controls.again && mayFall && simulation.walker().grounded) beginFallAgain();
    showGliderHelp(gliderHint.step(simulation.gliding.stage(), simulation.nearGlider(), !isCarried && ending.phase() === 'free', seconds));
    const isRiding = !isPiloting && simulation.boarding.isRiding();
    showBoardHelp(boardHint.step(simulation.boarding.stage(), simulation.boarding.now(), !isCarried && !isFlying && !simulation.seating.isSeated() && ending.phase() === 'free' && !arrival, seconds));
    remembering.step();
    showBookHelp(remembering.mayTurn() ? 'remember' : bookHint.step({ stage: simulation.book.stage(), hasBook: simulation.book.hasBook(), chapters: simulation.book.chapters().length, hasLeaves: simulation.book.hasLeaves(), near: pageInReach() ? 'page' : nearBook() ? 'book' : 'nothing', isFree: !isCarried && !isFlying && ending.phase() === 'free' }, seconds));
    const isSeated = !isPiloting && simulation.seating.isSeated();
    const atHand = !isCarried && ending.phase() === 'free' && !adventure.hasAtHand() ? simulation.atHand() : null;
    showSeatHelp(seatHint.step(isSeated, atHand, seconds, simulation.handling.hasDrink()));
    const climb = isPiloting ? null : simulation.climbing.now();
    showClimb(climbHint.step(climb, !isCarried && !isFlying && !isRiding && ending.phase() === 'free' && !adventure.hasAtHand() && !atHand ? simulation.nearHold() : null, seconds), climb ? climb.grip : 1);
    showTelescopeHelp(telescope?.help(telescopeScene) ?? 'none');
    document.body.dataset.ending = ending.phase();
    document.body.toggleAttribute('data-remembers', remembering.isComplete());
    document.body.toggleAttribute('data-asks', ending.phase() === 'led' && (controls.move.ahead !== 0 || controls.move.aside !== 0));
    stepDiary.part('life', () => stepLife(seconds));
    heading = view.step(simulation.walker(), cameraForward, controls.looking, seconds, isRiding ? VIEW_FOLLOW.riding : isFlying ? VIEW_FOLLOW.inFlight : VIEW_FOLLOW, isPiloting ? null : simulation.seating.faces());
    const crossed = isCarried || arrival || !pair ? null : crossingOf(pair, before, simulation.walker().position);
    if (!isCarried && !arrival) travel.beingMoved(before, simulation.walker().position);
    const meeting = meetings.now();
    stepLittleGiant(crossed, meeting, seconds);
    const heeded = heeding.step({ being: simulation.walker().position, feet: giants.each.map((giant) => giant.trail(0).at), isOnFoot: !isCarried && !isFlying && !isRiding && !isSeated, isClimbing: climb?.on.startsWith('giant') === true }, seconds);
    giants.attend(meetings.step(littleGiant.isFriend() && littleGiant.presence() > 0 ? littleGiant.beak() : null, giants.each.map((giant) => ({ middle: giant.middle(), beak: giant.beak() })), seconds)?.little ?? heeded);
    goHomeAfterTheSong();
    const isFreeOnFoot = !isCarried && !simulation.sprawling.isSprawling() && !isFlying && climb === null && ending.phase() === 'free' && !arrival && !adventure.isLed();
    const { position: feet, forward, grounded } = simulation.walker();
    revealing.step({ feet, forward, eye: seen.eye }, isFreeOnFoot, seconds);
    tendWays();
    if (controls.portal && making.isOwned()) travel.catchUp();
    const bodies = company.places();
    making.step({ feet, forward, eye: seen.eye, company: bodies, mayAct: isFreeOnFoot && grounded, isPassing: travel.lag() !== null }, { toggles: controls.portal, turns: controls.turns, picks: picked }, seconds);
    sharedWays.step(company.ways(), onlooker(), seconds, [simulation.body().pelvis, ...bodies]);
    rootsRoom.keepDoors([making.pair(), ...sharedWays.pairs()].flatMap((held) => (held ? [held.near.origin, held.far.origin] : [])));
    picked = undefined;
    pair = travel.lag() ? widened(pair, pairInPlay()) : pairInPlay();
    arches = travel.lag() ? arches.map((arch) => [pair?.near, pair?.far].find((door) => door?.origin === arch.origin) ?? arch) : archesInPlay();
    digging.step(simulation.walker(), !isCarried && !isFlying && !isSeated && climb === null && !adventure.isLed() && controls.move.digging && ending.phase() === 'free', seconds);
    adventure.step({ rises: controls.boards, calls: controls.calls, mayCall: !isInRoom && !beneath.holds(simulation.walker().position), overLand: surface(), isInFirstPerson: pointOfView.isFirstPerson(), fires: controls.fires, worldSeconds: simulation.seconds(), isUsing: controls.isUsing, helm: { ...controls.helm, leaps: controls.helm.leaps || leapsAlone > 0 }, scooped: digging.scooped() === 'sand', mayAct: ending.phase() === 'free' && !arrival && !isRowing && !isFlying && !isSeated && climb === null, being: simulation.walker().position, forward: simulation.walker().forward, wind: simulation.wind.aloft(), camera: camera.pose() }, seconds);
    words.show(adventure.words());
    const walker = simulation.walker();
    const ears = telescope?.isInLens() ? cameraPose() : travel.inBeingSpace(camera.pose());
    followJourney(ears, stepDiary.part('hearing', () => hear(simulation, [...wendigo.noises(), ...littleGiant.noises()], ears, seconds)), seconds);
    const quake = sanctuaries.quakeAt(walker.position) + stormQuake(stormHere().share) + adventure.quake() + remembering.quake();
    const trembling = fall ? FALL_PLAY.trembles * (fall.press / FALL_PLAY.tremblesAt) ** 2 : 0;
    const thrown = tremblingOf(adventure.isSeated() ? null : simulation.climbing.now());
    if (quake + trembling + thrown > 0) camera.quake(quake + trembling + thrown);
    followWithCamera(controls, seconds);
    if (controls.charts && adventure.isSeated()) radar.turnMap();
    radar.show(adventure.scan());
    marks.show(adventure.marks(), cameraPose(), adventure.rush(), canvas.clientWidth, canvas.clientHeight);
    if (!arrival) watchHalls();
    const { chapter } = adventure.state();
    if (hasArrived || crossed) fallTape.clear();
    if (hasArrived || crossed || !isFreeOnFoot || isSeated || travel.lag() || telescope?.isBusy() || chapter !== chapterKept) tape.clear();
    chapterKept = chapter;
    if (hasArrived || telescope?.hasJumped()) previous = snapshot();
    hasArrived = false;
  };

  const batsShown = (): Float32Array | undefined => {
    const stepped = simulation.seconds();
    return batPlay.each().length > 0 ? batsGlide.mix(batPlay.rows(), BAT.most, stepped, blend) : undefined;
  };
  const newtsShown = (): Float32Array | undefined => {
    const stepped = simulation.seconds();
    const rows = newts?.rows();
    return rows && newtsGlide?.mix(rows, rows.length / NEWT_ROW_FLOATS, stepped, blend);
  };
  const caveMedusasShown = (): Float32Array | undefined => {
    const stepped = simulation.seconds();
    const rows = caveMedusas?.rows();
    return rows && caveMedusasGlide?.mix(rows, rows.length / CAVE_MEDUSA_ROW.floats, stepped, blend);
  };
  const laidThingsShown = (): FrameView['laidThings'] => {
    const stepped = simulation.seconds();
    const rows = simulation.handling.rows();
    const shown = laidGlide.mix(rows, rows.length / THING_ROW_FLOATS, stepped, blend);
    const hotelsFrom = (livedIn?.things.length ?? 0) * THING_ROW_FLOATS;
    return { house: shown.subarray(0, hotelsFrom), hotels: shown.subarray(hotelsFrom) };
  };
  const bookShown = (): Float32Array | undefined => {
    if (!isBookFloating()) return undefined;
    const stepped = simulation.seconds();
    return bookGlide.mix(book.row(), 1, stepped, blend);
  };
  const ownBodyShown = (): number => (telescope?.isInLens() ? 1 : readingEye.ownBodyShown(pointOfView.ownBodyShown()));
  const lensGlide = createInBetween(FLYING_LENS_ROW_FLOATS, { stride: FLYING_LENS_ROW_FLOATS, farthestMove: 40 });
  const lensShown = (): Float32Array | undefined => {
    const stepped = simulation.seconds();
    const row = telescope?.lensShown();
    return row && lensGlide.mix(row, 1, stepped, blend);
  };
  const staffSeen = (row: Float32Array): Float32Array => staffInOwnSight(row, simulation.gliding, telescope?.isInLens() ? 1 : pointOfView.ownBodyShown());
  const timbersShown = (): FrameView['timber'] => {
    const { rows, count, revision } = timbers.boards();
    return { boards: rows, boardCount: count, revision, sways: timbers.sways() };
  };
  const viewFor = (output: GPUTexture, detail: number): FrameView => {
    const liftShown = liftRide.shown(blend);
    if (liftShown) renderer.moveLift(liftShown);
    const now = snapshot();
    const shown = between(previous, now, blend);
    const boats = boatsBetween(previous.boats, now.boats, blend);
    const things = thingsBetween(previous.things, now.things, blend, shown.body.pelvis);
    const seconds = simulation.seconds();
    packSand(sandPlaces.next({ ...simulation.walker(), feet: simulation.footDrags(), wind: 1 - simulation.wind.calmAt(simulation.walker().position) }, simulation.footprints.at(seconds), simulation.footprints.count(), seconds, kindUnder), sand);
    const others = scene === worldScene ? company.shown(eyesThrough(shown.camera.eye, pair), { at: shown.body.pelvis, facing: simulation.walker().forward }) : ALONE;
    return buildFrameView(simulation, being(), clothed, isInRoom || arrival ? host : wendigo, shownGiants, shownLittleGiant, { camera: shown.camera, body: shown.body, hands: shown.hands, rods: things.rods, aspect: output.width / output.height, blend, span: drawnSpan, detail, lag: travel.lag(), emergingFrom: travel.emergingFrom(), ownBodyShown: ownBodyShown(), onlooker: telescope?.isInLens() ? shown.camera.eye : undefined }, { pressing: sand, beds: sandPlaces.beds(), pressed: sandPlaces.active(), giantPrints: trodden.shown(eyesThrough(shown.camera.eye, pair)) }, ripples, gateways(), digging.view(), sanctuaries.shown(pair), { isOnPaper: holdsCamera(), prism: motion.prism(), telescope: telescope?.shown(), lens: lens.shown(simulation.seconds()), flyingLens: lensShown(), treeRage: stormLight(stormHere().share), ownBoard: simulation.boarding.isShown() ? things.rows.board : undefined, riding: streaksAt(adventure.isSeated() ? null : simulation.boarding.now(), showsStreaks), sweep: adventure.isSeated() ? 0 : (simulation.climbing.now()?.swings ?? 0), whiteness: Math.max(ending.light(), revealing.whiteness(), adventure.flash()), revealing: revealing.shown(blend), caves: adventure.isSeated() ? undefined : caveView, roots: adventure.isSeated() && adventure.planet() === 'terra' ? undefined : rootsView, newts: newtsShown(), bats: batsShown(), book: bookShown(), laidThings: laidThingsShown(), fires: fires.shown(shown.body, eyesThrough(shown.camera.eye, pair), others.onFire), loosePages: isInRoom || arrival ? [] : pages.shown(shown.camera.eye, blend), caveMedusas: caveMedusasShown(), drops: caverns.falling(-STEP_SECONDS * (1 - blend)), traces: classroom.traces(seconds - drawnSpan * (1 - blend)) }, { flock: () => skyFlock.shown(blend), medusas: [...shoal.poses(blend), ...visit.poses(blend), ...guests.poses(blend)], nightwings: nightwings.shown(blend) }, adventure.shown(blend, shown.camera, output.width / output.height, [...airAround(shown.body), ...fires.smoke(shown.body, seconds), ...landingDust(simulation.touchdowns(), simulation.seconds() - STEP_SECONDS * (1 - blend), planet.recipe.pathEarth), ...thrown(simulation.strikes(), simulation.seconds() - STEP_SECONDS * (1 - blend))]), forest.plots(), { rows: boats.rows, thrusts: boating.thrusts(), casting: boating.casting(shown.camera.eye, seconds, boats.behind) }, timbersShown(), staffSeen(things.rows.staff), things.rows.book, others);
  };
  const drawInto = (output: GPUTexture, skips: ReadonlySet<PassName> = new Set(), detail = 1): void => {
    const skipped = adventure.isSeated() || laboratory.isOpen() || ownBodyShown() === 0 ? new Set([...skips, 'figure' as const]) : skips;
    if (!holdsCamera()) {
      stats = renderer.render(viewFor(output, detail), output, skipped);
      return;
    }
    const shown = between(previous, snapshot(), blend);
    const lag = travel.lag();
    const body = lag ? carriedPose(shown.body, passageThrough(lag.exit, lag.entry)) : shown.body;
    const shadows = host.soles().map(({ ankle }) => ({ at: ankle, radius: HOST_SHADOW_RADIUS }));
    const shot = room.shot(shown.camera, body, output.width / output.height, blend, shadows);
    stats = renderer.render(viewFor(output, detail), output, skipped, (encoder, marked, picture) => roomPass.draw(encoder, output, shot, { being: marked, picture }));
  };
  const worldScene: Scene = {
    step,
    draw: (output, stepBlend, detail) => {
      blend = stepBlend;
      drawInto(output, new Set(), detail);
      return stats.detail;
    },
  };

  const holdTime = (): HeldHour => {
    const at = simulation.walker().position;
    const sunSeconds = planetTurn.sunSeconds(simulation.seconds());
    timeHand.take(sunSeconds);
    return { hour: simulation.clockAt(at).hour, sunHeight: (ahead) => dot(normalize(at), sunDirection(sunSeconds + ahead)) };
  };
  const hourSlider = document.getElementById('hour');
  if (hourSlider) bindHourSlider(hourSlider, { take: holdTime, drag: timeHand.drag, letGo: timeHand.letGo, tap: menu.open }, signal);
  const readout = createReadout({ inMenu: document.getElementById('clock'), inWorld: document.querySelector<HTMLElement>('#hour [data-now]') }, [speedElement, document.querySelector('[data-speed]')]);
  const helpWithPortals = (): PortalHelp => {
    const help = making.help();
    return help === 'not-yet' && revealing.stage() === 'absent' ? 'none' : help;
  };
  const planetHere = (): PlanetName => (adventure.isSeated() ? adventure.planet() : standsOn());
  const ownPerson = (): Person => ({
    isShown: !adventure.isSeated(),
    isAfoot: simulation.isOnFoot(),
    body: wornBody.name(),
    pose: wornBody.fitted(simulation),
    hands: simulation.hands(),
    forward: simulation.walker().forward,
    headTurn: simulation.headTurn(),
    chestSwell: simulation.chestSwell(),
    frame: frameNumber(planetHere()),
    vessel: adventure.vessel(),
  });
  const farEndOf = ({ near, far }: PortalPair, here: Vec3): Vec3 => (distanceBetween(near.origin, here) > distanceBetween(far.origin, here) ? near : far).origin;
  const ownBoard = (): SharedBoard | undefined => (simulation.boarding.isShown() ? boardToShare(thingsNow(notedThings(simulation, wornBody, simulation.body().pelvis)).rows.board) : undefined);
  const ownPlace = (): Own => ({
    person: ownPerson,
    frame: frameNumber(planetHere()),
    at: simulation.body().pelvis,
    forward: simulation.walker().forward,
    isAfoot: simulation.isOnFoot() && !adventure.isSeated(),
    pushed: simulation.pressing.pressed(),
    isPilot: adventure.isSeated(),
    belongings: { way: sharedBy(making.pair()), board: ownBoard(), burning: fires.told(), outfit: wornBody.outfit() },
    looksAt: pair ? farEndOf(pair, onlooker()) : undefined,
  });
  const draw = (stepBlend: number, frameSeconds: number): void => {
    blend = drawnSpan < 0 ? (stepsSinceBack + stepBlend) / LIFE_TAPE.everySteps : stepBlend;
    timeHand.step(frameSeconds);
    const heldSun = timeHand.sunSeconds();
    if (heldSun !== null) planetTurn.face(heldSun, simulation.seconds());
    motion.step(frameSeconds, menu.isOpen() || laboratory.isOpen());
    sound.slow(motion.openness());
    if (laboratory.isOpen()) sound.score({ ...listening, song: 'laboratory', power: 0, silence: 0, duet: 0, piece: null });
    sound.play();
    const here = simulation.walker().position;
    const clock = { ...simulation.clockAt(here), zone: timeZoneAt(here, home, WORLD_SEED) };
    menu.paint(frameSeconds, clock.hour);
    company.step(ownPlace(), scene === worldScene && !isFrozen, frameSeconds, openWays(onlooker()).filter((way) => way !== null));
    simulation.pressing.press(company.push());
    simulation.besideOthers(company.boards());
    const isPageClear = motion.openness() === 0 && !laboratory.isOpen();
    chooser.show({ isChoosing: isPageClear && making.isChoosing(), offered: making.offered(), chosen: making.chosen(), help: isPageClear ? helpWithPortals() : 'none' }, frameSeconds);
    classroom.tell();
    pace = paceAfter(pace, frameSeconds, ledger.last());
    if (!holdsCamera()) scale = nextScale(scale, frameSeconds, losses.finestLevel(highestLevel(devicePixelRatio), RENDER_SCALE.startLevel), isHeldByProcessor(pace));
    losses.calm(frameSeconds);
    const output = present();
    const isSpeedShown = menu.isOpen() || speedElement?.hasAttribute('data-pinned') === true;
    renderer.timeParts(isSpeedShown);
    drawInto(output, new Set(), detailOf(scale));
    laboratory.mirror(output);
    readout.record({ frameSeconds, width: output.width, height: output.height, triangles: stats.triangles, spent: ledger.last(), partCosts: renderer.partCosts(), slowest: stepDiary.slowest() }, clock, isSpeedShown);
  };

  const monsterState = (where: typeof simulation): { readonly errand: string; readonly metres: number; readonly openness: number } => {
    const { errand, at, door } = where.monster();
    return { errand, metres: Number(distanceBetween(at, where.walker().position).toFixed(1)), openness: door?.openness ?? 0 };
  };

  const atHostsDoor = (): AtDoor | null => {
    const { door } = room.simulation.monster();
    if (!door) return null;
    const { near } = doorPair(door);
    const { eye, target } = camera.pose();
    const [across, , ahead] = inPortal(near, room.simulation.walker().position);
    const looking = sub(target, eye);
    return { across, ahead, looks: Math.atan2(dot(looking, near.right), dot(looking, near.normal)) };
  };

  const hostBesideBeing = (): number => {
    const { eye } = camera.pose();
    const up = normalize(eye);
    const [toHost, toBeing] = [room.simulation.monster().at, room.simulation.walker().position].map((at) => normalize(tangentPart(sub(at, eye), up))) as [Vec3, Vec3];
    return Math.acos(Math.min(1, dot(toHost, toBeing)));
  };

  exposeDebugHandle({
    device: gpu.device,
    format: gpu.format,
    step: turnTheWorld,
    stepSeconds: STEP_SECONDS,
    skip: simulation.skip,
    standAt: (place, facing) => arriveAt(normalize(place), facing),
    lookTo: input.lookTo,
    firesNear: standingFires.near,
    perchAt: (place, facing) => perchAt(place, facing),
    liftBy,
    knockOver,
    fallAgain: input.watchAgain,
    watchFrom: (eye, target = [0, 0, 0]) => watch(eye && (() => ({ eye, target, up: normalize(eye), fieldOfView: camera.pose().fieldOfView }))),
    caves: () => (caverns.isOpen() ? { newts: newts?.middles() ?? [], medusas: caveMedusas?.places() ?? [], bats: batPlay.each().map((bat) => ({ at: placeOf(bat), aim: bat.aim })), foot: caveRoom.foot, up: caveRoom.up, across: caveRoom.across, inward: caveRoom.inward, radius: CAVE_SPACE.radius, places: caveShape.plan.places, way: cavePlay.way, gallery: caveShape.plan.gallery, farHall: FAR_HALL, hall: underBook } : undefined),
    roots: () => ({ foot: rootsRoom.riftFoot, up: rootsRoom.up, across: rootsRoom.across, inward: rootsRoom.inward, radius: ROOT_SPACE.radius, isOpen: farLands.isReady('voluna'), open: () => rootGrowth.whole(onlooker()) }),
    sounds: () => sound.output,
    rests: () => restingPlacesOf(temple),
    sit: simulation.tendAtHand,
    befriendLittleGiant: littleGiant.befriend,
    rememberAll: () => {
      simulation.book.give({ isBound: true, sheet: 0, chapters: CHAPTER_SIGNS });
      arriveAt(normalize(treeSite.base));
    },
    timber: () => ({ decks: timberwork.decks.map(({ at }) => at), lastCanyon: survey.timber.lastCanyon, awake: timbers.awake(), fallen: timbers.fallen().length }),
    setView: (zoom, orbit, pitch = 0) => {
      input.setZoom(zoom);
      camera.snap();
      camera.update(simulation.walker(), { heading, yaw: CAMERA_SIDE_ANGLE + orbit, pitch, zoom, resting: false }, 0);
    },
    watchCreature: (index) => watch(index === null ? null : () => creatureView(simulation.creatures()[index]!, camera.pose().fieldOfView)),
    plantRevealingTree: (at) => {
      const up = normalize(at);
      revealing.stand({ at: scaled(up, ground.under(up).radius), up, free: REVEALING_TREE.crownReach });
    },
    givePortals: making.give,
    waysToNowhere: () => FOUND_WAYS.filter((way) => !isAbsent(way) && !hurried(outlooks[way](home))),
    makePortal: input.makePortal,
    pickWay: (way) => (picked = way),
    watchWhale: (index, standpoint = BESIDE_WHALE) => watch(index === null ? null : () => whaleView(herd.whales[index]!, simulation.seconds(), standpoint, camera.pose().fieldOfView)),
    watchShip: (index, standpoint) => watch(index === null ? null : () => shipView(skyFlock.flock().ships[index]!, standpoint, camera.pose().fieldOfView)),
    watchGreatShip: (from, at = [0, 0, 0]) => {
      const pose = adventure.greatShipPose();
      watch(from === null || !pose ? null : () => besideGreatShip(pose, from, at, camera.pose().fieldOfView));
    },
    raiseGreatShip: adventure.raiseGreatShip,
    watchMonster: (standpoint) => watch(standpoint === null ? null : () => monsterView(simulation.monster(), standpoint, camera.pose().fieldOfView)),
    watchGiant: (index, sight = BESIDE_GIANT) => watch(index === null ? null : () => giantView(giants.each[index]!, sight, camera.pose().fieldOfView)),
    drawInto: (output, detail) => scene.draw(output, 1, detail),
    timeParts: renderer.timeParts,
    partCosts: renderer.partCosts,
    slowestStep: stepDiary.slowest,
    openInHyperdrive,
    openMenu: (seconds) => motion.step(seconds, true),
    showFrame: (seconds) => draw(1, seconds),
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
        gaze: [...normalize(sub(camera.pose().target, camera.pose().eye))],
        blocked: walker.blocked,
        chunksDrawn: stats.chunksDrawn,
        triangles: stats.triangles,
        buildMilliseconds: timings,
        ruins: sanctuaries.growths(),
        pouring: sanctuaries.pouringAt(walker.position)?.flow ?? 0,
        music: { song: listening.song, piece: listening.piece },
        portals: { stage: revealing.stage(), isOwned: making.isOwned(), help: making.help(), isChoosing: making.isChoosing(), offered: making.offered(), chosen: making.chosen(), ready: [...ways.ready().keys()], pair: making.pair() },
        doors: pair,
        company: { others: company.places(), ways: sharedWays.pairs() },
        boat: { isAboard: simulation.isAboard(), speed: walker.speed, sweeps: boating.sweeps() },
        book: { stage: simulation.book.stage(), carried: simulation.book.carried(), sheet: simulation.book.sheet(), isNear: nearBook(), hasBook: simulation.book.hasBook(), chapters: simulation.book.chapters(), translated: simulation.book.translated() },
        pages: { lying: pages.lying(), waiting: [...pageLaying.waiting(), ...pages.waiting()].map(({ chapter, at }) => ({ chapter, at })) },
        fall: { isFalling: simulation.falling.isFalling(), isReplaying: fallReplay.isPlaying(), isKept: fallTape.isReady(), above: simulation.falling.now()?.above ?? 0, speed: length(simulation.falling.now()?.velocity ?? STILL_AIR), move: simulation.falling.now()?.performing?.name ?? null, clean: simulation.falling.flow().clean, landsIn: simulation.falling.now()?.landsIn ?? 0 },
        glider: { stage: simulation.gliding.stage(), carried: simulation.gliding.carried(), airspeed: simulation.gliding.flight()?.airspeed ?? 0, sink: simulation.gliding.flight()?.sink ?? 0, bank: simulation.gliding.flight()?.bank ?? 0, prone: simulation.gliding.flight()?.prone ?? 0, above: length(walker.position) - ground.under(normalize(walker.position)).radius },
        board: { stage: simulation.boarding.stage(), carried: simulation.boarding.carried(), speed: simulation.boarding.now()?.speed ?? 0, clearance: simulation.boarding.now()?.clearance ?? 0, isAloft: simulation.boarding.now()?.isAloft === true, trick: simulation.boarding.now()?.trick ?? null },
        landing: walker.landing && { kind: walker.landing.kind, stage: walker.landing.stage, shock: walker.landing.shock },
        ships: { formation: skyFlock.flock().formation.shape, stunt: skyFlock.flock().stunt?.name, pace: skyFlock.flock().throttle.speed.value },
        burning: fires.told(),
        seat: { share: simulation.seating.share(), atHand: simulation.atHand(), moved: simulation.handling.moved() },
        adventure: adventure.state(),
        monster: monsterState(simulation),
        meeting: isInRoom || arrival ? { isInRoom, holdsCamera: holdsCamera(), ...monsterState(room.simulation), besideBeing: hostBesideBeing(), atDoor: atHostsDoor() } : null,
        giants: giants.each.map((giant, index) => ({ metres: Number(distanceBetween(giant.middle(), walker.position).toFixed(1)), awake: giant.isAwake(), travelled: Number(giant.travelled().toFixed(1)), levels: shownGiants.shown(0, 1)[index]!.levels.map(({ level }) => level) })),
        littleGiant: { isFriend: littleGiant.isFriend(), isHome: littleGiant.isHome(), presence: littleGiant.presence(), at: littleGiant.at(), meeting: meetings.now()?.secondsIn ?? null },
        nightwings: nightwings.flocks().map((flock) => ({ isFrightened: flock.isFrightened(), metres: Number(distanceBetween(flock.middle(), walker.position).toFixed(1)) })),
        creatures: simulation.creatures().map((creature) => ({ mood: creature.mind.chore ?? creature.mind.mood, metres: Number(distanceBetween(headOf(creature), walker.position).toFixed(1)) })),
      };
    },
  });
  const crossing = opensBySun && !opensAtStairs && !life ? crossingAhead() : null;
  if (opensBySun) await built('trees around the being', forest.plantAround(crossing?.direction ?? start, FOREST.onArrivalMetres));
  lay(forest.plantAll(crossing?.direction ?? start), 'now').catch(failed);
  await built('bosco', woods.growthWanted(crossing?.direction ?? start) ?? atOnce(() => undefined));
  if (isFrozen) {
    await meshing;
    await marking('caves', awaited);
    await marking('shaders', compiled(gpu.device));
    reached('ready');
    if (isFilmed) scene = meet(destinationOf(crossing), () => true);
    else if (life) await goOnWith(life);
    else {
      camera.snap();
      enterWorld();
    }
    showWorld();
    reached('open');
    return;
  }
  let isWhole = false;
  let isMeshed = false;
  meshing.then(() => {
    isMeshed = true;
  }).catch(failed);
  Promise.all([meshing, marking('caves', awaited), marking('shaders', compiled(gpu.device))]).then(() => {
    isWhole = true;
    reached('ready');
  }).catch(failed);
  const isNearWhole = (): boolean => isWhole || (isMeshed && passPlaces.isNearHeld(startsAt, renderer.hasArrived));
  const hasEveryPassArrived = (): boolean => [...FOUNDATION, ...(meetsTheWendigo ? COMES_FIRST : [])].every(renderer.hasArrived);
  isEverythingReady = () => isNearWhole() && room.isInhabited() && hasEveryPassArrived();
  const canOpen = (): boolean => (life ? isEverythingReady() : storyteller.hasEnded() && roomScene.isBeingSteered() && hasEveryPassArrived());
  let isNearMarked = false;
  while (!signal.aborted && !canOpen()) {
    if (!isNearMarked && isNearWhole()) {
      isNearMarked = true;
      reached('near');
    }
    await nextFrame();
  }
  if (signal.aborted) return;
  reached('open');
  if (life) {
    await goOnWith(life);
    return;
  }
  if (!meetsTheWendigo) {
    openAtOnce(crossing);
    return;
  }
  scene = meet(destinationOf(crossing), () => isWhole);
  drawWorld = draw;
}

const losses = createCardLosses();

function play(kept?: Life): void {
  const playing = new AbortController();
  const keep = lifeKeepOf(new URLSearchParams(location.search));
  let life: Life | undefined;
  const restart = (): void => {
    playing.abort();
    keep.forget();
    play();
  };
  const loseCard = (left: Life | undefined, reason: string): void => {
    playing.abort();
    losses.note();
    if (losses.areTooMany()) {
      showFailure(`Le carta graphic se ha perdite: ${reason}`);
      return;
    }
    const held = lifeFrom(structuredClone(left)) ?? keep.read() ?? kept;
    if (held) tellStoryAgain();
    document.body.dataset.state = 'loading';
    void cardIsBack(cardAnswers, nextFrame).then((isBack) => (isBack ? play(held) : showFailure(`Le carta graphic se ha perdite: ${reason}`)));
  };
  document.body.dataset.state = 'loading';
  begin({ signal: playing.signal, keep, comeBack: () => (life = kept ?? keep.read()), restart, losses, loseCard }).catch(async (error: unknown) => {
    await nextFrame();
    if (playing.signal.aborted) return;
    if (life) restart();
    else showFailure(reasonOf(error));
  });
}

play();
