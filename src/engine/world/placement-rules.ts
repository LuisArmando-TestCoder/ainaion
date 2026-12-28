/** @central What may stand where and beside what, declared for each biome of a planet, so that nothing in it ever collides. An element has the room it takes, the conditions of the ground it `suits` (a list of functions, all of which must agree), the kinds it `touches` and so may grow into, how many metres it `keepsFrom` others beyond their own room, and a kind it `needs` close by, like a vine its tree. A biome names the biomes it may border. `sowBiome` places by these rules, hosts before their guests and the largest first, and `sowBiomePatiently` does the same with a pause after every `PAUSE_EVERY` candidates; `problemsOf` finds rules that contradict each other; `collisionsIn` checks whatever was placed, also by other hands. Every biome belongs under a test with the last two. */
import { hurried, type Patient } from '../math/patience.ts';
import { smoothstep } from '../math/smoothstep.ts';
import type { Vec3 } from '../math/vec3.ts';
import { gradientNoise3 } from './noise.ts';
import { apartBy, createSpacing, type PlantRoom, roomReach, roomBetween, roomGrown } from './plant-spacing.ts';
import type { Habit } from './plant-age.ts';

export interface PlacedOn {
  readonly slope: number;
  readonly wet: number;
  readonly light: number;
}

export interface ClumpRule {
  readonly every: number;
  readonly across: readonly [number, number];
  readonly strips: number;
  readonly grows: readonly [number, number];
  readonly packs: number;
  readonly seed: number;
}

export interface Clump {
  readonly centre: readonly [number, number];
  readonly outward: number;
  readonly away: readonly [number, number];
}

const STRIP_LONG = 3.4;
const STRIP_TURN = 0.61;

export function clumpAt({ every, across, strips, grows, seed }: ClumpRule, x: number, z: number): Clump | undefined {
  const [column, row] = [Math.floor(x / every), Math.floor(z / every)];
  let nearest: Clump | undefined;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const [c, r] = [column + dx, row + dz];
    const [jx, jz, wide] = [0.5 + 0.5 * gradientNoise3(c * 7.31, 0.5, r * 5.17, seed), 0.5 + 0.5 * gradientNoise3(c * 3.73, 2.5, r * 9.11, seed), 0.5 + 0.5 * gradientNoise3(c * 5.9, 4.5, r * 2.3, seed)];
    const centre: readonly [number, number] = [(c + jx) * every, (r + jz) * every];
    const [along, athwart] = [centre[0] * Math.cos(STRIP_TURN) + centre[1] * Math.sin(STRIP_TURN), centre[1] * Math.cos(STRIP_TURN) - centre[0] * Math.sin(STRIP_TURN)];
    const strip = smoothstep(grows[0], grows[1], gradientNoise3(along / (strips * STRIP_LONG), 6.5, athwart / strips, seed));
    const radius = (across[0] + (across[1] - across[0]) * wide) * strip;
    const metres = Math.hypot(x - centre[0], z - centre[1]);
    if (metres >= radius) continue;
    const outward = metres / radius;
    if (nearest === undefined || outward < nearest.outward) nearest = { centre, outward, away: metres > 1e-6 ? [(x - centre[0]) / metres, (z - centre[1]) / metres] : [1, 0] };
  }
  return nearest;
}

export interface ElementRule {
  readonly room: PlantRoom;
  readonly clumps?: ClumpRule;
  readonly habit?: Habit;
  readonly tallest?: number;
  readonly tallestInGroves?: number;
  readonly suits: readonly ((ground: PlacedOn) => boolean)[];
  readonly touches?: readonly string[];
  readonly keepsFrom?: Readonly<Record<string, number>>;
  readonly needs?: { readonly kind: string; readonly within: number };
}

export interface BiomeRules {
  readonly borders: readonly string[];
  readonly elements: Readonly<Record<string, ElementRule>>;
}

export interface Candidate {
  readonly spot: Vec3;
  readonly ground: PlacedOn;
  readonly size?: number;
}

export interface Placed {
  readonly kind: string;
  readonly spot: Vec3;
  readonly ground: PlacedOn;
  readonly size: number;
}

export type Grown = Pick<Placed, 'kind' | 'size'> & { readonly wide?: number };

type Elements = BiomeRules['elements'];
type KindRoom = PlantRoom & { readonly kind: string };

const TOLERANCE = 1e-6;
const PAUSE_EVERY = 256;

const roomOf = (elements: Elements, kind: string, size: number, wide = size): KindRoom => ({ kind, ...roomGrown(elements[kind]!.room, size, wide) });

const mayTouch = (elements: Elements, a: string, b: string): boolean => elements[a]!.touches?.includes(b) === true || elements[b]!.touches?.includes(a) === true;

const gapBetween = (elements: Elements, a: string, b: string): number => Math.max(elements[a]!.keepsFrom?.[b] ?? 0, elements[b]!.keepsFrom?.[a] ?? 0);

const metresApart = (elements: Elements) => (a: KindRoom, b: KindRoom): number => {
  if (mayTouch(elements, a.kind, b.kind)) return 0;
  const packs = a.kind === b.kind ? (elements[a.kind]!.clumps?.packs ?? 1) : 1;
  if (packs < 1) return roomBetween(a, b) * packs;
  const gap = gapBetween(elements, a.kind, b.kind);
  return gap > 0 ? Math.max(roomBetween(a, b), a.spread + b.spread + gap) : roomBetween(a, b);
};

export const apartIn = ({ elements }: BiomeRules) => (a: Grown, b: Grown): number => metresApart(elements)(roomOf(elements, a.kind, a.size, a.wide), roomOf(elements, b.kind, b.size, b.wide));

const widestGapIn = (elements: Elements): number => Math.max(0, ...Object.values(elements).flatMap(({ keepsFrom = {} }) => Object.values(keepsFrom)));

export function sowingOrder(elements: Elements): readonly string[] {
  const largestFirst = Object.keys(elements).sort((a, b) => roomReach(elements[b]!.room) - roomReach(elements[a]!.room));
  const placedAfterHost = (order: readonly string[], kind: string): readonly string[] => {
    if (order.includes(kind)) return order;
    const host = elements[kind]!.needs?.kind;
    return [...(host === undefined ? order : placedAfterHost(order, host)), kind];
  };
  return largestFirst.reduce(placedAfterHost, []);
}

type CandidatesOf = (kind: string) => Iterable<Candidate>;

export function* sowBiomePatiently({ elements }: BiomeRules, candidatesOf: CandidatesOf): Patient<readonly Placed[]> {
  const spacing = createSpacing<KindRoom>({ between: metresApart(elements), widestGap: widestGapIn(elements) });
  const placed: Placed[] = [];
  let looked = 0;
  for (const kind of sowingOrder(elements)) {
    const { suits, needs, clumps } = elements[kind]!;
    const hasHost = (spot: Vec3): boolean => needs === undefined || spacing.around(spot, needs.within).some(({ room }) => room.kind === needs.kind);
    for (const { spot, ground, size = 1 } of candidatesOf(kind)) {
      looked += 1;
      if (looked % PAUSE_EVERY === 0) yield;
      if (clumps !== undefined && clumpAt(clumps, spot[0], spot[2]) === undefined) continue;
      if (suits.every((agrees) => agrees(ground)) && hasHost(spot) && spacing.claims(spot, roomOf(elements, kind, size))) placed.push({ kind, spot, ground, size });
    }
  }
  return placed;
}

export const sowBiome = (rules: BiomeRules, candidatesOf: CandidatesOf): readonly Placed[] => hurried(sowBiomePatiently(rules, candidatesOf));

export function collisionsIn({ elements }: BiomeRules, placed: readonly Placed[]): readonly string[] {
  const apart = metresApart(elements);
  const reach = 2 * Math.max(0, ...placed.map(({ kind, size }) => roomReach(roomOf(elements, kind, size)))) + widestGapIn(elements);
  const everywhere = createSpacing<KindRoom>({ between: () => 0, widestGap: 0 });
  return placed.flatMap(({ kind, spot, ground, size }) => {
    const { suits, needs } = elements[kind]!;
    const room = roomOf(elements, kind, size);
    const earlier = everywhere.around(spot, reach);
    const crossed = earlier.filter((other) => apartBy(spot, other.spot) < apart(room, other.room) - TOLERANCE).map((other) => `${kind} collides with ${other.room.kind} at ${spot.map((value) => value.toFixed(1)).join(', ')}`);
    everywhere.claims(spot, room);
    const isLost = needs !== undefined && !placed.some((other) => other.kind === needs.kind && apartBy(spot, other.spot) <= needs.within + TOLERANCE);
    return [...crossed, ...(isLost ? [`${kind} stands without its ${needs.kind}`] : []), ...(suits.every((agrees) => agrees(ground)) ? [] : [`${kind} stands on ground that does not suit it`])];
  });
}

export function problemsOf(biomes: Readonly<Record<string, BiomeRules>>): readonly string[] {
  return Object.entries(biomes).flatMap(([name, { borders, elements }]) => {
    const borderless = borders.flatMap((other) => (biomes[other] === undefined ? [`${name} borders ${other}, which is no biome`] : biomes[other].borders.includes(name) ? [] : [`${name} borders ${other}, but ${other} does not border ${name}`]));
    const inElements = Object.entries(elements).flatMap(([kind, { touches = [], keepsFrom = {}, needs }]) => {
      const named = [...touches, ...Object.keys(keepsFrom), ...(needs ? [needs.kind] : [])];
      const unknown = named.filter((other) => elements[other] === undefined);
      if (unknown.length > 0) return unknown.map((other) => `${name}: ${kind} names ${other}, which is no element here`);
      const torn = Object.keys(elements).filter((other) => mayTouch(elements, kind, other) && gapBetween(elements, kind, other) > 0).map((other) => `${name}: ${kind} may touch ${other} and must keep from it`);
      const hosts = (each: string, seen: readonly string[]): boolean => {
        const host = elements[each]!.needs?.kind;
        return host !== undefined && (seen.includes(host) || hosts(host, [...seen, host]));
      };
      const isCircular = hosts(kind, [kind]);
      const isTooFar = needs !== undefined && needs.within < metresApart(elements)(roomOf(elements, kind, 1), roomOf(elements, needs.kind, 1));
      return [...torn, ...(isCircular ? [`${name}: ${kind} needs itself in the end`] : []), ...(isTooFar ? [`${name}: ${kind} needs ${needs.kind} closer than it may come`] : [])];
    });
    return [...borderless, ...inElements];
  });
}
