/** @central The birdhouse city: dark pines in mist, small houses hung on their trunks, stairs that wind from one house to the next on the same tree, and bridges that joining.ts lays only where they pass clear of every trunk, every house and every other bridge. */
import { add, cross, length, normalize, scale, sub, type Vec3 } from '../../src/engine/math/vec3.ts';
import { gradientNoise3 } from '../../src/engine/world/noise.ts';
import { createSpacing } from '../../src/engine/world/plant-spacing.ts';
import { diceOf } from '../../src/engine/world/sanctuary-plan.ts';
import { type Flat, joined, type JoinRules, type Port, type Standing } from '../../src/engine/world/woodland/index.ts';
import type { Eye, Look, Wood } from './drawing.ts';
import { createParts, type Paint } from '../../src/engine/mesh/woodland/parts.ts';
import { GROW } from '../../src/engine/mesh/woodland/plants.ts';
import { mossUp, raiseTrunk, type Trunk } from '../../src/engine/mesh/woodland/trees.ts';
import type { Grounds } from './walking.ts';

export const CITY = { seed: 21, half: 26, trunksApart: 3.9, houseRoom: 1.25, lowest: 4.2, highest: 21, perTrunk: 4, stepRise: 0.2, stepTurn: 0.27 } as const;
export const BRIDGES: JoinRules = { lengths: [2.4, 9], steepest: 0.4, clears: 0.55, apart: 1.7 };

export const CITY_LOOK: Look = {
  sunWay: normalize([0.5, 0.75, 0.42]), sun: [0.03, 0.085, 0.14], sunInAir: 0.5, sunShows: 0,
  skyHigh: [0.006, 0.026, 0.044], skyLow: [0.002, 0.009, 0.015], skyShows: 1,
  mist: { thick: 0.035, tall: 30, reach: 60, aloft: 0.3, grain: 0.16 },
  lamp: [1.3, 0.5, 0.14], lampInAir: 0.0016, hours: [0, 0, 0, 1],
  tones: { shade: [0.9, 1, 1.08], middle: [0.96, 1, 1.06], light: [1.06, 1, 0.92] },
  exposure: 1.15, glow: 0.16, rich: 1.05, vignette: 0.5, wind: 0.7, shadeHalf: 34, shadeMiddle: [0, 10, 0],
};

const WOOD: Paint = [0.07, 0.042, 0.026];
const ROOF: Paint = [0.045, 0.034, 0.03];

interface House {
  readonly host: number;
  readonly angle: number;
  readonly at: Vec3;
}

const STROLL = { within: 24, fromTrunk: 0.6 } as const;
const heightAt = (x: number, z: number): number => 0.5 * gradientNoise3(x / 7, 0.5, z / 7, 3);
const outOf = (angle: number): Vec3 => [Math.cos(angle), 0, Math.sin(angle)];

export function planCity() {
  const dice = diceOf(CITY.seed, 1);
  const feet = Array.from({ length: 1400 }, (): Flat => [(dice() * 2 - 1) * CITY.half, (dice() * 2 - 1) * CITY.half]).reduce<Flat[]>((kept, at) => (Math.hypot(at[0], at[1] + 6) > 3.4 && kept.every((other) => Math.hypot(at[0] - other[0], at[1] - other[1]) > CITY.trunksApart) ? [...kept, at] : kept), []);
  const trunks = feet.map(([x, z]): Trunk => ({ foot: [x, 0.5 * gradientNoise3(x / 7, 0.5, z / 7, 3), z], tall: 27 + 8 * dice(), girth: 0.42 + 0.32 * dice() ** 2, lean: 0, leanWay: 0, bends: 0, own: dice() }));
  const spacing = createSpacing();
  const houses = trunks.flatMap(({ foot, girth }, host) => {
    const many = Math.hypot(foot[0], foot[2]) < 20 ? Math.floor(dice() * (CITY.perTrunk + 1)) : 0;
    return Array.from({ length: many }, (_, index): House => {
      const angle = dice() * 6.283;
      const y = CITY.lowest + (index + dice() * 0.6) * ((CITY.highest - CITY.lowest) / CITY.perTrunk);
      return { host, angle, at: add(foot, add(scale(outOf(angle), girth * 0.85 + 0.62), [0, y, 0])) };
    }).filter(({ at }) => trunks.every((other, index) => index === host || Math.hypot(at[0] - other.foot[0], at[2] - other.foot[2]) > other.girth + 0.95) && spacing.claims(at, { stem: CITY.houseRoom, spread: CITY.houseRoom, from: 0, to: 1 }));
  });
  const standing: readonly Standing[] = [...trunks.map(({ foot, girth }, host): Standing => ({ at: foot, radius: girth, host })), ...houses.map(({ at }, index): Standing => ({ at, radius: 0.75, host: 1000 + index, isBall: true }))];
  const ports = houses.map(({ at, angle }, index): Port => ({ kind: 'house', at: add(at, add(scale(outOf(angle), 0.1), [0, -0.62, 0])), host: 1000 + index, carries: 2 }));
  const clearOfOwn = standing.filter(({ isBall }) => isBall);
  const bridges = joined(ports, [...clearOfOwn, ...trunks.map(({ foot, girth }, host): Standing => ({ at: foot, radius: girth, host }))], BRIDGES).filter(({ from, to }) => houses[from]!.host !== houses[to]!.host);
  return { trunks, houses, ports, bridges };
}

export function growCity(): { readonly wood: Wood; readonly views: Readonly<Record<string, Eye>>; readonly counted: Readonly<Record<string, number>>; readonly grounds: Grounds } {
  const { trunks, houses, ports, bridges } = planCity();
  const dice = diceOf(CITY.seed, 2);
  const parts = createParts();
  const lamps: [number, number, number, number][] = [];
  parts.sheet(80, 80, (column, row) => {
    const [x, z] = [(column / 40 - 1) * 34, (row / 40 - 1) * 34];
    return [x, heightAt(x, z), z];
  }, () => [0.05, 0.04, 0.026]);
  trunks.forEach((trunk) => {
    raiseTrunk(parts, trunk);
    mossUp(parts, trunk, 260, 3, 1, dice);
    const [x, y, z] = trunk.foot;
    Array.from({ length: 44 }, (_, limb) => {
      const isDead = limb < 9;
      const share = isDead ? 0.2 + 0.35 * dice() : 0.55 + 0.45 * ((limb - 9) / 35);
      const [turn, reach] = [limb * 2.4 + trunk.own * 9, isDead ? 0.6 + 0.9 * dice() : 2.7 * (1.12 - share) * 1.6];
      const from: Vec3 = [x, y + share * trunk.tall, z];
      const tip = add(from, add(scale(outOf(turn), reach + trunk.girth), [0, isDead ? -0.3 : -0.18 * reach, 0]));
      parts.tube([from, add(scale(add(from, tip), 0.5), [0, 0.14 * reach, 0]), tip], (along) => 0.045 * (1.15 - along), 4, WOOD);
      if (isDead) return;
      const side: Vec3 = [-Math.sin(turn), 0, Math.cos(turn)];
      Array.from({ length: 34 }, (_, needle) => {
        const along = 0.25 + 0.78 * (needle / 34);
        const at = add(scale(from, 1 - along), scale(tip, along));
        parts.leaf({ at: add(at, [0, 0.12 * reach * Math.sin(along * 3), 0]), along: normalize(add(scale(side, needle % 2 ? 1 : -1), add(scale(outOf(turn), 0.7), [0, -0.5, 0]))), normal: [0, 1, 0], long: 0.6 * (1.25 - along), wide: 0.2, paint: [0.03, 0.05, 0.034], open: 0.5, sways: 0.3 });
      });
    });
  });
  houses.forEach(({ at, angle }, index) => {
    const [out, side] = [outOf(angle), outOf(angle + Math.PI / 2)];
    const size = 0.85 + 0.25 * dice();
    parts.board(at, out, [0, 1, 0], [0.82 * size, 0.95 * size, 0.78 * size], WOOD);
    [-1, 1].forEach((hand) => parts.board(add(at, add(scale(side, hand * 0.29 * size), [0, 0.68 * size, 0])), out, normalize(add([0, 1, 0], scale(side, hand * 0.9))), [1.12 * size, 0.05, 0.74 * size], ROOF));
    parts.board(add(at, [0, -0.53 * size, 0]), out, [0, 1, 0], [1.2 * size, 0.06, 1.05 * size], WOOD);
    parts.board(add(at, add(scale(out, -0.15), [0, -0.78 * size, 0])), normalize(add(out, [0, 0.9, 0])), side, [0.75, 0.07, 0.07], WOOD);
    const hole = add(at, add(scale(out, 0.43 * size), [0, 0.12, 0]));
    const isLit = dice() < 0.82;
    if (isLit) {
      const warm: Paint = dice() < 0.8 ? [1, 0.42, 0.13] : [1, 0.72, 0.42];
      Array.from({ length: 10 }, (_, blade) => {
        const turn = (blade / 10) * 6.283;
        const way = add(scale(side, Math.cos(turn)), [0, Math.sin(turn), 0]);
        parts.leaf({ at: hole, along: way, normal: out, long: 0.15, wide: 0.11, paint: scale(warm, 0.001), shape: 'petal', sways: 0 });
      });
      parts.leaf({ at: add(hole, scale(out, 0.03)), along: out, normal: out, long: 0.09, wide: 0, paint: warm, shape: 'spark', glow: 0.2, sways: 0 });
      lamps.push([...add(hole, scale(out, 0.18)), 0.85]);
    }
    if (index % 3 === 0 || isLit && index % 2 === 0) {
      const hung = add(at, add(scale(out, 0.5), [0, -0.95, 0]));
      parts.tube([add(hung, [0, 0.4, 0]), hung], () => 0.008, 3, WOOD);
      parts.leaf({ at: hung, along: out, normal: out, long: 0.055, wide: 0, paint: [1, 0.55, 0.2], shape: 'spark', glow: 0.3, sways: 0.02 });
      lamps.push([...hung, 0.3]);
    }
  });
  const byTrunk = trunks.map((_, host) => houses.filter((house) => house.host === host).sort((one, other) => one.at[1] - other.at[1]));
  byTrunk.forEach((own, host) => {
    const { foot, girth } = trunks[host]!;
    own.forEach((house, index) => {
      const below = own[index - 1];
      const [from, start] = below ? [below.at[1] - 0.45, below.angle + 0.95] : [foot[1], house.angle - 2];
      const rise = house.at[1] - 0.55 - from;
      const steps = Math.floor(rise / CITY.stepRise);
      const whole = ((((house.angle - 0.8 - start) % 6.283) + 6.283) % 6.283) + 6.283 * Math.max(0, Math.round((steps * CITY.stepTurn - 3.14) / 6.283));
      Array.from({ length: steps }, (_, step) => {
        const share = step / Math.max(1, steps - 1);
        const angle = start + whole * share;
        parts.board(add(foot, add(scale(outOf(angle), girth * 0.8 + 0.3), [0, from - foot[1] + rise * share, 0])), outOf(angle), [0, 1, 0], [0.6, 0.05, 0.24], WOOD);
      });
    });
  });
  bridges.forEach(({ from, to }) => {
    const [a, b] = [ports[from]!.at, ports[to]!.at];
    const [run, sag] = [length(sub(b, a)), 0.055 * length(sub(b, a))];
    const across = normalize(cross(normalize(sub(b, a)), [0, 1, 0]));
    const spot = (share: number): Vec3 => add(add(scale(a, 1 - share), scale(b, share)), [0, -4 * sag * share * (1 - share), 0]);
    Array.from({ length: Math.floor(run / 0.24) }, (_, plank) => parts.board(spot((plank + 0.5) / Math.floor(run / 0.24)), across, [0, 1, 0], [0.62, 0.035, 0.17], WOOD));
    [-1, 1].forEach((hand) => parts.tube(Array.from({ length: 9 }, (_, piece) => add(spot(piece / 8), add(scale(across, hand * 0.32), [0, 0.5, 0]))), () => 0.014, 4, WOOD));
    [0.33, 0.66].forEach((share) => parts.leaf({ at: add(spot(share), add(scale(across, 0.32), [0, 0.44, 0])), along: across, normal: across, long: 0.03, wide: 0, paint: [1, 0.6, 0.25], shape: 'spark', glow: 0.2, sways: 0.02 }));
  });
  Array.from({ length: 900 }, () => 0).forEach(() => {
    const [turn, far] = [dice() * 6.283, 24 * Math.sqrt(dice())];
    parts.leaf({ at: [Math.cos(turn) * far, 1 + 19 * dice(), Math.sin(turn) * far], along: [1, 0, 0], normal: [0, 1, 0], long: 0.008, wide: 0, paint: dice() < 0.75 ? [1, 0.5, 0.18] : [1, 0.85, 0.6], shape: 'spark', glow: 0.06 + 0.3 * dice() ** 2, sways: 1.2 });
  });
  Array.from({ length: 500 }, () => 0).forEach(() => {
    const [x, z] = [(dice() * 2 - 1) * 20, (dice() * 2 - 1) * 20];
    if (trunks.every(({ foot, girth }) => Math.hypot(x - foot[0], z - foot[2]) > girth + 0.7)) GROW.shadeFern(parts, [x, 0.5 * gradientNoise3(x / 7, 0.5, z / 7, 3), z], 0.7, dice() * 6, dice);
  });
  return {
    wood: { parts, look: CITY_LOOK, lamps },
    grounds: { heightAt, isOpen: (x, z) => Math.hypot(x, z) < STROLL.within && trunks.every(({ foot, girth }) => Math.hypot(x - foot[0], z - foot[2]) > girth + STROLL.fromTrunk) },
    views: {
      below: { from: [0, 1.7, -7.5], to: [0.6, 8.4, 4], wide: 1, focus: 11, blur: 0.12 },
      among: { from: [0, 9.5, -8], to: [0.5, 9.6, 4], wide: 0.95, focus: 9, blur: 0.2 },
    },
    counted: { trunks: trunks.length, houses: houses.length, bridges: bridges.length },
  };
}
