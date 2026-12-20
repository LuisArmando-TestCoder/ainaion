import { pose, type Point, type Segment } from '../engine/anim/gait.ts';
import type { FrameView } from '../engine/gpu/renderer.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite } from '../engine/math/mat4.ts';
import { add, scale } from '../engine/math/vec3.ts';
import type { Simulation } from '../engine/physics/simulation.ts';
import { rightOf, upOf } from '../engine/physics/walker.ts';
import { MOON, moonPosition } from '../engine/world/sky.ts';
import { TERRAIN } from '../engine/world/terrain-params.ts';
import type { CameraPose } from './follow-camera.ts';

const FIELD_OF_VIEW = 0.9;
const NEAR = 0.05;
const SUN_INTENSITY = 5.5;
const CLOUD_COVERAGE = 0.6;
const CLOUD_DRIFT = 0.0012;

function figureSegments(simulation: Simulation): Segment[] {
  const walker = simulation.walker();
  const up = upOf(walker);
  const right = rightOf(walker);
  const toWorld = (point: Point): Point => add(add(add(walker.position, scale(right, point[0])), scale(up, point[1] - 0.03)), scale(walker.forward, point[2]));
  return pose(walker.phase, walker.speed).map((segment) => ({ from: toWorld(segment.from), to: toWorld(segment.to), radius: segment.radius }));
}

export function buildFrameView(simulation: Simulation, camera: CameraPose, aspect: number, footprints: Float32Array): FrameView {
  const seconds = simulation.seconds();
  const view = lookAt(camera.eye, camera.target, camera.up);
  const viewProjection = multiply(perspectiveReversedInfinite(FIELD_OF_VIEW, aspect, NEAR), view);
  footprints.fill(0);
  const footprintCount = simulation.footprints.pack(seconds, footprints);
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
    figure: figureSegments(simulation),
    footprints,
    footprintCount,
  };
}
