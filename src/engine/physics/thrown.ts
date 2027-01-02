/** @central How whatever a thrust tears from the ground flies, from nothing but its size and its weight. Each `Strike` (thrust.ts) throws pieces, dust, and blades, leaves or petals into the two wings at the sides of its way, and its grains as one joined sheet on either side, `sheetOf`, which is drawn by the same shader as a sheet of water (thrown-water.ts) and so has the same shape; all by the answer its ground gives in world/ground-thrown.ts. A thing flies only once the air over the ground is faster than the wind that lifts it. It falls with a speed of its own, `settlingOf`, and from that follows all the rest: heavy things keep their throw and come down in an arc, dust is carried by the air and hangs. Both are written as sums of the age, so nothing is stepped, slow motion glides and a rewind is free. Loose grains also run out from each strike as a low ring of steady speed, so the rings crowd together ahead of whoever rides slower than they run and trail as a wedge behind whoever rides faster. Everything is a puff like all smoke and dust (life/plumes.ts) and is drawn with them. What a strike throws is worked out once, and THROWN holds every number. */
import type { Puff } from '../life/plumes.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, dot, mix, normalize, rotateAround, scale, tangentPart, type Vec3 } from '../math/vec3.ts';
import { darkened, GROUND_THROWN, matterColour, shedColour, MATTER_TINTS, type Thrown, type Yield, yieldOf } from '../world/ground-thrown.ts';
import { mattersIn } from '../world/grounds.ts';
import { hash3 } from '../world/noise.ts';
import { THRUST, type Strike } from './thrust.ts';

export const THROWN = {
  air: { jet: 42, weighs: 1.2, sticky: 1.5e-5, turns: 0.9, couples: 0.25, still: 1 },
  lifts: { by: 1.3, bound: 1, from: 0.6, full: 1.6 },
  pieces: { most: 15, carries: [0.14, 0.3], climbs: [0.45, 1.05], fans: [0.35, 1.25], lasts: 2.4, lies: 0.6, tumbles: 9 },
  sheet: { lowest: 0.3, thinnest: 0.02, sward: { high: 0.72, thick: 0.85, tornBy: [4, 18], tone: 0.45 } },
  dust: { most: 4, carries: [0.05, 0.3], climbs: [0.25, 0.8], fans: [0.1, 1.2], lasts: [1.4, 4.2], widens: [0.25, 1.9], covers: 2.5, metres: 0.00003, fades: 1.4 },
  sheds: { most: 2, carries: [0.08, 0.2], climbs: [0.6, 1.3], fans: [0.2, 1.4], lasts: 2.8, tumbles: 5, of: { blade: { long: 0.035, wide: 0.0035, falls: 1.3 }, leaf: { long: 0.022, wide: 0.011, falls: 1 }, petal: { long: 0.011, wide: 0.009, falls: 0.7 } } },
  rings: { runs: 5.5, lasts: 0.75, arcs: 6, high: 0.05, wide: [0.03, 0.1], covers: 0.4, looseFrom: 0.5, boundUntil: 0.35 },
  stands: [0.2, 0.8],
  strides: 14,
} as const;

interface Flight {
  readonly from: Vec3;
  readonly up: Vec3;
  readonly throws: Vec3;
  readonly blows: Vec3;
  readonly falls: number;
  readonly pull: number;
}

interface Flying {
  readonly born: number;
  readonly lasts: number;
  readonly shown: (age: number) => Puff;
}

const between = ([least, most]: readonly [number, number], at: number): number => least + (most - least) * at;
const chance = (strike: number, which: number, salt: number): number => (hash3(strike, which, salt, 977) >>> 8) / 0x1000000;

const hides = (matter: number): number => 1 - Math.exp(-matter);

export const airOver = ({ force }: Pick<Strike, 'force'>): number => THROWN.air.jet * force;

export function settlingOf(metres: number, weighs: number, pull: number): number {
  const drive = (weighs / THROWN.air.weighs) * pull;
  return (drive * metres * metres) / (18 * THROWN.air.sticky + Math.sqrt(0.75 * drive * metres ** 3));
}

export function liftedShare(metres: number, weighs: number, holds: number, wind: number, pull: number): number {
  const { by, bound, from, full } = THROWN.lifts;
  const lifting = by * Math.sqrt((weighs / THROWN.air.weighs) * pull * metres) * (1 + bound * holds);
  return smoothstep(lifting * from, lifting * full, wind);
}

export function flownAt({ from, up, throws, blows, falls, pull }: Flight, age: number): Vec3 {
  const slows = falls / pull;
  const kept = slows * (1 - Math.exp(-age / slows));
  const carried = THROWN.air.turns * (1 - Math.exp(-age / THROWN.air.turns));
  const sunk = -falls * age;
  const own = add(scale(throws, kept), scale(up, falls * kept + sunk));
  const aired = add(scale(blows, carried), scale(up, sunk));
  return add(from, mix(own, aired, 1 / (1 + slows / THROWN.air.couples)));
}

export function landsAfter(flight: Flight, normal: Vec3, longest: number): number {
  const isUnder = (age: number): boolean => dot(add(flownAt(flight, age), scale(flight.from, -1)), normal) < 0;
  const stride = Array.from({ length: THROWN.strides }, (_, index) => ((index + 1) / THROWN.strides) * longest).findIndex(isUnder);
  if (stride < 0) return longest;
  let [over, under] = [(stride / THROWN.strides) * longest, ((stride + 1) / THROWN.strides) * longest];
  for (let halving = 0; halving < 8; halving++) {
    const middle = (over + under) / 2;
    if (isUnder(middle)) under = middle;
    else over = middle;
  }
  return under;
}

interface Throwing {
  readonly strike: Strike;
  readonly of: Thrown;
  readonly gives: Yield;
  readonly amount: number;
  readonly wind: number;
}

interface Kind {
  readonly most: number;
  readonly carries: readonly [number, number];
  readonly climbs: readonly [number, number];
  readonly fans: readonly [number, number];
}

const counted = (most: number, { number, share }: Strike, salt: number): number => Math.floor(most * share + chance(number, salt, 1));

function thrownBy({ strike, wind }: Throwing, { carries, climbs, fans }: Kind, falls: number, which: number): { readonly flight: Flight; readonly born: number } {
  const { at, along, normal, velocity, wings, number, pull, spread } = strike;
  const dice = (salt: number): number => chance(number, which, salt);
  const late = dice(2) * THRUST.beat;
  const back = normalize(tangentPart(along, normal));
  const toRight = dice(6) < 0.5;
  const flat = rotateAround(back, normal, (toRight ? 1 : -1) * between(fans, dice(3)));
  const climb = between(climbs, dice(4));
  const fast = wind * between(carries, dice(5));
  const high = toRight ? wings.right : wings.left;
  const climbing = (by: number): Vec3 => add(scale(flat, fast * Math.cos(climb)), scale(normal, fast * Math.sin(climb) * by));
  const aside = scale(cross(back, normal), (toRight ? -1 : 1) * between(THROWN.stands, dice(20)) * spread);
  const from = add(add(at, scale(tangentPart(velocity, normal), late)), aside);
  return { born: strike.since + late, flight: { from, up: normalize(at), throws: climbing(Math.sqrt(high)), blows: climbing(high), falls, pull } };
}

function pieces(throwing: Throwing): readonly Flying[] {
  const { strike, of, gives, amount, wind } = throwing;
  const { most, lasts, lies, tumbles } = THROWN.pieces;
  const colour = darkened(matterColour(of.of, strike.earth, MATTER_TINTS.powders.pieces * gives.dry), gives.dark);
  return Array.from({ length: counted(most * amount * gives.pieces, strike, 11) }, (_, index) => index).flatMap((index): readonly Flying[] => {
    const which = 100 + index;
    const metres = gives.clods * between(of.pieces, chance(strike.number, which, 7) ** 2);
    if (chance(strike.number, which, 8) > liftedShare(metres, of.weighs, gives.holds, wind, strike.pull)) return [];
    const { flight, born } = thrownBy(throwing, THROWN.pieces, settlingOf(metres, of.weighs, strike.pull), which);
    const lands = landsAfter(flight, strike.normal, lasts);
    const own = chance(strike.number, which, 9);
    return [{ born, lasts: lands + lies, shown: (age) => ({ kind: 'piece', at: flownAt(flight, Math.min(age, lands)), wide: metres / 2, strength: 1 - smoothstep(lands, lands + lies, age), heat: tumbles * Math.min(age, lands) * (own - 0.5), own, colour, grain: metres }) }];
  });
}

function cloud({ strike, of, gives }: Throwing, { flight, born }: ReturnType<typeof thrownBy>, lasts: number, strength: number, which: number): Flying {
  const { widens, covers, fades } = THROWN.dust;
  const colour = darkened(matterColour(of.of, strike.earth, MATTER_TINTS.powders.dust * gives.dry), gives.dark);
  const own = chance(strike.number, which, 9);
  const shown = (age: number): Puff => {
    const gone = age / lasts;
    return { kind: 'dust', at: flownAt(flight, age), wide: between(widens, Math.sqrt(gone)) + strike.spread * 0.2, strength: hides(covers * strength * smoothstep(0, 0.06, gone) * (1 - gone) ** fades), heat: 0, own, colour, grain: of.grains };
  };
  return { born, lasts, shown };
}

const sprayed = ({ of, gives, wind, strike }: Throwing): number => gives.grains * liftedShare(of.grains, of.weighs, gives.holds, wind, strike.pull);


function dust(throwing: Throwing): readonly Flying[] {
  const { strike, of, gives, amount, wind } = throwing;
  const { most, metres, lasts } = THROWN.dust;
  const strength = gives.dust * smoothstep(0, THROWN.air.jet, wind);
  return Array.from({ length: counted(most * amount * Math.min(1, strength * 3), strike, 13) }, (_, index): Flying => {
    const thrown = thrownBy(throwing, THROWN.dust, settlingOf(metres, of.weighs, strike.pull), 300 + index);
    return cloud(throwing, thrown, between(lasts, strength * chance(strike.number, 300 + index, 10)), strength, 300 + index);
  });
}

function sheds(throwing: Throwing): readonly Flying[] {
  const { strike, of, gives, amount, wind } = throwing;
  const { most, lasts, tumbles } = THROWN.sheds;
  const strong = gives.sheds * smoothstep(4, THROWN.air.jet, wind);
  return Array.from({ length: counted(most * amount * strong, strike, 14) }, (_, index): Flying => {
    const which = 400 + index;
    const dice = (salt: number): number => chance(strike.number, which, salt);
    const shed = of.sheds[Math.floor(dice(7) * of.sheds.length)]!;
    const { long, wide, falls } = THROWN.sheds.of[shed];
    const { flight, born } = thrownBy(throwing, THROWN.sheds, falls, which);
    const lands = landsAfter(flight, strike.normal, lasts);
    const colour = shedColour(shed, of.blades, dice(8));
    const axis = normalize([dice(9) - 0.5, dice(10) - 0.5, dice(11) - 0.5]);
    const shown = (age: number): Puff => {
      const flying = Math.min(age, lands);
      const turn = tumbles * flying * (0.5 + dice(12));
      const lying = rotateAround(scale(flight.up, long), axis, turn);
      return { kind: 'sliver', at: flownAt(flight, flying), along: lying, wide, strength: 1 - smoothstep(lands, lands + THROWN.pieces.lies, age), heat: turn, own: dice(13), colour, grain: long };
    };
    return { born, lasts: lands + THROWN.pieces.lies, shown };
  });
}

function rings({ strike, of, gives, amount, wind }: Throwing): readonly Flying[] {
  const { runs, lasts, arcs, high, wide, covers, looseFrom, boundUntil } = THROWN.rings;
  const strength = covers * amount * smoothstep(looseFrom * 0.6, 1, gives.grains) * (1 - smoothstep(0, boundUntil, gives.holds)) * liftedShare(of.grains, of.weighs, gives.holds, wind, strike.pull);
  if (strength < 0.02) return [];
  const colour = darkened(matterColour(of.of, strike.earth, MATTER_TINTS.powders.grains * gives.dry), gives.dark);
  const ahead = normalize(tangentPart(strike.along, strike.normal));
  return Array.from({ length: arcs }, (_, index): Flying => {
    const out = rotateAround(ahead, strike.normal, (2 * Math.PI * (index + 0.5)) / arcs);
    const along = cross(strike.normal, out);
    const shown = (age: number): Puff => {
      const gone = age / lasts;
      const radius = strike.spread + runs * age;
      return { kind: 'grains', at: add(strike.at, add(scale(out, radius), scale(strike.normal, high))), along: scale(along, radius * Math.tan(Math.PI / arcs) * 1.15), wide: between(wide, gone), strength: strength * smoothstep(0, 0.1, gone) * (1 - gone) ** 1.5, heat: 0, own: chance(strike.number, 500 + index, 1), colour, grain: of.grains };
    };
    return { born: strike.since, lasts, shown };
  });
}

function throwingsOf(strike: Strike): readonly Throwing[] {
  const wind = airOver(strike);
  return mattersIn(strike.matter).flatMap(([name, amount]) => {
    if (name === 'water') return [];
    const of: Thrown = GROUND_THROWN[name];
    return [{ strike, of, gives: yieldOf(of, strike.place), amount, wind }];
  });
}

export interface Sheet {
  readonly force: number;
  readonly thick: number;
  readonly grain: number;
  readonly colour: Vec3;
  readonly sward: number;
}

const NO_SHEET: Sheet = { force: 0, thick: 0, grain: 0, colour: [0, 0, 0], sward: 0 };

export function sheetOf(strike: Strike): Sheet {
  const { force, matter: { water = 0 } } = strike;
  if (water > 0) return { ...NO_SHEET, force: force * water, thick: 1 };
  const { lowest, thinnest, sward: { high, thick: matted, tornBy, tone } } = THROWN.sheet;
  const torn = smoothstep(...tornBy, airOver(strike)) * matted;
  const shares = throwingsOf(strike).map((throwing) => {
    const blades = throwing.of.sward * torn;
    return { throwing, blades: throwing.amount * blades, thick: throwing.amount * Math.max(blades, sprayed(throwing)) };
  });
  const thick = shares.reduce((sum, each) => sum + each.thick, 0);
  if (thick < thinnest) return NO_SHEET;
  const mean = (valueOf: (throwing: Throwing) => Vec3): Vec3 => shares.reduce((sum: Vec3, each) => add(sum, scale(valueOf(each.throwing), each.thick / thick)), [0, 0, 0]);
  const sward = shares.reduce((sum, each) => sum + each.blades, 0) / thick;
  const soil = mean(({ of, gives }) => darkened(matterColour(of.of, strike.earth, MATTER_TINTS.powders.grains * gives.dry), gives.dark));
  const green = mean(({ of }) => shedColour('blade', of.blades, tone));
  const [grain] = mean(({ of }) => [of.grains, 0, 0]);
  return { force: force * (lowest + (1 - lowest) * thick) * (1 - sward * (1 - high)), thick, grain, colour: mix(soil, green, sward), sward };
}

function thrownFrom(strike: Strike): readonly Flying[] {
  if (airOver(strike) < THROWN.air.still) return [];
  return throwingsOf(strike).flatMap((throwing) => [pieces, dust, sheds, rings].flatMap((layer) => layer(throwing)));
}

export function createThrown(): (strikes: readonly Strike[], now: number) => readonly Puff[] {
  const known = new WeakMap<Strike, readonly Flying[]>();
  const flyingOf = (strike: Strike): readonly Flying[] => {
    const kept = known.get(strike);
    if (kept) return kept;
    const made = thrownFrom(strike);
    known.set(strike, made);
    return made;
  };
  return (strikes, now) => strikes.flatMap((strike) => flyingOf(strike)
    .filter(({ born, lasts }) => now >= born && now < born + lasts)
    .map(({ born, shown }) => shown(now - born)));
}
