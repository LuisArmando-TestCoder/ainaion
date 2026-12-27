/** @central A living valley, simulated year by year until it holds itself in balance. Height makes the rain run and gather, water and slope make the ground wet or dry, and hills throw shade. Then every guild of plants grows on what is left of the light after the taller ones have drunk theirs, for crowns that keep apart never cover the whole sky, held back by whichever is scarcest: water, warmth or nitrogen. It breathes, dies, seeds its neighbours and falls as litter, and the litter feeds the ground again. Nitrogen is never made or lost. In balance the energy caught each year equals the energy breathed out by plants and soil together, and after a storm the valley finds its way back. */
import { createMinHeap } from '../../math/min-heap.ts';

export interface Guild {
  readonly tall: number;
  readonly covers: number;
  readonly catches: number;
  readonly grows: number;
  readonly breathes: number;
  readonly dies: number;
  readonly wet: readonly [best: number, tolerates: number];
  readonly warmth: readonly [best: number, tolerates: number];
  readonly steepest: number;
  readonly hungry: number;
}

export type Guilds<Name extends string> = Readonly<Record<Name, Guild>>;

export interface Land {
  readonly side: number;
  readonly metres: number;
  readonly heights: Float32Array;
}

export interface Conditions {
  readonly wet: Float32Array;
  readonly gathers: Float32Array;
  readonly sunlit: Float32Array;
  readonly warm: Float32Array;
  readonly slope: Float32Array;
}

export interface Year {
  readonly caught: number;
  readonly breathed: number;
  readonly living: number;
  readonly litter: number;
  readonly nitrogen: number;
}

export interface Ecology<Name extends string> {
  readonly year: () => Year;
  readonly livingAt: (guild: Name) => Float32Array;
  readonly strike: (survives: (cell: number) => number) => void;
}

export const ECOLOGY = { steps: 2, seeds: 0.12, tissueNitrogen: 0.03, nitrogen: 0.5, rots: 0.45, seedbank: 1e-3, sunHeights: [[-0.7, 0.42, 0.55], [0, 0.85, 0.52], [0.75, 0.35, 0.55]], shadeSteps: 24, warmthLostPerMetre: 0.008 } as const;

const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

function gatheredRain({ side, heights }: Land): Float32Array {
  const filled = Float32Array.from(heights);
  const runsTo = new Int32Array(heights.length).fill(-1);
  const seen = new Uint8Array(heights.length);
  const open = createMinHeap<number>();
  const order: number[] = [];
  heights.forEach((height, cell) => {
    const [x, y] = [cell % side, Math.floor(cell / side)];
    if (x > 0 && y > 0 && x < side - 1 && y < side - 1) return;
    seen[cell] = 1;
    open.push(cell, height);
  });
  for (let cell = open.pop(); cell !== undefined; cell = open.pop()) {
    order.push(cell);
    const [x, y] = [cell % side, Math.floor(cell / side)];
    for (const [dx, dy] of AROUND) {
      const [nx, ny] = [x + dx, y + dy];
      const next = ny * side + nx;
      if (nx < 0 || ny < 0 || nx >= side || ny >= side || seen[next]) continue;
      seen[next] = 1;
      runsTo[next] = cell;
      filled[next] = Math.max(heights[next]!, filled[cell]! + 1e-4);
      open.push(next, filled[next]!);
    }
  }
  const rain = new Float32Array(heights.length).fill(1);
  for (const cell of order.reverse()) if (runsTo[cell]! >= 0) rain[runsTo[cell]!]! += rain[cell]!;
  return rain;
}

export function conditionsOf(land: Land): Conditions {
  const { side, metres, heights } = land;
  const at = (x: number, y: number): number => heights[Math.max(0, Math.min(side - 1, y)) * side + Math.max(0, Math.min(side - 1, x))]!;
  const lowest = heights.reduce((least, height) => Math.min(least, height), Number.POSITIVE_INFINITY);
  const gathers = gatheredRain(land);
  const each = (valueAt: (x: number, y: number, cell: number) => number): Float32Array => Float32Array.from(heights, (_, cell) => valueAt(cell % side, Math.floor(cell / side), cell));
  const grade = (x: number, y: number): readonly [number, number] => [(at(x + 1, y) - at(x - 1, y)) / (2 * metres), (at(x, y + 1) - at(x, y - 1)) / (2 * metres)];
  const slope = each((x, y) => Math.hypot(...grade(x, y)));
  const wet = each((_, __, cell) => {
    const index = Math.log((gathers[cell]! * metres) / (slope[cell]! + 0.06));
    return Math.max(0, Math.min(1, (index - 1.5) / 7));
  });
  const sunlit = each((x, y, cell) => {
    const [gx, gy] = grade(x, y);
    const flat = Math.hypot(gx, gy, 1);
    const sum = ECOLOGY.sunHeights.reduce((light, [sx, sy, sz]) => {
      for (let step = 1; step <= ECOLOGY.shadeSteps; step++) {
        const far = step * step * 0.18;
        if (at(Math.round(x + sx * far), Math.round(y + sz * far)) > heights[cell]! + (sy * far * metres) + 1) return light;
      }
      return light + Math.max(0, (-gx * sx + sy - gy * sz) / flat);
    }, 0);
    return 0.25 + (0.75 * sum) / 1.45;
  });
  return { wet, gathers, sunlit, slope, warm: each((_, __, cell) => 1 - (heights[cell]! - lowest) * ECOLOGY.warmthLostPerMetre) };
}

const fits = (value: number, [best, tolerates]: readonly [number, number]): number => Math.exp(-(((value - best) / tolerates) ** 2));

export function createEcology<Name extends string>(land: Land, conditions: Conditions, guilds: Guilds<Name>, isWater: (cell: number) => boolean): Ecology<Name> {
  const { side } = land;
  const cells = land.heights.length;
  const { steps, seeds, tissueNitrogen, nitrogen, rots, seedbank } = ECOLOGY;
  const names = (Object.keys(guilds) as Name[]).sort((one, other) => guilds[other].tall - guilds[one].tall);
  const dry = Array.from({ length: cells }, (_, cell) => cell).filter((cell) => !isWater(cell));
  const isDry = Uint8Array.from({ length: cells }, (_, cell) => (isWater(cell) ? 0 : 1));
  const neighbours = dry.map((cell) => AROUND.slice(0, 4).flatMap(([dx, dy]) => {
    const [x, y] = [(cell % side) + dx, Math.floor(cell / side) + dy];
    const next = y * side + x;
    return x < 0 || y < 0 || x >= side || y >= side || !isDry[next] ? [] : [next];
  }));
  const room = names.map((name) => Float32Array.from({ length: cells }, (_, cell) => {
    const { wet, warmth, steepest } = guilds[name];
    return fits(conditions.wet[cell]!, wet) * fits(conditions.warm[cell]!, warmth) * Math.max(0, Math.min(1, (steepest - conditions.slope[cell]!) / 0.25));
  }));
  const living = names.map(() => new Float64Array(cells));
  const litter = new Float64Array(cells);
  const soil = new Float64Array(cells);
  for (const cell of dry) {
    soil[cell] = nitrogen - names.length * seedbank * tissueNitrogen;
    for (const one of living) one[cell] = seedbank;
  }
  const seeded = new Float64Array(cells);
  const lightLeft = new Float64Array(cells);
  const step = (span: number): readonly [number, number] => {
    let [caught, breathed] = [0, 0];
    lightLeft.set(conditions.sunlit);
    names.forEach((name, which) => {
      const { covers, catches, grows, breathes, dies, hungry } = guilds[name];
      const [own, suits] = [living[which]!, room[which]!];
      const [burns, falls] = [Math.min(0.5, span * breathes), Math.min(0.5, span * dies)];
      seeded.fill(0);
      for (let index = 0; index < dry.length; index++) {
        const [cell, around] = [dry[index]!, neighbours[index]!];
        const [had, fed] = [own[cell]!, soil[cell]!];
        const light = lightLeft[cell]! * covers * (1 - Math.exp(-catches * had));
        lightLeft[cell]! -= light;
        const grown = Math.min(span * grows * light * suits[cell]! * (fed / (fed + hungry)), (fed / tissueNitrogen) * 0.5);
        const [burnt, fallen, sent] = [burns * had, falls * had, around.length > 0 ? grown * seeds : 0];
        own[cell] = had + grown - burnt - fallen - sent;
        for (const next of around) seeded[next]! += sent / around.length;
        litter[cell]! += fallen;
        soil[cell] = fed + (burnt - grown) * tissueNitrogen;
        caught += grown;
        breathed += burnt;
      }
      for (const cell of dry) own[cell]! += seeded[cell]!;
    });
    for (const cell of dry) {
      const rotted = Math.min(0.5, span * rots * (0.4 + conditions.wet[cell]!)) * litter[cell]!;
      litter[cell]! -= rotted;
      soil[cell]! += rotted * tissueNitrogen;
      breathed += rotted;
    }
    return [caught, breathed];
  };
  const sumOf = (field: Float64Array): number => field.reduce((sum, value) => sum + value, 0);
  return {
    year: () => {
      const turns = Array.from({ length: steps }, () => step(1 / steps));
      const [alive, dead] = [living.reduce((sum, field) => sum + sumOf(field), 0), sumOf(litter)];
      return { caught: turns.reduce((sum, [caught]) => sum + caught, 0), breathed: turns.reduce((sum, [, breathed]) => sum + breathed, 0), living: alive, litter: dead, nitrogen: sumOf(soil) + (alive + dead) * tissueNitrogen };
    },
    livingAt: (guild) => Float32Array.from(living[names.indexOf(guild)]!),
    strike: (survives) => {
      for (const cell of dry) for (const field of living) {
        const lost = field[cell]! * (1 - survives(cell));
        field[cell]! -= lost;
        litter[cell]! += lost;
      }
    },
  };
}
