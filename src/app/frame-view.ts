/** @central Builds the plain picture of one frame from the simulation: camera lens, body, cape, sky and wind. Portal rules are added afterwards by portal-views.ts. */
import { type BodyPose, boneDualQuaternions, capsulesOf, CAPE_POINTS, CAPE_VERTEX_FLOATS, CAPE_VERTICES, packCape } from '../engine/body/index.ts';
import { CAPSULE_FLOATS, type CastingBody, type DugView, type FrameView, MOST_CAPSULES, packCapsules } from '../engine/gpu/index.ts';
import { SKIRT_NODES, SKIRT_NODE_FLOATS } from '../engine/body/index.ts';
import { creatureCapsules } from '../engine/life/index.ts';
import { length, mix } from '../engine/math/index.ts';
import { type Simulation } from '../engine/physics/index.ts';
import { MOON, moonPosition, OPEN_SPACE, type Portal, type SandBed, TERRAIN } from '../engine/world/index.ts';
import { lensOf, withPortals, type Gateways, type Shot } from './portal-views.ts';
import type { CameraPose } from './follow-camera.ts';

const SUN_INTENSITY = 5.5;
const CLOUD_COVERAGE = 0.6;
const CLOUD_DRIFT = 0.0012;
const capsules = new Float32Array(MOST_CAPSULES * CAPSULE_FLOATS);
const capeShown = new Float32Array(CAPE_POINTS * 3);
const capeVertices = new Float32Array(CAPE_VERTICES * CAPE_VERTEX_FLOATS);

const skirtShown = new Float32Array(SKIRT_NODES * SKIRT_NODE_FLOATS);

function skirtBetween(simulation: Simulation, blend: number): Float32Array {
  const before = simulation.skirt.before();
  const now = simulation.skirt.drift();
  for (let i = 0; i < skirtShown.length; i++) skirtShown[i] = before[i]! + (now[i]! - before[i]!) * blend;
  return skirtShown;
}

function capeBetween(simulation: Simulation, blend: number): Float32Array {
  const before = simulation.cape.before();
  const now = simulation.cape.positions();
  for (let i = 0; i < capeShown.length; i++) capeShown[i] = before[i]! + (now[i]! - before[i]!) * blend;
  return packCape(capeShown, capeVertices);
}

const COAT_SHADOW = { hem: 0.45, waist: 0.17, flare: 0.27 };

function shadowCasters(body: BodyPose, wearsCoat: boolean): CastingBody {
  const limbs = capsulesOf(body).map(({ from, to, radiusFrom, radiusTo }) => ({ from, to, fromRadius: radiusFrom, toRadius: radiusTo }));
  const knees = mix(body.kneeL, body.kneeR, 0.5);
  const coat = { from: body.chest, to: mix(knees, mix(body.ankleL, body.ankleR, 0.5), COAT_SHADOW.hem), fromRadius: COAT_SHADOW.waist, toRadius: COAT_SHADOW.flare };
  return wearsCoat ? [...limbs, coat] : limbs;
}

export interface SandShown {
  readonly pressing: Float32Array;
  readonly beds: readonly SandBed[];
  readonly pressed: number;
}

export function buildFrameView(simulation: Simulation, shot: Shot, sand: SandShown, ripples: Float32Array, gateways: Gateways, dug: DugView): FrameView {
  const { camera, body, aspect, blend } = shot;
  const view = mainView(simulation, camera, body, aspect, sand, ripples, blend, shot.detail, shot.wearsCoat, gateways.pair ? [gateways.pair.near, gateways.pair.far] : []);
  return withPortals({ ...view, dug }, shot, gateways);
}

function mainView(simulation: Simulation, camera: CameraPose, body: BodyPose, aspect: number, sand: SandShown, ripples: Float32Array, blend: number, detail: number, wearsCoat: boolean, portals: readonly Portal[]): Omit<FrameView, 'dug'> {
  const seconds = simulation.seconds();
  const { viewProjection, inverseViewProjection } = lensOf(camera, aspect);
  const animals = simulation.creatures().map(creatureCapsules);
  const creatureCapsuleCount = packCapsules(animals.flat(), capsules);
  return {
    viewProjection,
    inverseViewProjection,
    detail,
    casting: [shadowCasters(body, wearsCoat), ...animals],
    wearsCoat,
    clip: OPEN_SPACE,
    grass: simulation.walker().position,
    figure: undefined,
    portals,
    window: undefined,
    camera: camera.eye,
    seconds,
    sun: simulation.sun(),
    sunIntensity: SUN_INTENSITY,
    walker: simulation.walker().position,
    moon: moonPosition(seconds),
    moonRadius: MOON.radius,
    cloudDrift: [TERRAIN.windX * seconds * CLOUD_DRIFT, TERRAIN.windY * seconds * CLOUD_DRIFT, TERRAIN.windZ * seconds * CLOUD_DRIFT],
    cloudCoverage: CLOUD_COVERAGE,
    cape: capeBetween(simulation, blend),
    skirtDrift: skirtBetween(simulation, blend),
    figureBones: boneDualQuaternions(body, simulation.headTurn(), simulation.chestSwell()),
    sand: sand.pressing,
    sandBeds: sand.beds,
    sandBedPressed: sand.pressed,
    wind: simulation.wind.cells(),
    windAnchor: simulation.wind.anchor(),
    windAloft: length(simulation.wind.aloft()),
    ripples,
    rippleCount: simulation.ripples.pack(seconds, ripples),
    creatureCapsules: capsules,
    creatureCapsuleCount,
  };
}
