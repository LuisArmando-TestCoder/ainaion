/** @central Finds where the caves open on the land: in the foot of a mountain, a walk away from home, where its cliff folds inward and the ground before it is level and empty. The opening stands in that fold, so from afar there is only the mountain. */
import { hurried, type Patient } from '../../math/patience.ts';
import { cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { PLANET } from '../terrain-params.ts';
import type { CaveMouthSite } from './cave-space.ts';

export const CAVE_SITE = {
  nearest: 60,
  farthest: 520,
  widestLeast: 6,
  tallLeast: 20,
  bearings: 40,
  step: 0.3,
  wall: 0.35,
  brow: 6.5,
  browLeansMost: 4.4,
  beside: [0.8, 1.6, 2.3],
  folds: [3.6, 5],
  foldMost: 2,
  before: 0.35,
  approach: [3, 7, 12],
  uneven: 0.24,
  aboveSea: 2,
  costs: { lean: 0.5, uneven: 6, metres: 0.004, tall: -0.04 },
  sill: { aside: 2, out: [-2.6, -1.3, 0, 0.6], above: 0.04 },
} as const;

export interface CaveMountain {
  readonly up: Vec3;
  readonly reach: number;
  readonly top: number;
}

export interface SiteLand {
  readonly radiusAt: (direction: Vec3) => number;
  readonly sea: number;
  readonly mountains: readonly CaveMountain[];
  readonly rockAt: (direction: Vec3) => number;
  readonly isFree: (direction: Vec3, metres: number) => boolean;
}

interface Opening {
  readonly up: Vec3;
  readonly toward: Vec3;
  readonly worth: number;
}

const away = (up: Vec3, along: Vec3, metres: number): Vec3 => {
  const angle = metres / PLANET.radius;
  return normalize([0, 1, 2].map((axis) => up[axis]! * Math.cos(angle) + along[axis]! * Math.sin(angle)) as unknown as Vec3);
};

function bearingsAt(up: Vec3, count: number): readonly Vec3[] {
  const right = normalize(tangentPart(Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], up));
  const ahead = cross(up, right);
  return Array.from({ length: count }, (_, index) => {
    const turn = (index / count) * 2 * Math.PI;
    return [0, 1, 2].map((axis) => right[axis]! * Math.cos(turn) + ahead[axis]! * Math.sin(turn)) as unknown as Vec3;
  });
}

function openingIn({ up: middle, reach }: CaveMountain, out: Vec3, land: SiteLand): Opening | undefined {
  const { step, wall, brow, browLeansMost, beside, folds, foldMost, before, approach, uneven, aboveSea, costs } = CAVE_SITE;
  const side = cross(middle, out);
  const farthest = reach + 2;
  const cliffAt = (aside: number, tall: number): number => {
    for (let metres = farthest; metres > 0; metres -= step) {
      const spot = away(middle, normalize([0, 1, 2].map((axis) => out[axis]! * metres + side[axis]! * aside) as unknown as Vec3), Math.hypot(metres, aside));
      if (land.rockAt(spot) > land.radiusAt(spot) + tall) return metres;
    }
    return 0;
  };
  const face = Math.max(cliffAt(0, wall), ...beside.flatMap((metres) => [cliffAt(metres, wall), cliffAt(-metres, wall)]));
  const lean = face - Math.min(...[0, beside[1], -beside[1]].map((metres) => cliffAt(metres, brow)));
  if (face === 0 || lean > browLeansMost) return undefined;
  const fold = Math.min(foldMost, ...[-1, 1].map((hand) => Math.max(...folds.map((metres) => cliffAt(hand * metres, brow / 2))) - face));
  const up = away(middle, out, face + before);
  const floor = land.radiusAt(up);
  if (floor < land.sea + aboveSea) return undefined;
  const slope = Math.max(...approach.flatMap((metres) => [0, 0.5 * metres, -0.5 * metres].map((aside) => Math.abs(land.radiusAt(away(away(up, out, metres), side, aside)) - floor) / metres)));
  if (slope > uneven || !approach.every((metres) => land.isFree(away(up, out, metres), metres < 4 ? 0 : 2))) return undefined;
  return { up, toward: scale(out, -1), worth: fold - Math.max(0, lean) * costs.lean - slope * costs.uneven };
}

export function* caveSiteNearPatiently(home: Vec3, land: SiteLand): Patient<CaveMouthSite> {
  const start = normalize(home);
  let best: Opening | undefined;
  for (const mountain of land.mountains) {
    const metres = Math.acos(Math.min(1, dot(start, mountain.up))) * PLANET.radius;
    if (metres < CAVE_SITE.nearest || metres > CAVE_SITE.farthest || mountain.reach < CAVE_SITE.widestLeast || mountain.top < CAVE_SITE.tallLeast) continue;
    for (const out of bearingsAt(mountain.up, CAVE_SITE.bearings)) {
      const found = openingIn(mountain, out, land);
      const worth = found ? found.worth - metres * CAVE_SITE.costs.metres - mountain.top * CAVE_SITE.costs.tall : -Infinity;
      if (found && (!best || worth > best.worth)) best = { ...found, worth };
    }
    yield;
  }
  const up = best?.up ?? away(start, bearingsAt(start, 1)[0]!, 2 * CAVE_SITE.nearest);
  const inward = normalize(tangentPart(best?.toward ?? sub(up, start), up));
  const across = cross(up, inward);
  const { aside, out } = CAVE_SITE.sill;
  const sill = [-aside, 0, aside].flatMap((x) => out.map((z) => land.radiusAt(normalize([0, 1, 2].map((axis) => up[axis]! * PLANET.radius + across[axis]! * x + inward[axis]! * z) as unknown as Vec3))));
  return { foot: scale(up, Math.max(...sill) + CAVE_SITE.sill.above), inward };
}

export const caveSiteNear = (home: Vec3, land: SiteLand): CaveMouthSite => hurried(caveSiteNearPatiently(home, land));
