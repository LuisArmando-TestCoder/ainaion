/** @central The air made visible around whoever falls. Motes hang still in the world and the body drops past them: where it comes through they are pushed aside, close round it and shut slowly behind it, so the shape of the body is drawn in the air. Hands and feet pull ribbons of vapour, which lie along the very road each of them took, so a spin winds them into a helix. All of it is worked out from where the body is and how it moves, nothing is remembered, and slow motion and a replay show the same air. AIR_PAST holds every number. */
import type { BodyPose, Joint } from '../body/anatomy.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, length, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Puff } from './plumes.ts';

export const AIR_PAST = {
  motes: { cell: 1.9, reach: 4, seenFrom: 9, full: 48, exposure: 0.008, wide: 0.008, strength: 0.42 },
  parting: { ahead: 0.9, closes: 5, parts: { chest: 0.36, pelvis: 0.3, head: 0.24, kneeL: 0.2, kneeR: 0.2, wristL: 0.16, wristR: 0.16 } },
  ribbons: { from: ['handL', 'handR', 'toeL', 'toeR'], pieces: 16, seconds: 0.085, seenFrom: 16, full: 52, widens: [0.012, 0.09], strength: 0.24, spinAdds: 0.035, most: 0.6 },
} as const;

export interface BodyInAir {
  readonly pose: BodyPose;
  readonly centre: Vec3;
  readonly velocity: Vec3;
  readonly spin: Vec3;
  readonly density: number;
}

const chanceOf = (x: number, y: number, z: number, salt: number): number => {
  const mixed = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + salt * 53.3) * 43758.5453;
  return mixed - Math.floor(mixed);
};

const PARTS = Object.entries(AIR_PAST.parting.parts) as readonly (readonly [Joint, number])[];

export function partedBy(pose: BodyPose, way: Vec3, at: Vec3): Vec3 {
  const { ahead, closes } = AIR_PAST.parting;
  return PARTS.reduce<Vec3>((parted, [joint, wide]) => {
    const from = sub(parted, pose[joint]);
    const before = dot(from, way);
    const share = before > 0 ? 1 - smoothstep(0, ahead, before) : Math.exp(before / closes);
    const aside = sub(from, scale(way, before));
    const apart = length(aside);
    if (share < 0.01 || apart < 1e-6) return parted;
    return add(parted, scale(aside, Math.sqrt(apart ** 2 + share * wide ** 2) / apart - 1));
  }, at);
}

function motesAround({ pose, centre, velocity }: BodyInAir, speed: number, thick: number): readonly Puff[] {
  const { cell, reach, seenFrom, full, exposure, wide, strength } = AIR_PAST.motes;
  const shown = strength * thick * smoothstep(seenFrom, full, speed);
  if (shown <= 0) return [];
  const way = scale(velocity, 1 / speed);
  const along = scale(velocity, exposure);
  const [i, j, k] = centre.map((value) => Math.floor(value / cell)) as [number, number, number];
  const farthest = cell * reach;
  const motes: Puff[] = [];
  for (let x = i - reach; x <= i + reach; x++) {
    for (let y = j - reach; y <= j + reach; y++) {
      for (let z = k - reach; z <= k + reach; z++) {
        const at: Vec3 = [(x + chanceOf(x, y, z, 1)) * cell, (y + chanceOf(x, y, z, 2)) * cell, (z + chanceOf(x, y, z, 3)) * cell];
        const near = 1 - smoothstep(0.55 * farthest, farthest, length(sub(at, centre)));
        if (near <= 0) continue;
        const own = chanceOf(x, y, z, 4);
        motes.push({ kind: 'vapour', at: partedBy(pose, way, at), along, wide: wide * (0.6 + own), strength: shown * near * (0.35 + 0.65 * own), heat: 1, own });
      }
    }
  }
  return motes;
}

export function roadOf(point: Vec3, { centre, velocity, spin }: BodyInAir, ago: number): Vec3 {
  const turning = length(spin);
  const arm = sub(point, centre);
  const before = turning < 1e-6 ? arm : rotateAround(arm, scale(spin, 1 / turning), -turning * ago);
  return add(add(centre, scale(velocity, -ago)), before);
}

function ribbonsOf(body: BodyInAir, thick: number): readonly Puff[] {
  const { from, pieces, seconds, seenFrom, full, widens, strength, spinAdds, most } = AIR_PAST.ribbons;
  return from.flatMap((joint, index) => {
    const tip = body.pose[joint];
    const pace = length(add(body.velocity, cross(body.spin, sub(tip, body.centre))));
    const shown = Math.min(most, strength + spinAdds * length(body.spin)) * thick * smoothstep(seenFrom, full, pace);
    if (shown <= 0) return [];
    const road = Array.from({ length: pieces + 1 }, (_, piece) => roadOf(tip, body, (seconds * piece) / pieces));
    return road.slice(1).map((end, piece): Puff => {
      const start = road[piece]!;
      const gone = (piece + 0.5) / pieces;
      return { kind: 'vapour', at: scale(add(start, end), 0.5), along: scale(sub(start, end), 0.5), wide: widens[0] + (widens[1] - widens[0]) * gone, strength: shown * (1 - gone) ** 1.6, heat: 0, own: index / from.length };
    });
  });
}

export function airPast(body: BodyInAir): readonly Puff[] {
  const speed = length(body.velocity);
  if (speed < AIR_PAST.motes.seenFrom) return [];
  const thick = Math.min(1, body.density);
  return [...motesAround(body, speed, thick), ...ribbonsOf(body, thick)];
}
