/** @central Builds the plain picture of one frame from the simulation: camera lens, body, sky and wind. Portal rules are added afterwards by portal-views.ts. */
import { type BodyPose, boneDualQuaternions, capsulesOf } from '../engine/body/index.ts';
import { CAPSULE_FLOATS, type CastingBody, type DugView, type FrameView, MOST_CAPSULES, packCapsules } from '../engine/gpu/index.ts';
import { creatureCapsules } from '../engine/life/index.ts';
import { length } from '../engine/math/index.ts';
import { castsShadow, monsterShown, type Simulation } from '../engine/physics/index.ts';
import { MOON, moonPosition, OPEN_SPACE, type Portal, type SandBed, TERRAIN } from '../engine/world/index.ts';
import { lensOf, withPortals, type Gateways, type Shot } from './portal-views.ts';
import type { CameraPose } from './follow-camera.ts';

const SUN_INTENSITY = 5.5;
const CLOUD_COVERAGE = 0.6;
const CLOUD_DRIFT = 0.0012;
const capsules = new Float32Array(MOST_CAPSULES * CAPSULE_FLOATS);

function shadowCasters(body: BodyPose): CastingBody {
  return capsulesOf(body).map(({ from, to, radiusFrom, radiusTo }) => ({ from, to, fromRadius: radiusFrom, toRadius: radiusTo }));
}

export interface SandShown {
  readonly pressing: Float32Array;
  readonly beds: readonly SandBed[];
  readonly pressed: number;
}

export function buildFrameView(simulation: Simulation, shot: Shot, sand: SandShown, ripples: Float32Array, gateways: Gateways, dug: DugView): FrameView {
  const { camera, body, aspect } = shot;
  const view = mainView(simulation, camera, body, aspect, sand, ripples, shot.detail, gateways.arches);
  return withPortals({ ...view, dug }, shot, gateways);
}

function mainView(simulation: Simulation, camera: CameraPose, body: BodyPose, aspect: number, sand: SandShown, ripples: Float32Array, detail: number, portals: readonly Portal[]): Omit<FrameView, 'dug'> {
  const seconds = simulation.seconds();
  const { viewProjection, inverseViewProjection } = lensOf(camera, aspect);
  const animals = simulation.creatures().map(creatureCapsules);
  const monster = monsterShown(simulation.monster());
  const creatureCapsuleCount = packCapsules([...animals, ...monster].flat(), capsules);
  return {
    viewProjection,
    inverseViewProjection,
    detail,
    casting: [shadowCasters(body), ...animals, ...monster.map((body) => body.filter(castsShadow)).filter((body) => body.length > 0)],
    clip: OPEN_SPACE,
    centre: simulation.walker().position,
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
