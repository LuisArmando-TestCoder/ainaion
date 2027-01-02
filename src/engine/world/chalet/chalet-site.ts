/** @central Where a chalet stands and how it meets the land. `chaletSite` knows no planet: it asks a `ChaletLand` how high the ground is, how far the water, and whether a place is free, tries every bank of every water it is given, and takes the most level one that looks over the water at the highest land. The floor lies a little over the highest ground under the house, and all that stands on the ground is measured down to it. `builtChalet` is the whole house on that spot: its pieces, what stops the feet, and the lamps that burn in it. The roof is a slope, so its columns are worked out and not stacked. */
import { add, cross, distanceBetween, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { type BuiltFrame, columnsOf, type Framed, joined, type Part, prism, type Span } from '../bridges/index.ts';
import { type LaidPlace, type LaidThing, laidOut } from '../laid-things.ts';
import { FULL_TURN } from '../turns.ts';
import { chaletBody, looseBody } from './chalet-body.ts';
import { CHALET, chaletPlan, type ChaletWish, type Flat, type GroundAt, type House, houseOf } from './chalet-measures.ts';
import { chaletRooms } from './chalet-rooms.ts';
import { chaletShell } from './chalet-shell.ts';
import type { Body, Piece, Thing } from './chalet-solids.ts';

export const CHALET_SITE = {
  ways: 40, step: 1, farthest: 140, offWater: 4, round: 17, aside: 2,
  worth: { heights: 1, uneven: 9, dryJetty: 60, wetSteps: 60, looks: [120, 200, 300] },
} as const;

export interface ChaletLand {
  readonly radius: number;
  readonly heightAt: (up: Vec3) => number;
  readonly toWater: (up: Vec3) => number;
  readonly isFree: (up: Vec3, metres: number) => boolean;
  readonly waters: readonly Vec3[];
}

export interface Chalet extends BuiltFrame {
  readonly house: House;
  readonly pieces: readonly Piece[];
  readonly reach: number;
}

const S = CHALET_SITE;
const movedOver = (up: Vec3, toward: Vec3, metres: number, radius: number): Vec3 => normalize(add(scale(up, radius), scale(toward, metres)));

interface Bank {
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly worth: number;
}

function bankAlong(water: Vec3, way: Vec3, { radius, heightAt, toWater, isFree }: ChaletLand, wish: ChaletWish): Bank | undefined {
  const { room, deck, jetty } = chaletPlan(wish);
  const metres = Array.from({ length: S.farthest / S.step }, (_, index) => (index + 1) * S.step).find((out) => toWater(movedOver(water, way, out, radius)) > S.offWater);
  if (metres === undefined) return undefined;
  const up = movedOver(water, way, metres + deck.front, radius);
  const ahead = normalize(tangentPart(sub(water, up), up));
  if (!isFree(up, S.round)) return undefined;
  const aside = cross(ahead, up);
  const placeOver = (x: number, z: number): Vec3 => normalize(add(scale(up, radius), add(scale(ahead, x), scale(aside, z))));
  const outline = [room.back, 0, deck.front].flatMap((x) => [-deck.half, 0, deck.half].map((z) => heightAt(placeOver(x, z))));
  const pier = [0.4, 0.6, 0.8, 1].map((share) => toWater(placeOver(deck.front + share * jetty.long, (jetty.sides[0] + jetty.sides[1]) / 2)));
  const steps = [-1, 1].map((side) => toWater(placeOver(deck.front + 1, side * (deck.half + 4))));
  const heights = S.worth.looks.map((far) => (heightAt(movedOver(up, ahead, far, radius)) - heightAt(up)) / far);
  return { up, ahead, worth: S.worth.heights * 100 * Math.max(...heights) - S.worth.uneven * (Math.max(...outline) - Math.min(...outline)) - S.worth.dryJetty * pier.filter((metres) => metres > -1).length - (Math.max(...steps) < S.offWater / 2 ? S.worth.wetSteps : 0) };
}

export function chaletSite(land: ChaletLand, wish: ChaletWish = CHALET): Chalet | undefined {
  const banks = land.waters.flatMap((water) => {
    const east = normalize(tangentPart(Math.abs(water[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], water));
    const north = cross(water, east);
    return Array.from({ length: S.ways }, (_, way) => {
      const turn = (way / S.ways) * FULL_TURN;
      return bankAlong(water, add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn))), land, wish) ?? [];
    }).flat();
  });
  const best = banks.reduce<Bank | undefined>((most, bank) => (most && most.worth >= bank.worth ? most : bank), undefined);
  return best && builtChalet(best, land, wish);
}

export function builtChalet({ up, ahead }: Pick<Bank, 'up' | 'ahead'>, { radius, heightAt }: Pick<ChaletLand, 'radius' | 'heightAt'>, wish: ChaletWish = CHALET): Chalet {
  const plan = chaletPlan(wish);
  const aside = cross(ahead, up);
  const placeOver = ([x, z]: Flat): Vec3 => {
    const way = normalize(add(scale(up, radius), add(scale(ahead, x), scale(aside, z))));
    return scale(way, radius + heightAt(way));
  };
  const heightOver = (at: Flat): number => dot(placeOver(at), up);
  const under = [plan.room.back, 0, plan.room.front].flatMap((x) => [-plan.plinth.half, 0, plan.plinth.half].map((z) => heightOver([x, z])));
  const floor = Math.max(...under) + plan.sill;
  const groundAt: GroundAt = (x, z) => heightOver([x, z]) - floor;
  const house = houseOf(plan, groundAt);
  const shell = chaletShell(house);
  return { foot: scale(up, floor), up, ahead, aside, house, pieces: [...shell, ...chaletRooms(house, shell)], reach: Math.max(plan.deck.front + plan.jetty.long, plan.hearth.top) + S.aside };
}

const partOf = ({ box: { low, high }, at, turn }: Body): Part => {
  const plan = ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([x, z]): Flat => [(x * (high[0] - low[0])) / 2, (z * (high[2] - low[2])) / 2]);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const round = ([x, z]: Flat): Flat => [x * cos - z * sin, x * sin + z * cos];
  const [x, z] = round([(low[0] + high[0]) / 2, (low[2] + high[2]) / 2]);
  return prism({ at: [at[0] + x, low[1], at[1] + z], plan: plan.map(round), tall: high[1] - low[1], stone: 'ashlar', seen: 'whole' });
};

export function framedChalet(chalet: Chalet): Framed {
  const { house: { plan: { roof }, topAt, underAt } } = chalet;
  const columns = columnsOf(chalet.pieces.flatMap(({ bodies }) => bodies.map(partOf)));
  const roofOver = (x: number, z: number): Span | undefined => (x > roof.back && x < roof.front && Math.abs(z) < roof.eaves ? { low: underAt(z), top: topAt(z) } : undefined);
  return {
    frame: chalet,
    reach: chalet.reach,
    body: chaletBody(chalet.pieces, chalet.house),
    spansAt: (x, z) => {
      const roofed = roofOver(x, z);
      const standing = columns.spansAt(x, z);
      return roofed ? joined([...standing, roofed]) : standing;
    },
  };
}

export function laidIn(chalet: Chalet): LaidPlace {
  const felt = (thing: Thing): Thing & Pick<LaidThing, 'body'> => (thing.drink ? { ...thing, body: looseBody(thing.solids, chalet.house) } : thing);
  return { frame: chalet, reach: chalet.reach, ...laidOut(chalet.pieces.map((piece) => ({ ...piece, things: piece.things.map(felt) }))) };
}

export const localIn = ({ foot, up, ahead, aside }: BuiltFrame, point: Vec3): Vec3 => {
  const away = sub(point, foot);
  return [dot(away, ahead), dot(away, up), dot(away, aside)];
};

export const metresFromChalet = (chalet: Chalet, up: Vec3, radius: number): number => {
  const { room, deck, jetty, plinth } = chalet.house.plan;
  const [x, , z] = localIn(chalet, scale(up, radius));
  if (distanceBetween(chalet.up, up) > 0.5) return Infinity;
  const beyond = (value: number, low: number, high: number): number => Math.max(low - value, value - high, 0);
  const round = Math.hypot(beyond(x, room.back - 0.4, deck.front + 1.2), beyond(z, -plinth.half - 0.9, plinth.half + 0.9));
  return Math.min(round, Math.hypot(beyond(x, deck.front, deck.front + jetty.long), beyond(z, ...jetty.sides)));
};
