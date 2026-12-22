import type { BodyPose } from '../engine/body/anatomy.ts';
import { boneDualQuaternions } from '../engine/body/skinning.ts';
import { CAPSULE_FLOATS, MOST_CAPSULES, packCapsules } from '../engine/gpu/creature-pass.ts';
import type { FrameView } from '../engine/gpu/renderer.ts';
import { creatureCapsules } from '../engine/life/creature-shape.ts';
import { length } from '../engine/math/vec3.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite } from '../engine/math/mat4.ts';
import type { Simulation } from '../engine/physics/simulation.ts';
import { MOON, moonPosition } from '../engine/world/sky.ts';
import { TERRAIN } from '../engine/world/terrain-params.ts';
import type { CameraPose } from './follow-camera.ts';

const NEAR = 0.05;
const SUN_INTENSITY = 5.5;
const CLOUD_COVERAGE = 0.6;
const CLOUD_DRIFT = 0.0012;
const capsules = new Float32Array(MOST_CAPSULES * CAPSULE_FLOATS);

export function buildFrameView(simulation: Simulation, camera: CameraPose, body: BodyPose, aspect: number, sand: Float32Array, ripples: Float32Array): Omit<FrameView, 'detail'> {
  const seconds = simulation.seconds();
  const view = lookAt(camera.eye, camera.target, camera.up);
  const viewProjection = multiply(perspectiveReversedInfinite(camera.fieldOfView, aspect, NEAR), view);
  const creatureCapsuleCount = packCapsules(simulation.creatures().flatMap(creatureCapsules), capsules);
  return {
    viewProjection,
    inverseViewProjection: invert(viewProjection),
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
    sand,
    wind: simulation.wind.cells(),
    windAnchor: simulation.wind.anchor(),
    windAloft: length(simulation.wind.aloft()),
    ripples,
    rippleCount: simulation.ripples.pack(seconds, ripples),
    creatureCapsules: capsules,
    creatureCapsuleCount,
  };
}
