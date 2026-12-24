/** @central Finds where to stand to see a canyon's stairs whole: some way out from their foot, on open ground, with the rock ahead. The stairs that wind farthest round come first, and each call for the next moves on to another rock. STAIRS_VIEW holds how far out that is. */
import { add, cross, dot, normalize, scale, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { DAY_SECONDS, PLANET, type StairFoot, sunDirection } from '../engine/world/index.ts';

export const STAIRS_VIEW = {
  metres: 15,
  level: 2.4,
  lookUp: 0.4,
  turns: [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4],
  opensAtSun: 0.62,
} as const;

export interface StairsView {
  readonly at: Vec3;
  readonly toward: Vec3;
}

type RadiusAt = (direction: Vec3) => number;

function viewOf(foot: StairFoot, radiusAt: RadiusAt, seaRadius: number): StairsView {
  const level = radiusAt(foot.at);
  const away = normalize(tangentPart(add(foot.at, scale(foot.rock, -1)), foot.at));
  const aside = cross(foot.at, away);
  const from = (turn: number, metres: number): Vec3 => normalize(add(scale(foot.at, PLANET.radius), add(scale(away, Math.cos(turn) * metres), scale(aside, Math.sin(turn) * metres))));
  const isOpen = (turn: number): boolean => [0.35, 0.6, 0.8, 1, 1.4].every((share) => {
    const radius = radiusAt(from(turn, share * STAIRS_VIEW.metres));
    return Math.abs(radius - level) < STAIRS_VIEW.level && radius > seaRadius;
  });
  const turn = STAIRS_VIEW.turns.find(isOpen);
  const at = turn === undefined ? foot.at : from(turn, STAIRS_VIEW.metres);
  return { at, toward: normalize(tangentPart(add(foot.rock, scale(at, -1)), at)) };
}

export function stairsViews(feet: readonly StairFoot[], radiusAt: RadiusAt, seaRadius: number): (visit: number) => StairsView | undefined {
  const order = [...feet].sort((a, b) => b.turns - a.turns);
  return (visit) => {
    const foot = order[visit % Math.max(1, order.length)];
    return foot && viewOf(foot, radiusAt, seaRadius);
  };
}

export function secondsToLight(up: Vec3, now: number): number {
  const heightAt = (seconds: number): number => dot(up, sunDirection(now + seconds));
  for (let ahead = 0; ahead < DAY_SECONDS; ahead++) if (heightAt(ahead) >= STAIRS_VIEW.opensAtSun && heightAt(ahead + 1) < STAIRS_VIEW.opensAtSun) return ahead;
  return 0;
}
