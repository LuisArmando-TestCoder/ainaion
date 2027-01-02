/** @central The fringe of anything woven: the ends of its threads, twisted into tassels. `fringeAlong` sets one tassel beside the other along the edges that are given and says for each where it hangs, which way it leaves the cloth and by which chance it differs from the next. They are ordered so that the first half, the first quarter and so on are spread evenly over every edge. So from afar fewer of them are drawn and each grows wider for those that went, and the fringe never gets thinner or bald: `thinnedFringe` says how many steps of halving an eye asks for, and `FRINGE_WGSL` gives each its width on the way from one step to the next. */
import { f } from '../../math/wgsl-values.ts';

export const FRINGE = { narrowest: 1.6, mostHalved: 4 } as const;

export interface FringedEdge {
  readonly from: readonly [across: number, down: number];
  readonly to: readonly [across: number, down: number];
  readonly out: readonly [across: number, down: number];
}

export interface Tassel {
  readonly at: readonly [across: number, down: number];
  readonly out: readonly [across: number, down: number];
  readonly edge: number;
  readonly chance: number;
  readonly outlasts: number;
}

const GOLDEN = 0.6180339887;

const halvingsOf = (place: number): number => {
  let halvings = 0;
  while (halvings < FRINGE.mostHalved && place % 2 ** (halvings + 1) === 0) halvings++;
  return halvings;
};

export function fringeAlong(edges: readonly FringedEdge[], apart: number): readonly Tassel[] {
  const all = edges.flatMap(({ from, to, out }, edge) => {
    const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / apart));
    return Array.from({ length: count }, (_, place): Tassel => {
      const share = (place + 0.5) / count;
      return { at: [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share], out, edge, chance: ((place + edge * 37 + 1) * GOLDEN) % 1, outlasts: halvingsOf(place) };
    });
  });
  return all.toSorted((a, b) => b.outlasts - a.outlasts);
}

export const thinnedFringe = (wide: number, metresPerPixel: number): number => Math.min(FRINGE.mostHalved, Math.max(0, Math.log2((FRINGE.narrowest * metresPerPixel) / wide)));

export const tasselsLeft = (tassels: readonly Tassel[], halvings: number): number => tassels.filter(({ outlasts }) => outlasts >= Math.floor(halvings)).length;

export const FRINGE_WGSL = `
fn tasselGrows(outlasts: f32, halvings: f32) -> f32 {
  let step = min(floor(halvings), ${f(FRINGE.mostHalved)});
  let onward = halvings - step;
  return exp2(step) * select(select(1.0 + onward, 1.0 - onward, outlasts < step + 0.5), 0.0, outlasts < step - 0.5);
}
`;
