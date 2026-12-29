/** @central Where each thing the card draws belongs, so near-first.ts can say what a spot needs: the temple, the cave mouths, the caves and the stone roots have a place and a reach, and everything else is wanted everywhere. Whatever is far from where the play begins is compiled last and does not hold the opening. */
import { MOUTH_SEEN, PASSES, type PassName, TEMPLES_SEEN } from '../engine/gpu/index.ts';
import { distanceBetween, type Vec3 } from '../engine/math/index.ts';
import { everywhere, nearFirst, type NearFirst, RIFT, type Stock } from '../engine/world/index.ts';

export const PASS_REACH = { margin: 1.5, caves: 160 } as const;

export interface PassSites {
  readonly temple: Vec3 | undefined;
  readonly caveMouth: Vec3;
  readonly rift: Vec3;
  readonly isInCaves: (spot: Vec3) => boolean;
  readonly isAmongRoots: (spot: Vec3) => boolean;
}

const around = (name: PassName, reach: number, sites: readonly Vec3[]): Stock<PassName> => ({
  name,
  reach: reach * PASS_REACH.margin,
  metresFrom: (spot) => Math.min(...sites.map((site) => distanceBetween(site, spot))),
});

export function passesByPlace({ temple, caveMouth, rift, isInCaves, isAmongRoots }: PassSites): NearFirst<PassName> {
  const underground = (name: PassName, site: Vec3, reach: number, isUnderground: (spot: Vec3) => boolean): Stock<PassName> => {
    const outside = around(name, reach, [site]);
    return { ...outside, metresFrom: (spot) => (isUnderground(spot) ? 0 : outside.metresFrom(spot)) };
  };
  const placed: readonly Stock<PassName>[] = [
    ...(temple ? [around('temples', TEMPLES_SEEN.within, [temple]), around('temple meadow', TEMPLES_SEEN.within, [temple])] : []),
    around('cave mouth', MOUTH_SEEN.within, [caveMouth, rift]),
    underground('caves', caveMouth, PASS_REACH.caves, isInCaves),
    underground('stone roots', rift, RIFT.awakens, (spot) => isInCaves(spot) || isAmongRoots(spot)),
  ];
  const withPlace = new Set(placed.map(({ name }) => name));
  return nearFirst([...placed, ...PASSES.filter((name) => !withPlace.has(name)).map(everywhere)]);
}
