/** @central The one order in which things that belong to a place are made ready: what stands within its own reach of a spot comes first, nearest first, and the rest follows, nearest first. A thing with no place of its own is wanted everywhere. The spot may be where the play begins or where a journey ends, so the same order says what a destination needs before anyone steps into it. */
import type { Vec3 } from '../math/index.ts';

export interface Stock<Name extends string> {
  readonly name: Name;
  readonly reach: number;
  readonly metresFrom: (spot: Vec3) => number;
}

export interface NearFirst<Name extends string> {
  readonly near: (spot: Vec3) => readonly Name[];
  readonly far: (spot: Vec3) => readonly Name[];
  readonly isNearHeld: (spot: Vec3, isHeld: (name: Name) => boolean) => boolean;
}

export const everywhere = <Name extends string>(name: Name): Stock<Name> => ({ name, reach: Infinity, metresFrom: () => 0 });

export function nearFirst<Name extends string>(stocks: readonly Stock<Name>[]): NearFirst<Name> {
  const names = new Set(stocks.map(({ name }) => name));
  if (names.size !== stocks.length) throw new Error('Two stocks share a name, so nobody could tell which of them is held.');
  const sorted = (spot: Vec3, isWanted: (isNear: boolean) => boolean): readonly Name[] =>
    stocks
      .map(({ name, reach, metresFrom }) => ({ name, reach, metres: metresFrom(spot) }))
      .filter(({ metres, reach }) => isWanted(metres <= reach))
      .sort((a, b) => a.metres - b.metres)
      .map(({ name }) => name);
  const near = (spot: Vec3): readonly Name[] => sorted(spot, (isNear) => isNear);
  return {
    near,
    far: (spot) => sorted(spot, (isNear) => !isNear),
    isNearHeld: (spot, isHeld) => near(spot).every(isHeld),
  };
}
