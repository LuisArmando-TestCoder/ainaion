/** @central A hand on the shoulder for narrow ways. On a carved stair, and between the fences of a coloured range, a being who is walking along the way is turned with every bend of it instead of being stopped by its wall. Whoever turns squarely toward the wall or the fence is left alone. WAY_KEEPING holds how close to an edge that begins. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { CARVED_STAIR, climbedAt, FENCE, PLANET, type Rock, SIERRA_TRAIL, type SierraTrail, stairMiddle, treadHeight } from '../engine/world/index.ts';

export const WAY_KEEPING = { feeler: 0.5, gain: 1.6, stairSquarely: 0.18, trailSquarely: 0.25, trailRoom: 0.6, trailAhead: 2, stairEnds: 0.955, reachesUp: 1.6 } as const;

interface Way {
  readonly along: Vec3;
  readonly outward: Vec3;
  readonly across: number;
  readonly room: number;
  readonly squarely: number;
  readonly onward?: (sense: number) => Vec3;
}

export interface WayKeeper {
  readonly bent: (wanted: Vec3, position: Vec3) => Vec3;
}

const K = WAY_KEEPING;

function stairUnder(temples: readonly Rock[], position: Vec3): Way | undefined {
  for (const { foot, up, ahead, aside, reach } of temples) {
    const from = sub(position, foot);
    const height = dot(from, up);
    const flat = tangentPart(from, up);
    const out = length(flat);
    if (height < -K.reachesUp || height > CARVED_STAIR.tall + K.reachesUp || out > reach || out < 1) continue;
    const share = climbedAt(Math.atan2(dot(flat, aside), dot(flat, ahead)));
    if (share > K.stairEnds || Math.abs(height - treadHeight(share)) > K.reachesUp) continue;
    const room = (CARVED_STAIR.wide - CARVED_STAIR.parapet) / 2;
    const across = out - stairMiddle(share);
    if (Math.abs(across) > room + 0.2) continue;
    const outward = scale(flat, 1 / out);
    return { along: cross(outward, up), outward, across, room: room - K.feeler, squarely: K.stairSquarely };
  }
  return undefined;
}

function trailUnder({ sierra, path: { points } }: SierraTrail, up: Vec3): Way | undefined {
  if (dot(sierra.up, up) < Math.cos(SIERRA_TRAIL.startsAt / PLANET.radius)) return undefined;
  const closest = points.reduce((best, point, index) => (dot(point, up) > dot(points[best]!, up) ? index : best), 0);
  if (closest === 0 || closest === points.length - 1) return undefined;
  const along = normalize(tangentPart(sub(points[closest + 1]!, points[closest - 1]!), up));
  const outward = cross(along, up);
  const across = dot(sub(up, points[closest]!), outward) * PLANET.radius;
  const onward = (sense: number): Vec3 => normalize(tangentPart(sub(points[Math.max(0, Math.min(points.length - 1, closest + sense * K.trailAhead))]!, up), up));
  return Math.abs(across) > FENCE.aside ? undefined : { along, outward, across, room: K.trailRoom, squarely: K.trailSquarely, onward };
}

export function createWayKeeper(rocks: readonly Rock[], trails: readonly SierraTrail[]): WayKeeper {
  const temples = rocks.filter(({ kind }) => kind === 'temple');
  const onTrail = (up: Vec3): Way | undefined => {
    for (const trail of trails) {
      const way = trailUnder(trail, up);
      if (way) return way;
    }
    return undefined;
  };
  return {
    bent: (wanted, position) => {
      const way = stairUnder(temples, position) ?? onTrail(normalize(position));
      if (!way) return wanted;
      const [forth, aside] = [dot(wanted, way.along), dot(wanted, way.outward)];
      if (Math.abs(forth) < way.squarely) return wanted;
      const held = Math.max(-(way.room + way.across) * K.gain, Math.min((way.room - way.across) * K.gain, aside));
      if (held === aside) return wanted;
      return way.onward?.(Math.sign(forth)) ?? normalize(add(scale(way.along, forth), scale(way.outward, held)));
    },
  };
}

export function turnedFrom(wanted: Vec3, bent: Vec3, up: Vec3): (direction: Vec3) => Vec3 {
  const [along, across] = [dot(wanted, bent), dot(cross(up, wanted), bent)];
  return (direction) => normalize(add(scale(direction, along), scale(cross(up, direction), across)));
}
