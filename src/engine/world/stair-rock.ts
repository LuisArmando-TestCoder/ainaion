/** @central The rock that carries a temple: one tall pillar with a single long stairway cut round it, from the ground to a level top. This file holds the stairway as numbers, so the rock's own table, the drawn steps, the feet and the hand that keeps a climber on the way all read the same stair. Everything is in metres around the pillar's axis, and `turn` runs from 0 where the stair leaves the ground to CARVED_STAIR.turn at the top. */
import type { Vec3 } from '../math/vec3.ts';
import { gradientNoise3, hash3, smoothstep } from './noise.ts';
import { FULL_TURN, turned } from './turns.ts';

export const CARVED_STAIR = {
  tall: 31,
  turn: 0.9 * FULL_TURN,
  climbs: 0.945,
  outerFoot: 12.2,
  outerTop: 10.1,
  wide: 2.7,
  parapet: 0.36,
  parapetTall: 0.86,
  rise: 0.21,
  openFrom: 0.9,
  endWall: 0.988,
  talus: 2.4,
  talusTall: 5,
  flares: 0.2,
  rough: 0.55,
  bedded: 0.4,
  bitten: 0.8,
} as const;

const S = CARVED_STAIR;
const LOWER = 15;
const UPPER = 20;
export const STAIR_RINGS = LOWER + 4 + UPPER + 4;

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
export const climbedAt = (angle: number): number => turned(angle) / S.turn;
export const stairHeight = (share: number): number => (share > 1 ? 0 : S.tall * Math.min(1, share / S.climbs));
export const stairOuter = (share: number): number => mix(S.outerFoot, S.outerTop, Math.min(1, share));
export const stairInner = (share: number): number => stairOuter(share > 1 ? 0 : share) - S.wide;
export const stairMiddle = (share: number): number => stairOuter(share) - (S.wide + S.parapet) / 2;
export const treadHeight = (share: number): number => Math.min(S.tall, Math.ceil(stairHeight(share) / S.rise - 1e-6) * S.rise);

export function treadAt(ahead: number, aside: number, spreads = 0): number {
  const share = climbedAt(Math.atan2(aside, ahead));
  if (share > 1) return -Infinity;
  const away = Math.sqrt(ahead * ahead + aside * aside) * (1 + stairHeight(share) * spreads);
  return away > stairInner(share) - 0.05 && away < stairOuter(share) - S.parapet ? treadHeight(share) : -Infinity;
}

export function stairRockSweep(salt: number): { readonly sweep: (ringShare: number, angle: number) => readonly [out: number, rise: number]; readonly rings: number } {
  const lean = hash3(salt, 3, 0, 210) & 0xff;
  const around = (angle: number, across: number, up: number, layer: number): number => 0.5 + 0.8 * gradientNoise3(Math.cos(angle) * across, up + lean, Math.sin(angle) * across, salt + layer);
  const roughAt = (angle: number, height: number): number => S.rough * around(angle, 3.2, height * 0.16, 0) + S.bedded * around(angle, 1.1, height * 0.9, 1) + 0.3 * around(angle, 8, height * 0.1, 2);
  const lipAt = (angle: number, layer: number): number => S.parapetTall * (0.84 + 0.3 * (around(angle, 9, 0, layer) - 0.5));
  const sweep = (ringShare: number, angle: number): readonly [number, number] => {
    const ring = Math.round(ringShare * (STAIR_RINGS - 1));
    const share = climbedAt(angle);
    const [height, outer, inner] = [stairHeight(share), stairOuter(share > 1 ? 0 : share), stairInner(share)];
    const lip = share > 1 ? 0 : lipAt(angle, 4) * smoothstep(0.02, 0.06, share);
    const strip = share > S.endWall && share <= 1 ? height + S.parapetTall : height;
    const rim = inner - 0.25 * around(angle, 2.4, 9, 3);
    const rimLip = S.tall + (share > S.openFrom && share <= 1 ? 0 : lipAt(angle, 5));
    if (ring < LOWER) {
      const at = (height + lip) * (ring / LOWER);
      const settles = smoothstep(0, 1.6, height - at);
      const talus = S.talus * Math.max(0, 1 - at / S.talusTall) ** 2 * smoothstep(5, 11, height) + S.flares * (1 - smoothstep(0, 1, at)) * smoothstep(1, 2.5, height);
      return [outer + (roughAt(angle, at) + talus) * settles, at];
    }
    if (ring === LOWER) return [outer, height + lip];
    if (ring === LOWER + 1) return [outer - S.parapet, height + lip];
    if (ring === LOWER + 2) return [outer - S.parapet - 0.02, strip];
    if (ring === LOWER + 3) return [inner + 0.02, strip];
    if (ring < LOWER + 4 + UPPER) {
      const up = (ring - LOWER - 4) / UPPER;
      const at = mix(strip, rimLip, up);
      const settles = smoothstep(0, 0.12, up) * smoothstep(1, 0.86, up) * smoothstep(0.5, 4, S.tall - height);
      return [mix(inner, rim, up) - S.bitten * roughAt(angle, at) * settles, at];
    }
    const top = ring - LOWER - 4 - UPPER;
    if (top === 0) return [rim, rimLip];
    if (top === 1) return [rim - S.parapet, rimLip];
    return top === 2 ? [rim - S.parapet - 0.02, S.tall] : [0, S.tall];
  };
  return { sweep, rings: STAIR_RINGS };
}

export function onStair(share: number, across: number): Vec3 {
  const [angle, out] = [share * S.turn, stairMiddle(share) + across];
  return [Math.cos(angle) * out, treadHeight(share), Math.sin(angle) * out];
}
