/** @central The profiles of everything that is turned or run in a building: a line of rings from the foot to the top, told as the mouldings a stonecutter names. Between two mouldings the edge is sharp, which a ring laid twice says to whoever draws it. `simplified` leaves out every ring nobody would miss at a given distance, and `roundness` says how many sides a round thing needs there, so no profile is ever drawn by hand a second time for the far view. */
export type Ring = readonly [radius: number, height: number];
export type Moulding = 'straight' | 'round' | 'hollow' | 'ogee' | 'quarter';
export type Turn = readonly [by: Moulding, radius: number, height: number];

export const MOULDINGS = { pieces: 12, hollows: 0.3, sides: [4, 40] } as const;

const STRAIGHT_PIECES = 1;
const between = (a: number, b: number, share: number): number => a + (b - a) * share;

const CURVES: Readonly<Record<Moulding, (from: Ring, to: Ring, share: number) => Ring>> = {
  straight: (from, to, share) => [between(from[0], to[0], share), between(from[1], to[1], share)],
  round: (from, to, share) => [between(from[0], to[0], share) + (Math.sin(Math.PI * share) * Math.abs(to[1] - from[1])) / 2, between(from[1], to[1], (1 - Math.cos(Math.PI * share)) / 2)],
  hollow: (from, to, share) => [between(from[0], to[0], share) - Math.sin(Math.PI * share) * Math.abs(to[1] - from[1]) * MOULDINGS.hollows, between(from[1], to[1], share)],
  ogee: (from, to, share) => [between(from[0], to[0], share * share * (3 - 2 * share)), between(from[1], to[1], share)],
  quarter: (from, to, share) => {
    const [early, late] = [Math.sin((Math.PI * share) / 2), 1 - Math.cos((Math.PI * share) / 2)];
    const isWidening = to[0] > from[0];
    return [between(from[0], to[0], isWidening ? early : late), between(from[1], to[1], isWidening ? late : early)];
  },
};

export function moulded(foot: Ring, turns: readonly Turn[]): readonly Ring[] {
  let from = foot;
  return turns.flatMap(([by, radius, height]) => {
    const [start, to]: readonly [Ring, Ring] = [from, [radius, height]];
    const pieces = by === 'straight' ? STRAIGHT_PIECES : MOULDINGS.pieces;
    from = to;
    return Array.from({ length: pieces + 1 }, (_, index) => (index === pieces ? to : CURVES[by](start, to, index / pieces)));
  });
}

export const isSharp = ([radius, height]: Ring, [nextRadius, nextHeight]: Ring): boolean => radius === nextRadius && height === nextHeight;

function awayFrom([x, y]: Ring, [ax, ay]: Ring, [bx, by]: Ring): number {
  const [alongX, alongY] = [bx - ax, by - ay];
  const square = alongX ** 2 + alongY ** 2;
  const share = square === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * alongX + (y - ay) * alongY) / square));
  return Math.hypot(x - ax - alongX * share, y - ay - alongY * share);
}

function thinned(run: readonly Ring[], misses: number): readonly Ring[] {
  if (run.length < 3) return run;
  const [first, last] = [run[0]!, run.at(-1)!];
  const away = run.map((ring) => awayFrom(ring, first, last));
  const farthest = away.indexOf(Math.max(...away));
  if (away[farthest]! <= misses) return [first, last];
  return [...thinned(run.slice(0, farthest + 1), misses).slice(0, -1), ...thinned(run.slice(farthest), misses)];
}

export function simplified(rings: readonly Ring[], misses: number): readonly Ring[] {
  const single = rings.filter((ring, index) => index === 0 || !isSharp(rings[index - 1]!, ring));
  const sharp = new Set(rings.filter((ring, index) => index + 1 < rings.length && isSharp(ring, rings[index + 1]!)));
  return thinned(single, misses).flatMap((ring) => (sharp.has(ring) ? [ring, ring] : [ring]));
}

export function roundness(radius: number, misses: number): number {
  const [fewest, most] = MOULDINGS.sides;
  if (radius <= misses) return fewest;
  return Math.min(most, Math.max(fewest, Math.ceil(Math.PI / Math.acos(1 - misses / radius))));
}
