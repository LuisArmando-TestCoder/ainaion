/** @central A hand on the shoulder for narrow ways. Between the fences of a coloured range, a being who is walking along the way is turned with every bend of it instead of being stopped by its wall. Whoever turns squarely toward the wall or the fence is left alone. WAY_KEEPING holds how close to an edge that begins. */
import { add, cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { FENCE, PLANET, SIERRA_TRAIL, type SierraTrail } from '../engine/world/index.ts';

export const WAY_KEEPING = { gain: 1.6, trailSquarely: 0.25, trailRoom: 0.6, trailAhead: 2 } as const;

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

export function createWayKeeper(trails: readonly SierraTrail[]): WayKeeper {
  const onTrail = (up: Vec3): Way | undefined => {
    for (const trail of trails) {
      const way = trailUnder(trail, up);
      if (way) return way;
    }
    return undefined;
  };
  return {
    bent: (wanted, position) => {
      const way = onTrail(normalize(position));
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
