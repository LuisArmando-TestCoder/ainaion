/** @central The chalet of a country, found once for each seed and asked from then on: where it stands, what the feet find on it, how far a place lies from it, and the ground around it. The ground is told as trodden lines (`TroddenGround` of trails/trail-land.ts), so nothing grows up through a floor and a walk leads from the nearest path to the steps of the deck, round the house and never through it. It knows no planet: whoever has land and water can ask for a chalet. */
import { atOnce, hurried, type Patient } from '../../math/patience.ts';
import { add, dot, length, normalize, scale, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { type Flame, kindledAt } from '../../mappings/fire/index.ts';
import { type FramedGround, groundOfFrames, worldOfFrame } from '../bridges/index.ts';
import type { LaidPlace } from '../laid-things.ts';
import type { TroddenGround, TroddenLine } from '../trails/trail-land.ts';
import type { RiverBerth } from '../river-moorings.ts';
import { type Chalet, type ChaletLand, chaletSite, framedChalet, laidIn, metresFromChalet } from './chalet-site.ts';
import type { ChaletWish, Flat } from './chalet-measures.ts';

export const CHALET_GROUNDS = { strip: 1.9, inset: 1.5, over: 0.5, walk: { aside: 5, ends: 1.1, room: 1.4, farthest: 400 }, keepsTreesOff: 6, jetty: 5, outlook: 1.4, berth: { aside: 2.6, ashore: 0.9, step: 0.25, farthest: 20 } } as const;

export interface ChaletCountry extends Omit<ChaletLand, 'heightAt' | 'toWater' | 'isFree' | 'waters'> {
  readonly heightAt: (up: Vec3, seed: number) => number;
  readonly toWater: (up: Vec3, seed: number) => number;
  readonly isFree: (up: Vec3, metres: number, seed: number) => boolean;
  readonly watersOf: (seed: number) => readonly Vec3[];
  readonly wish?: ChaletWish;
}

export interface Outlook {
  readonly up: Vec3;
  readonly toward: Vec3;
  readonly above: number;
}

export interface ChaletOf {
  readonly layPatiently: (seed: number) => Patient<unknown>;
  readonly chaletOf: (seed: number) => Chalet | undefined;
  readonly groundOf: (seed: number) => FramedGround;
  readonly metresFrom: (up: Vec3, seed: number) => number;
  readonly troddenOf: (seed: number) => TroddenGround | undefined;
  readonly outlooksOf: (seed: number) => readonly Outlook[];
  readonly shelteredWgsl: (seed: number) => string;
  readonly berthOf: (seed: number) => RiverBerth | undefined;
  readonly laidOf: (seed: number) => LaidPlace | undefined;
  readonly firesOf: (seed: number) => readonly Flame[];
}

const G = CHALET_GROUNDS;

const placeOver = ({ foot, ahead, aside }: Chalet, [x, z]: Flat): Vec3 => normalize(add(foot, add(scale(ahead, x), scale(aside, z))));

function yardOf(chalet: Chalet): readonly TroddenLine[] {
  const { room, deck, plinth, jetty } = chalet.house.plan;
  const wide = 2 * Math.max(plinth.half, deck.half) + 2 * G.over;
  const strips = Math.ceil(wide / (2 * G.strip - 0.6));
  const [from, to] = [room.back - room.wall - G.over + G.inset, deck.front + G.over - G.inset];
  const lines = Array.from({ length: strips }, (_, strip): TroddenLine => {
    const z = -wide / 2 + G.inset + ((wide - 2 * G.inset) * strip) / (strips - 1);
    return { line: [from, (from + to) / 2, to].map((x) => placeOver(chalet, [x, z])), half: G.strip };
  });
  const middle = (jetty.sides[0] + jetty.sides[1]) / 2;
  return [...lines, { line: [to, deck.front + G.jetty].map((x) => placeOver(chalet, [x, middle])), half: (jetty.sides[1] - jetty.sides[0]) / 2 }];
}

function entranceOf(chalet: Chalet, toWater: ChaletLand['toWater']): TroddenGround['entrance'] {
  const { deck } = chalet.house.plan;
  const steps: Flat = [deck.front + G.walk.ends, 0];
  const dryness = (side: number): number => toWater(placeOver(chalet, [steps[0], side * (deck.half + G.walk.aside)]));
  return { at: placeOver(chalet, steps), leaves: scale(chalet.aside, dryness(1) > dryness(-1) ? 1 : -1), room: G.walk.room, farthest: G.walk.farthest };
}

function berthBeside(chalet: Chalet, { radius, heightAt, toWater }: ChaletLand): RiverBerth | undefined {
  const { deck, jetty } = chalet.house.plan;
  const z = jetty.sides[1] + G.berth.aside;
  const wet = Array.from({ length: G.berth.farthest / G.berth.step }, (_, index) => deck.front + index * G.berth.step).find((x) => toWater(placeOver(chalet, [x, z])) <= -G.berth.ashore);
  if (wet === undefined) return undefined;
  const up = placeOver(chalet, [wet, z]);
  return { up, bow: scale(chalet.ahead, -1), radius: radius + heightAt(up) };
}

function outlookFrom(chalet: Chalet, radius: number): Outlook {
  const { deck, jetty } = chalet.house.plan;
  const up = placeOver(chalet, [deck.front + jetty.long - G.outlook, (jetty.sides[0] + jetty.sides[1]) / 2]);
  const toward = normalize(tangentPart(add(chalet.foot, scale(up, -dot(chalet.foot, up))), up));
  return { up, toward, above: length(chalet.foot) / dot(up, chalet.up) + deck.top - radius };
}

const vec = (value: Vec3): string => `vec3f(${value.map((part) => part.toFixed(7)).join(', ')})`;

function shelterWgsl(chalet: Chalet | undefined): string {
  if (!chalet) return 'fn isSheltered(world: vec3f) -> bool { return false; }';
  const { foot, up, ahead, aside, house: { plan: { roof } } } = chalet;
  return `fn isSheltered(world: vec3f) -> bool {
  let away = world - ${vec(foot)};
  let along = dot(away, ${vec(ahead)});
  let under = dot(away, ${vec(up)}) + ${roof.steep.toFixed(4)} * abs(dot(away, ${vec(aside)}));
  return along > ${roof.back.toFixed(4)} && along < ${roof.front.toFixed(4)} && under < ${roof.ridge.toFixed(4)};
}`;
}

export function chaletIn({ radius, heightAt, toWater, isFree, watersOf, wish }: ChaletCountry): ChaletOf {
  const landOf = (seed: number): ChaletLand => ({ radius, heightAt: (up) => heightAt(up, seed), toWater: (up) => toWater(up, seed), isFree: (up, metres) => isFree(up, metres, seed), waters: watersOf(seed) });
  const kept = new Map<number, Chalet | undefined>();
  function* layPatiently(seed: number): Patient<Chalet | undefined> {
    if (!kept.has(seed)) kept.set(seed, yield* atOnce(() => chaletSite(landOf(seed), wish)));
    return kept.get(seed);
  }
  const chaletOf = (seed: number): Chalet | undefined => (kept.has(seed) ? kept.get(seed) : hurried(layPatiently(seed)));
  const metresFrom = (up: Vec3, seed: number): number => {
    const chalet = chaletOf(seed);
    return chalet ? metresFromChalet(chalet, up, radius) : Infinity;
  };
  return {
    layPatiently,
    chaletOf,
    metresFrom,
    groundOf: (seed) => {
      const chalet = chaletOf(seed);
      return groundOfFrames(chalet ? [framedChalet(chalet)] : []);
    },
    troddenOf: (seed) => {
      const chalet = chaletOf(seed);
      return chalet && { yard: yardOf(chalet), isClear: (up, metres) => metresFrom(up, seed) > metres && toWater(up, seed) > metres, entrance: entranceOf(chalet, landOf(seed).toWater) };
    },
    outlooksOf: (seed) => {
      const chalet = chaletOf(seed);
      return chalet ? [outlookFrom(chalet, radius)] : [];
    },
    shelteredWgsl: (seed) => shelterWgsl(chaletOf(seed)),
    laidOf: (seed) => {
      const chalet = chaletOf(seed);
      return chalet && laidIn(chalet);
    },
    firesOf: (seed) => {
      const chalet = chaletOf(seed);
      return chalet ? chalet.pieces.flatMap(({ flames }) => flames.map((flame) => kindledAt(flame, (spot) => worldOfFrame(chalet, spot)))) : [];
    },
    berthOf: (seed) => {
      const chalet = chaletOf(seed);
      return chalet && berthBeside(chalet, landOf(seed));
    },
  };
}
