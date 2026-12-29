/** @central The cracks a hard landing opens in the ground. Above a certain shock they run out from the place he struck, each a chain of short furrows that bends at random, narrows and dies away, and they are pressed into the same bed as prints and trails, so loose ground slumps back over them by itself. */
import { add, anyPerpendicular, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { createRng } from '../rng/rng.ts';
import type { Furrow } from './sand-feed.ts';
import type { Touchdown } from './touchdowns.ts';
import { sharesIn, type GroundKind } from '../world/ground-kind.ts';

export const CRACKS = {
  fromShock: 0.12,
  fullShock: 0.4,
  rays: 8,
  pieces: 4,
  startsAt: 0.16,
  metres: [1.2, 3],
  bends: 0.75,
  width: 0.05,
  depth: [0.06, 0.09],
  gapes: [0.8, 1],
  rim: 0.35,
  opens: { sand: 0.6, snow: 0.95, grass: 0.8, gravel: 0.8, rock: 1, wood: 0 } satisfies Record<GroundKind, number>,
} as const;

const between = ([least, most]: readonly [number, number], share: number): number => least + (most - least) * share;

export function cracksOf({ at, shock, ground, since }: Touchdown): readonly Furrow[] {
  const { fromShock, fullShock, rays, pieces, startsAt, metres, bends, width, depth, gapes, rim, opens } = CRACKS;
  const yields = sharesIn(ground).reduce((sum, [kind, share]) => sum + share * opens[kind], 0);
  if (shock < fromShock || yields === 0) return [];
  const force = Math.min(1, (shock - fromShock) / (fullShock - fromShock));
  const deepest = between(depth, force) * yields;
  const open = between(gapes, force) * yields;
  const chance = createRng(Math.floor(since * 1000));
  const up = normalize(at);
  const east = anyPerpendicular(up);
  const north = cross(up, east);
  return Array.from({ length: rays }, (_, ray) => ray).flatMap((ray) => {
    const reach = (between(metres, force) * (0.6 + 0.4 * chance())) / pieces;
    let heading = ((ray + 0.7 * chance()) / rays) * 2 * Math.PI;
    let end: Vec3 = add(at, scale(add(scale(east, Math.cos(heading)), scale(north, Math.sin(heading))), startsAt));
    return Array.from({ length: pieces }, (_, piece): Furrow => {
      heading += (chance() - 0.5) * 2 * bends;
      const start = end;
      end = add(start, scale(add(scale(east, Math.cos(heading)), scale(north, Math.sin(heading))), reach));
      return { start, end, plough: { width, depth: deepest * (1 - (piece + 1) / pieces) }, rim, startDepth: deepest * (1 - piece / pieces), gapes: [open * (1 - piece / pieces), open * (1 - (piece + 1) / pieces)] };
    });
  });
}
