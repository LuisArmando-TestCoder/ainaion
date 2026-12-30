/** @central People are solid to each other. This one rule says how far somebody has to give way to those who stand too near, along the ground and never up or down. The browser follows it at once, so nobody waits for an answer, and the relay follows it too and has the last word. Two on the very same spot part to different sides, by the order of their seats. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';

export const STANDING_APART = { metres: 0.6, sameHeight: 1.2, leans: 0.05 } as const;

export const NO_PUSH: Vec3 = [0, 0, 0];

export interface Standing {
  readonly seat: number;
  readonly at: Vec3;
}

export interface Facing extends Standing {
  readonly forward: Vec3;
}

export function pushApart({ seat, at, forward }: Facing, others: readonly Standing[]): Vec3 {
  const { metres, sameHeight, leans } = STANDING_APART;
  const up = normalize(at);
  return others.reduce<Vec3>((push, other) => {
    const away = sub(at, other.at);
    const along = tangentPart(away, up);
    const tooNear = metres - length(along);
    if (tooNear <= 0 || Math.abs(dot(away, up)) > sameHeight) return push;
    const aside = scale(cross(forward, up), seat < other.seat ? leans : -leans);
    return add(push, scale(normalize(add(along, aside)), tooNear));
  }, NO_PUSH);
}
