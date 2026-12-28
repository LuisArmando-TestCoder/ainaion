/** @central How a bridge grows with the gap it has to cross. A few planks do for a brook. Every wider gap asks for the next level: rails and braces, a timber arch, stone arches with towers, and over the great rift a fortress. BRIDGE_LEVELS is the whole table, from the narrowest to the widest, and `levelFor` picks from it. A bridge stands on two places at the edges of its gap and rises a little between them; `beside` is how far its towers and walls reach out on either hand, where nothing may grow; `deckAt` is that rise, for the feet and for the picture alike. Where the land under a bridge has been surveyed, `landAt` tells its height. */
import { add, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';

export const BRIDGE_LEVELS = [
  { name: 'planks', upTo: 10, half: 0.75, rises: 0.02, rail: 0, beside: 0.6 },
  { name: 'railed', upTo: 17, half: 0.95, rises: 0.045, rail: 1.05, beside: 0.8 },
  { name: 'arched', upTo: 30, half: 1.3, rises: 0.075, rail: 1.1, beside: 1.2 },
  { name: 'stone', upTo: 90, half: 2.3, rises: 0.03, rail: 1.15, beside: 4.2 },
  { name: 'fortress', upTo: Infinity, half: 4.6, rises: 0.012, rail: 1.3, beside: 46 },
] as const;

export type BridgeLevel = (typeof BRIDGE_LEVELS)[number];
export type BridgeName = BridgeLevel['name'];

export const BRIDGE_DECK = { over: 0.08, railWide: 0.9 } as const;

export interface Bridge {
  readonly foot: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly aside: Vec3;
  readonly long: number;
  readonly tilt: number;
  readonly deep: number;
  readonly level: BridgeLevel;
  readonly landAt?: (front: number, side: number) => number;
}

export const levelFor = (span: number): BridgeLevel => BRIDGE_LEVELS.find(({ upTo }) => span < upTo)!;

export function bridgeBetween(from: Vec3, to: Vec3, deep: number): Bridge {
  const foot = scale(add(from, to), 0.5);
  const up = normalize(foot);
  const ahead = normalize(tangentPart(sub(to, from), up));
  const long = dot(sub(to, from), ahead);
  return { foot, up, ahead, aside: cross(ahead, up), long, tilt: dot(sub(to, from), up) / long, deep, level: levelFor(long) };
}

export const deckAt = ({ long, tilt, level }: Pick<Bridge, 'long' | 'tilt' | 'level'>, front: number): number => BRIDGE_DECK.over + tilt * front + level.rises * long * Math.max(0, 1 - ((2 * front) / long) ** 2);

export function standsClear({ foot, up, ahead, aside, long, level }: Bridge, direction: Vec3, metres: number): boolean {
  const rise = dot(direction, up);
  if (rise < 0.9) return true;
  const flat = scale(direction, length(foot) / rise);
  return Math.abs(dot(flat, ahead)) > long / 2 + level.beside + metres || Math.abs(dot(flat, aside)) > level.half + level.beside + metres;
}

export function metresFromDeck({ foot, up, ahead, aside, long, level }: Bridge, direction: Vec3): number {
  const rise = dot(direction, up);
  if (rise < 0.9) return Number.POSITIVE_INFINITY;
  const flat = scale(direction, length(foot) / rise);
  return Math.hypot(Math.max(0, Math.abs(dot(flat, ahead)) - long / 2), Math.max(0, Math.abs(dot(flat, aside)) - level.half));
}

export function deckTopAt(bridge: Bridge, direction: Vec3): number {
  const { foot, up, ahead, aside, long, level } = bridge;
  const rise = dot(direction, up);
  if (rise < 0.9) return Number.NEGATIVE_INFINITY;
  const flat = scale(direction, length(foot) / rise);
  const [front, side] = [dot(flat, ahead), Math.abs(dot(flat, aside))];
  const wide = level.half + (level.rail > 0 ? BRIDGE_DECK.railWide : 0);
  if (Math.abs(front) > long / 2 || side > wide) return Number.NEGATIVE_INFINITY;
  return length(add(flat, scale(up, deckAt(bridge, front) + (side > level.half ? level.rail : 0))));
}
