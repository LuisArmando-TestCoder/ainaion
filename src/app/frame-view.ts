import { pose, type Point, type Segment } from '../engine/anim/gait.ts';
import type { FrameView } from '../engine/gpu/renderer.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../engine/math/mat4.ts';
import type { Simulation } from '../engine/physics/simulation.ts';
import { FOOTPRINT } from '../engine/world/terrain-params.ts';
import type { CameraPose } from './follow-camera.ts';

const FIELD_OF_VIEW = 0.9;
const NEAR = 0.05;
const FIGURE_HEIGHT = 1.7;
const SUN_INTENSITY = 2.3;

function toWorld(point: Point, origin: Point, heading: number): Point {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return [origin[0] + point[0] * c + point[2] * s, origin[1] + point[1], origin[2] - point[0] * s + point[2] * c];
}

function figureSegments(simulation: Simulation): Segment[] {
  const walker = simulation.walker();
  const origin: Point = [walker.x, walker.y, walker.z];
  return pose(walker.phase, walker.speed).map((segment) => ({
    from: toWorld(segment.from, origin, walker.heading),
    to: toWorld(segment.to, origin, walker.heading),
    radius: segment.radius,
  }));
}

export function buildFrameView(simulation: Simulation, camera: CameraPose, aspect: number, footprints: Float32Array): FrameView {
  const walker = simulation.walker();
  const sun = simulation.sun();
  const flat = Math.hypot(sun[0], sun[2]) || 1;
  const view = lookAt(camera.eye, camera.target, [0, 1, 0]);
  const projection = perspectiveReversedInfinite(FIELD_OF_VIEW, aspect, NEAR);
  const footprintCount = Math.min(simulation.footprints.pack(simulation.seconds(), footprints), FOOTPRINT.capacity);
  return {
    viewProjection: multiply(projection, view),
    camera: camera.eye,
    seconds: simulation.seconds(),
    sun,
    sunIntensity: SUN_INTENSITY,
    walker: [walker.x, walker.y, walker.z],
    walkerLight: simulation.walkerLight(),
    walkerShadow: [-sun[0] / flat, -sun[2] / flat, Math.min((FIGURE_HEIGHT * flat) / Math.max(sun[1], 0.05), 25)],
    figure: figureSegments(simulation),
    footprints,
    footprintCount,
  };
}
