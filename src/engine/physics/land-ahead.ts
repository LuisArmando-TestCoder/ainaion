/** @central How a rider's eye goes over the land from where they are. `lookedAlong` goes from place to place and asks each floor from the height of the one before it, and inside, where a wall stands across it goes round, as a tunnel or a corridor does, and only straight on into it when there is no way round. `lookedAcross` goes sideways and inside finds the very foot of a wall, so that a bank stands still while the places that are looked at change from step to step. */
export const LAND_AHEAD = { steepest: 1, risesAtOnce: 0.9, rounds: [0, 0.2, -0.2, 0.45, -0.45, 0.8, -0.8], halvings: 5 } as const;

export type FloorAt = (along: number, across: number, near: number) => number;

export interface LookedAt {
  readonly along: number;
  readonly spot: readonly [along: number, across: number];
  readonly height: number;
}

const isWall = (rise: number, step: number): boolean => rise > LAND_AHEAD.risesAtOnce + LAND_AHEAD.steepest * step;
const steepness = (rise: number, step: number): number => Math.max(-LAND_AHEAD.steepest, Math.min(LAND_AHEAD.steepest, rise / step));

export function lookedAlong(places: readonly number[], floor: number, floorAt: FloorAt, isInside: boolean): readonly LookedAt[] {
  let [before, height, slope, heading] = [0, floor, 0, 0];
  let from: LookedAt['spot'] = [0, 0];
  return places.map((along) => {
    const step = along - before;
    const length = Math.abs(step);
    const tryAt = (bend: number): { readonly spot: LookedAt['spot']; readonly heading: number; readonly height: number } => {
      const turned = heading + bend;
      const spot = [from[0] + step * Math.cos(turned), from[1] + step * Math.sin(turned)] as const;
      return { spot, heading: turned, height: floorAt(...spot, height + slope * length) };
    };
    const straight = tryAt(0);
    const isShut = isInside && isWall(straight.height - height, length);
    const round = isShut ? LAND_AHEAD.rounds.slice(1).map(tryAt).find((tried) => !isWall(tried.height - height, length)) : undefined;
    const taken = round ?? straight;
    slope = steepness(taken.height - height, length);
    [before, height, heading, from] = [along, taken.height, taken.heading, taken.spot];
    return { along, spot: taken.spot, height };
  });
}

export function lookedAcross(places: readonly number[], floor: number, floorAt: FloorAt, isInside: boolean): readonly (readonly [across: number, height: number])[] {
  const felt: (readonly [number, number])[] = [];
  let [before, height] = [0, floor];
  for (const across of places) {
    const near = height;
    const next = floorAt(0, across, near);
    if (isInside && isWall(next - near, Math.abs(across - before))) {
      let [open, shut] = [before, across];
      for (let halving = 0; halving < LAND_AHEAD.halvings; halving++) {
        const middle = (open + shut) / 2;
        if (isWall(floorAt(0, middle, near) - near, Math.abs(middle - before))) shut = middle;
        else open = middle;
      }
      felt.push([shut, next]);
    }
    felt.push([across, next]);
    [before, height] = [across, next];
  }
  return felt;
}
