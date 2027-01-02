/** @central How a plant of the woods stands in the world: which way its model is turned, and how the crown of an old tree draws in where its neighbours are. Whoever draws it, casts its shade or touches it asks here. `drawnInBack` undoes for one point what `withinCrown` of wood-plants.wgsl.ts does to the whole crown. */
import { add, anyPerpendicular, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { TREE_LIVES } from '../tree-lives.ts';
import { FULL_TURN } from '../turns.ts';
import { OLD_TREE } from './biomes.ts';
import { CROWN_ROOM } from './crown-room.ts';
import type { WoodPlant } from './planet-woods.ts';

export const CROWN_DRAWS_IN = { high: [OLD_TREE.tall * OLD_TREE.trunkUntil, OLD_TREE.tall * (OLD_TREE.trunkUntil + 0.12)], from: 0.5, least: 0.1 } as const;

export function aheadOf({ up, own, crown }: Pick<WoodPlant, 'up' | 'own' | 'crown'>): Vec3 {
  const east = anyPerpendicular(up);
  const turn = crown ? 0 : own * TREE_LIVES.length * FULL_TURN;
  return normalize(add(scale(east, Math.cos(turn)), scale(cross(up, east), Math.sin(turn))));
}

function crownShare(crown: readonly number[], angle: number): number {
  const { sectors } = CROWN_ROOM;
  const turns = angle / FULL_TURN + 1;
  const place = (turns - Math.floor(turns)) * sectors;
  const low = Math.floor(place) % sectors;
  const part = place - Math.floor(place);
  return (crown[low]! * (1 - part) + crown[(low + 1) % sectors]! * part) / OLD_TREE.crown;
}

export const crownDraws = (share: number): number => Math.max(CROWN_DRAWS_IN.least, (share * OLD_TREE.crown - CROWN_DRAWS_IN.from) / (OLD_TREE.crown - CROWN_DRAWS_IN.from));

function drawnBy(crown: readonly number[], [x, y, z]: Vec3, moves: (far: number, draws: number) => number): Vec3 {
  const { high, from } = CROWN_DRAWS_IN;
  const far = Math.hypot(x, z);
  const isCrown = smoothstep(high[0], high[1], y);
  if (isCrown === 0 || far <= from) return [x, y, z];
  const draws = 1 + (crownDraws(crownShare(crown, Math.atan2(z, x))) - 1) * isCrown;
  const moved = from + moves(far - from, draws);
  return [(x * moved) / far, y, (z * moved) / far];
}

export const drawnIn = (crown: readonly number[], at: Vec3): Vec3 => drawnBy(crown, at, (past, draws) => past * draws);

export const drawnInBack = (crown: readonly number[], at: Vec3): Vec3 => drawnBy(crown, at, (past, draws) => past / draws);
