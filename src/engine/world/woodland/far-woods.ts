/** @central The woods as they are seen from far away. Beyond the plots that are grown tree by tree, a coarse grid says where groves stand, of which kind and how tall, by the same country, clearings, paths and ages as the trees nearby, and as far from what is built. A grove is a few trees that are drawn as one picture, so a kilometre of forest costs no more than one plant close by. */
import { type Patient, mappedPatiently } from '../../math/patience.ts';
import { distanceBetween, dot, scale, type Vec3 } from '../../math/vec3.ts';
import { type Cell, createCellGrid } from '../cell-grid.ts';
import type { ElementRule } from '../placement-rules.ts';
import { ageAt, GROWN_UP, statureAt } from '../plant-age.ts';
import { diceOf } from '../sanctuary-plan.ts';
import { HABITAT, type Sowing, type WoodName } from './habitats.ts';
import { tallestAt } from './tall-groves.ts';
import { pleases, type Site } from './sowing.ts';
import { GROWN_BODIES } from './wayside.ts';

export const FAR_WOODS = { plotMetres: 40, across: 4, within: 1000, tendsAfter: 30, placesKept: 6, salt: 97, leastShare: 0.3, offTrail: 6, offBuilt: 6, remembers: 6000, stride: 8, surveys: 64, kinds: ['oldTree', 'conifer', 'autumn', 'golden', 'crimsonOak', 'amberOak'] } as const;

export type FarKind = (typeof FAR_WOODS.kinds)[number];

export interface Grove {
  readonly kind: FarKind;
  readonly foot: Vec3;
  readonly up: Vec3;
  readonly tall: number;
  readonly wide: number;
  readonly crownFrom: number;
  readonly own: number;
}

export interface FarPlot {
  readonly middle: Vec3;
  readonly reach: number;
  readonly groves: readonly Grove[];
}

export interface FarFields {
  readonly seed: number;
  readonly radius: number;
  readonly wooded: readonly WoodName[];
  readonly ruleOf: (wood: WoodName, kind: string) => ElementRule | undefined;
  readonly shareOf: (wood: WoodName, up: Vec3) => number;
  readonly layeredAt: (kind: string, up: Vec3) => number;
  readonly opennessAt: (up: Vec3) => number;
  readonly inGrove: (up: Vec3) => number;
  readonly trailMetres: (up: Vec3) => number;
  readonly groundAt: (up: Vec3) => number;
}

export interface FarWoods {
  readonly plotsNear: (up: Vec3) => readonly number[];
  readonly grownAt: (plot: number) => FarPlot | undefined;
  readonly growAround: (up: Vec3, isWanted: () => boolean) => Patient<void>;
}

const isFarKind = (kind: string): kind is FarKind => (FAR_WOODS.kinds as readonly string[]).includes(kind);
const farSown = (wood: WoodName): readonly (readonly [FarKind, Sowing])[] => Object.entries(HABITAT[wood].sown).filter((entry): entry is [FarKind, Sowing] => isFarKind(entry[0]));

export function createFarWoods({ seed, radius, wooded, inGrove, ruleOf, shareOf, layeredAt, opennessAt, trailMetres, groundAt }: FarFields): FarWoods {
  const { plotMetres, across, within, salt, leastShare, offTrail, remembers, stride, surveys, placesKept } = FAR_WOODS;
  const grid = createCellGrid(Math.max(4, Math.round((radius * Math.PI) / 2 / plotMetres)));
  const cells = new Map<number, Cell>();
  const known = new Map<number, FarPlot>();
  const around = new Map<number, readonly number[]>();
  const indexOf = (cell: Cell): number => {
    const index = grid.indexOf(cell);
    cells.set(index, cell);
    return index;
  };
  const middleOf = (plot: number): Vec3 => grid.pointIn(cells.get(plot)!, 0.5, 0.5);
  const besides = (plot: number): readonly number[] => {
    const found = around.get(plot) ?? [[-0.5, 0.5], [1.5, 0.5], [0.5, -0.5], [0.5, 1.5]].map(([aside, down]) => indexOf(grid.cellOf(grid.pointIn(cells.get(plot)!, aside!, down!))));
    around.set(plot, found);
    return found;
  };

  const groveAt = (plot: number, square: number): Grove | undefined => {
    const dice = diceOf(seed + salt + square, plot);
    const [aside, down, keeps, which, grows, own] = [dice(), dice(), dice(), dice(), dice(), dice()] as const;
    const up = grid.pointIn(cells.get(plot)!, ((square % across) + aside) / across, (Math.floor(square / across) + down) / across);
    const { wood, share } = wooded.map((name) => ({ wood: name, share: shareOf(name, up) })).reduce((most, one) => (one.share > most.share ? one : most));
    if (share < Math.max(leastShare, keeps)) return undefined;
    if (share * opennessAt(up) < Math.max(leastShare, keeps) || trailMetres(up) < offTrail) return undefined;
    const spot = scale(up, radius);
    const site: Site = { x: spot[0], y: spot[1], z: spot[2], toTrail: offTrail, toTrunk: offTrail, light: 1, wet: 0, slope: 0 };
    const weighed = farSown(wood).map(([kind, sown]) => ({ kind, sown, weight: sown.perSquare * pleases(sown.likes, site) * layeredAt(kind, up) }));
    const whole = weighed.reduce((sum, { weight }) => sum + weight, 0);
    if (whole <= 0) return undefined;
    const wanted = which * whole;
    const chosen = weighed.reduce<{ readonly sum: number; readonly one?: (typeof weighed)[number] }>(({ sum, one }, next) => ({ sum: sum + next.weight, ...(one ? { one } : wanted <= sum + next.weight ? { one: next } : {}) }), { sum: 0 }).one;
    const rule = chosen && ruleOf(wood, chosen.kind);
    if (!chosen || !rule) return undefined;
    const { kind, sown: { sizes: [least, most] } } = chosen;
    const stature = rule.habit ? statureAt(rule.habit, ageAt(spot, own, seed)) : GROWN_UP;
    const size = least + (most - least) * grows;
    const body = GROWN_BODIES[kind]!;
    return { kind, up, foot: scale(up, groundAt(up)), tall: body.tall * Math.min(size * stature.tall, tallestAt(rule, () => inGrove(up)) / rule.room.to), wide: body.aside * size * stature.wide, crownFrom: rule.room.from / rule.room.to, own };
  };

  function* grown(plot: number): Patient<FarPlot> {
    const found = yield* mappedPatiently(Array.from({ length: across * across }, (_, square) => square), (square) => groveAt(plot, square), stride);
    const groves = found.filter((grove) => grove !== undefined);
    const up = middleOf(plot);
    const heights = groves.map(({ foot }) => dot(foot, up));
    const middle = scale(up, groves.length > 0 ? (Math.min(...heights) + Math.max(...heights)) / 2 : radius);
    return { middle, reach: Math.max(0, ...groves.map(({ foot, tall, wide }) => distanceBetween(foot, middle) + tall + 4 * wide)), groves };
  }

  const places = new Map<number, { readonly up: Vec3; readonly plots: readonly number[] }>();
  function* surveyed(at: Vec3): Patient<readonly number[]> {
    const nearest = indexOf(grid.cellOf(at));
    const up = middleOf(nearest);
    const facing = Math.cos((within + plotMetres) / radius);
    const seen = new Set([nearest]);
    let looked = 0;
    for (const plot of places.has(nearest) ? [] : seen) {
      for (const next of besides(plot)) if (!seen.has(next) && dot(middleOf(next), up) > facing) seen.add(next);
      looked += 1;
      if (looked % surveys === 0) yield;
    }
    const place = places.get(nearest) ?? { up, plots: [...seen] };
    places.delete(nearest);
    places.set(nearest, place);
    if (places.size > placesKept) places.delete(places.keys().next().value!);
    return place.plots;
  }
  const plotsNear = (at: Vec3): readonly number[] => {
    const known = [...places.values()];
    return known.length === 0 ? [] : known.reduce((nearest, place) => (dot(place.up, at) > dot(nearest.up, at) ? place : nearest)).plots;
  };

  return {
    plotsNear,
    grownAt: (plot) => known.get(plot),
    growAround: function* (up, isWanted) {
      if (wooded.length === 0) return;
      for (const plot of yield* surveyed(up)) {
        if (!isWanted()) return;
        const found = known.get(plot);
        known.delete(plot);
        known.set(plot, found ?? (yield* grown(plot)));
        if (found) continue;
        if (known.size > remembers) known.delete(known.keys().next().value!);
        yield;
      }
    },
  };
}
