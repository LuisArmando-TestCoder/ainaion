/** @central What the shutter saw of each ship: its place on screen, its reach there, its trail and the way it moved while the shutter was open. From these come the part of the picture that holds ships, or nothing when none is in view. */
import { SHIP_FLOATS } from '../life/ship-flock.ts';
import { TRAIL_FLOATS, TRAIL_LIGHT } from '../life/ship-trail.ts';
import type { Mat4 } from '../math/mat4.ts';
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { SHIP_REACH } from '../world/ship.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { SHIP_LOOK } from './shaders/ship.wgsl.ts';

export const MOTION_FLOATS = 8;
const NEAREST = 0.5;
const FLOATS_PER_SAMPLE = TRAIL_FLOATS / TRAIL_LIGHT.samples;
const EVERYWHERE: ScreenRegion = { left: 0, right: 1, top: 0, bottom: 1 };

interface Seen {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
  readonly away: number;
}

function seen(m: Mat4, [x, y, z]: Vec3): Seen {
  const row = (index: number): number => m[index]! * x + m[4 + index]! * y + m[8 + index]! * z + m[12 + index]!;
  const away = row(3);
  return { x: row(0) / away, y: row(1) / away, depth: row(2) / away, away };
}

const lengthOfRow = (m: Mat4, row: number): number => Math.hypot(m[row]!, m[4 + row]!, m[8 + row]!);

interface ShipsSeen {
  readonly viewProjection: Mat4;
  readonly ships: Float32Array;
  readonly shipTrails: Float32Array;
  readonly shipCount: number;
}

export function packMotion({ viewProjection, ships, shipTrails, shipCount }: ShipsSeen, target: Float32Array): ScreenRegion | null {
  const [wide, tall] = [lengthOfRow(viewProjection, 0), lengthOfRow(viewProjection, 1)];
  let isPassing = false;
  let [left, right, top, bottom] = [1, 0, 1, 0];
  for (let index = 0; index < shipCount; index++) {
    const pose = ships.subarray(index * SHIP_FLOATS, (index + 1) * SHIP_FLOATS);
    const vector = (from: number): Vec3 => [pose[from]!, pose[from + 1]!, pose[from + 2]!];
    const [nose, at, velocity] = [vector(8), vector(12), vector(16)];
    const size = Math.hypot(...nose);
    const now = seen(viewProjection, at);
    const inFront = now.away > NEAREST;
    const before = seen(viewProjection, add(at, scale(velocity, -SHIP_LOOK.shutterSeconds)));
    const moved = inFront && before.away > NEAREST ? [now.x - before.x, now.y - before.y] : [0, 0];
    target.set([now.x, now.y, inFront ? now.depth : -1, (SHIP_REACH * size * tall) / Math.max(now.away, NEAREST), moved[0]!, moved[1]!, 0, 0], index * MOTION_FLOATS);
    const trail = Array.from({ length: TRAIL_LIGHT.samples }, (_, sample): Vec3 => {
      const from = index * TRAIL_FLOATS + sample * FLOATS_PER_SAMPLE;
      return [shipTrails[from]!, shipTrails[from + 1]!, shipTrails[from + 2]!];
    });
    const ends = [now, ...trail.map((passed) => seen(viewProjection, passed))];
    const ahead = ends.filter(({ away }) => away > NEAREST);
    isPassing ||= ahead.length > 0 && ahead.length < ends.length;
    for (const end of ahead) {
      const [halfWide, halfTall] = [(SHIP_REACH * size * wide) / end.away + Math.abs(moved[0]!), (SHIP_REACH * size * tall) / end.away + Math.abs(moved[1]!)];
      left = Math.min(left, (end.x - halfWide) * 0.5 + 0.5);
      right = Math.max(right, (end.x + halfWide) * 0.5 + 0.5);
      top = Math.min(top, 0.5 - (end.y + halfTall) * 0.5);
      bottom = Math.max(bottom, 0.5 - (end.y - halfTall) * 0.5);
    }
  }
  if (isPassing) return EVERYWHERE;
  const region = { left: Math.max(0, left), right: Math.min(1, right), top: Math.max(0, top), bottom: Math.min(1, bottom) };
  return region.left < region.right && region.top < region.bottom ? region : null;
}
