/** @central Where the land of stone roots is. It hangs in a space of its own, straight above the rift and far past the caves, bent to a wide ball so that a lawn is level wherever one stands. The rest of the planet reaches far past the stone and shares its heights with whoever flies over the first planet, so `holds` counts it as here only while the being is on it, or around a door that stands open there. Whoever is on it may rise as far as they like and is still there, until `stay` says that they left. The straight tunnel leads out of that shell, so wherever it runs is here too. Whether a being that is not in the world yet, such as one read back from a kept life, belongs there is asked of `reaches`, which knows the whole planet. */
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { type Chord, chordIn } from './chord.ts';
import type { Portal, PortalPair } from '../portal.ts';
import { CAVE_MOUTH } from '../cave/cave-mouth.ts';
import { mouthOn } from '../wormhole.ts';
import { RIFT } from './rift.ts';
import { PLATEAU_BALL } from './salar.ts';
import { ROOT_STONE } from './root-shape.ts';
import type { Spot } from './root-plan.ts';

export const ROOT_SPACE = { radius: PLATEAU_BALL, room: 190, airTall: 7000, sky: 26000, round: [0.3, 0.65] } as const;

const SEEN_AROUND_DOORS = 120;

const [FLAT_WITHIN, ROUND_FROM] = ROOT_SPACE.round;
const FLAT_REACH = Math.tan(FLAT_WITHIN);

export const spreadAt = (turn: number): number => {
  const round = smoothstep(FLAT_WITHIN, ROUND_FROM, turn);
  return Math.tan(Math.min(turn, ROUND_FROM)) * (1 - round) + turn * round;
};

const turnAt = (spread: number): number => {
  if (spread >= ROUND_FROM) return spread;
  let [low, high]: [number, number] = [FLAT_WITHIN, ROUND_FROM];
  for (let halving = 0; halving < 30; halving++) {
    const middle = (low + high) / 2;
    if (spreadAt(middle) < spread) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
};

export interface RiftSite {
  readonly foot: Vec3;
  readonly inward: Vec3;
}

export interface RootSpace {
  readonly up: Vec3;
  readonly across: Vec3;
  readonly inward: Vec3;
  readonly riftFoot: Vec3;
  readonly pair: PortalPair;
  readonly chord: Chord;
  readonly holds: (world: Vec3) => boolean;
  readonly reaches: (world: Vec3) => boolean;
  readonly stay: (isHere: boolean) => void;
  readonly settle: (world: Vec3) => void;
  readonly keepDoors: (doors: readonly Vec3[]) => void;
  readonly worldOf: (at: Spot) => Vec3;
  readonly localOf: (world: Vec3) => Spot;
  readonly riftLocalOf: (world: Vec3) => Spot;
  readonly riftWorldOf: (at: Spot) => Vec3;
  readonly passInto: (beyond: Portal, pass: Spot) => PortalPair;
}

export function rootSpace({ foot, inward: toward }: RiftSite): RootSpace {
  const up = normalize(foot);
  const inward = normalize(tangentPart(toward, up));
  const across = cross(up, inward);
  const chord = chordIn({ across, up, inward });
  const { radius, room } = ROOT_SPACE;
  const worldOf = ([x, y, z]: Spot): Vec3 => {
    const out = Math.hypot(x, z) / radius;
    if (out < FLAT_REACH) return scale(normalize(add(scale(up, radius), add(scale(across, x), scale(inward, z)))), radius + y);
    const turn = turnAt(out);
    const level = scale(add(scale(across, x), scale(inward, z)), Math.sin(turn) / (out * radius));
    return scale(add(scale(up, Math.cos(turn)), level), radius + y);
  };
  const localOf = (world: Vec3): Spot => {
    const far = length(world);
    const rise = dot(world, up) / far;
    if (rise > Math.cos(FLAT_WITHIN)) return [(dot(world, across) * radius) / (rise * far), far - radius, (dot(world, inward) * radius) / (rise * far)];
    const [x, z] = [dot(world, across), dot(world, inward)];
    const spread = (spreadAt(Math.acos(Math.max(-1, rise))) * radius) / Math.max(1e-9, Math.hypot(x, z));
    return [x * spread, far - radius, z * spread];
  };
  let isHere = false;
  let kept: readonly Vec3[] = [];
  const isOverCore = (world: Vec3): boolean => length(world) > radius + ROOT_STONE.bounds.min[1] - room;
  const isInShell = (world: Vec3): boolean => (isOverCore(world) && length(world) < radius + ROOT_SPACE.airTall) || chord.holds(world);
  const riftWorldOf = ([x, y, z]: Spot): Vec3 => add(foot, add(scale(across, x), add(scale(up, y), scale(inward, z))));
  const { onLand, inRoots } = RIFT.ball;
  const near = { ...mouthOn(riftWorldOf([0, 0, onLand]), riftWorldOf([0, 0, onLand - 1])), isBacked: true };
  const far = { ...mouthOn(worldOf([0, RIFT.sunk, inRoots]), worldOf([0, RIFT.sunk, inRoots + 1])), isBacked: true };
  const { min, max } = ROOT_STONE.bounds;
  return {
    up,
    across,
    inward,
    riftFoot: foot,
    pair: { near, far },
    chord,
    localOf,
    worldOf,
    riftLocalOf: (world) => {
      const apart = sub(world, foot);
      return [dot(apart, across), dot(apart, up), dot(apart, inward)];
    },
    riftWorldOf,
    passInto: (beyond, pass) => {
      const foothold = worldOf(pass);
      const upThere = normalize(foothold);
      const normal = normalize(tangentPart(scale(inward, -1), upThere));
      const { width, height } = CAVE_MOUTH.arch;
      return { near: { origin: add(foothold, scale(upThere, height / 2 - 0.9)), right: cross(upThere, normal), up: upThere, normal, width, height, isPlain: true }, far: beyond };
    },
    holds: (world) => {
      if (isHere && isOverCore(world)) return true;
      if (!isInShell(world)) return false;
      if (isHere || chord.holds(world) || kept.some((door) => distanceBetween(door, world) < SEEN_AROUND_DOORS)) return true;
      return dot(world, up) > radius / 2 && localOf(world).every((metres, axis) => metres > min[axis]! - room && metres < max[axis]! + room);
    },
    reaches: isInShell,
    settle: (world) => {
      isHere = isInShell(world);
    },
    keepDoors: (doors) => {
      kept = doors;
    },
    stay: (stays) => {
      isHere = stays;
    },
  };
}
