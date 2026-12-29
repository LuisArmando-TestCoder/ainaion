/** @central The paths of a country as the rest of the engine asks for them. `metres` is how far a place lies from the middle of the nearest path, answered alike for what grows and for what the card paints; under a bridge there is no path; it is below 0 outside the country, where the winding level lines of the wood go on. A path that comes to a river gets a bridge from rim to rim, and how great it is follows from the gap alone (bridges/bridge-levels.ts); a loop whose bridges would break a rule of bridges/bridge-rules.ts is not walked at all. `great` is the bridge over the great rift with the roads that lead to it; a road that ends within TRAIL_LAND.joins of a path goes on to it where that path can be seen (`isShown`), over open and dry ground, and from there on it is a path like the others. `groundOf` is what the feet find on any of them. */
import { hurried, mappedPatiently, type Patient } from '../../math/patience.ts';
import { dot, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { type Bridge, bridgeBetween, type BridgeGround, bridgeGround, type BridgeLand, keepsClearOfPath, keepsRulesPatiently, metresFromDeck, standsClear } from '../bridges/index.ts';
import { heightOf, type PlanetRecipe, type Reading, twin } from '../planet-recipe.ts';
import { countryWgsl, directionIn, flatIn } from '../rivers/country.ts';
import { joinWayPatiently } from './joined-way.ts';
import { type LineIndex, lineIndexOf, type LinePoint } from '../rivers/line-index.ts';
import type { RiverLand } from '../rivers/river-land.ts';
import type { Flat } from '../woodland/stream.ts';
import { crossingsOf, type GapNear, TRAIL_LOOPS, type TrailCrossing, type TrailWeb, walkTrailsPatiently } from './trail-loops.ts';

export const TRAIL_LAND = { reach: 8, elsewhere: -1, joins: 160, offRims: 3, offBridges: 2 } as const;

export interface TrailLand {
  readonly metres: Reading;
  readonly rowsOf: (seed: number) => Float32Array<ArrayBuffer>;
  readonly layPatiently: (seed: number) => Patient<unknown>;
  readonly webOf: (seed: number) => TrailWeb;
  readonly pathsOf: (seed: number) => readonly (readonly Vec3[])[];
  readonly bridgesOf: (seed: number) => readonly Bridge[];
  readonly roadsOf: (seed: number) => readonly (readonly Vec3[])[];
  readonly isClearOfBridges: (up: Vec3, metres: number, seed: number) => boolean;
  readonly metresFromBridges: (up: Vec3, seed: number) => number;
  readonly groundOf: (seed: number) => BridgeGround;
}

export interface TrailCountry {
  readonly startsAt: (seed: number) => Vec3;
  readonly isOpen: (up: Vec3) => boolean;
  readonly overHeight: number;
  readonly clearings?: Reading;
  readonly isShown?: (up: Vec3) => boolean;
  readonly great?: { readonly bridge: Bridge; readonly roads: () => Patient<readonly (readonly Vec3[])[]> };
}

interface Laid {
  readonly web: TrailWeb;
  readonly index: LineIndex;
  readonly bridges: readonly Bridge[];
  readonly paths: readonly (readonly Vec3[])[];
  readonly roads: readonly (readonly Vec3[])[];
}

const f = (value: number): string => value.toFixed(7);

const thinned = (line: readonly Flat[]): readonly Flat[] => line.filter((_, index) => index % TRAIL_LOOPS.keeps === 0 || index === line.length - 1);

function dryStretches(line: readonly Flat[], gapAt: (at: Flat) => GapNear | undefined): readonly (readonly Flat[])[] {
  const crossings = crossingsOf(line, gapAt);
  const starts = [0, ...crossings.map(({ to }) => line.indexOf(to))];
  const ends = [...crossings.map(({ from }) => line.indexOf(from) + 1), line.length];
  return starts.map((start, index) => line.slice(start, ends[index]));
}

export function trailsIn({ startsAt, isOpen, overHeight, clearings, isShown = () => true, great }: TrailCountry, rivers: RiverLand, ground: Pick<PlanetRecipe, 'terrain' | 'landforms'>): TrailLand {
  const { country } = rivers;
  const { radius, half } = country;
  const settled = heightOf(ground);
  const kept = new Map<number, Laid>();
  const flatWay = (toward: Vec3): Flat => {
    const [x, z] = [dot(toward, country.ahead), dot(toward, country.aside)];
    const long = Math.max(Math.hypot(x, z), 1e-6);
    return [x / long, z / long];
  };
  const gapAt = (at: Flat, seed: number): GapNear | undefined => {
    const up = directionIn(country, at);
    const water = rivers.riverAt(up, seed);
    return water && { toEdge: water.toRim, along: flatWay(water.toward) };
  };
  const isInside = (flat: Flat | undefined): flat is Flat => flat !== undefined && Math.max(Math.abs(flat[0]), Math.abs(flat[1])) < half;
  function* layPatiently(seed: number): Patient<Laid> {
    const known = kept.get(seed);
    if (known) return known;
    yield* rivers.layPatiently(seed);
    const heightAt = (at: Flat): number => settled(...scale(directionIn(country, at), radius), seed);
    const dryPaths = (line: readonly Flat[]): readonly (readonly Flat[])[] => dryStretches(line, (at) => gapAt(at, seed));
    const waysOf = (line: readonly Flat[]): readonly (readonly Vec3[])[] => dryPaths(line).map((stretch) => stretch.map((at) => directionIn(country, at)));
    const bridgeOver = ({ from, to }: TrailCrossing): Bridge => {
      const [low, high] = [from, to].map((at) => scale(directionIn(country, at), radius + heightAt(at))) as [Vec3, Vec3];
      const middle: Flat = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      return bridgeBetween(low, high, Math.max(1, (heightAt(from) + heightAt(to)) / 2 - heightAt(middle)));
    };
    const greatOnes = great ? [great.bridge] : [];
    const land: Omit<BridgeLand, 'paths'> = {
      radiusAt: (up) => radius + settled(...scale(up, radius), seed),
      toWater: (up) => rivers.riverAt(up, seed)?.toBank ?? Infinity,
      toRim: (up) => rivers.riverAt(up, seed)?.toRim ?? Infinity,
      falls: rivers.fallsOf(seed).map(({ lip }) => normalize(lip)),
    };
    const trodden: (readonly Vec3[])[] = [];
    const web = yield* walkTrailsPatiently({
      seed,
      heightAt,
      overHeight,
      start: flatIn(country, startsAt(seed)) ?? [0, 0],
      isOpen: (at) => Math.max(Math.abs(at[0]), Math.abs(at[1])) < half && isOpen(directionIn(country, at)),
      gapAt: (at) => gapAt(at, seed),
      clearedAt: (at) => clearings?.measure(directionIn(country, at), seed) ?? 0,
      *mayBridge(line, wet, { crossings }) {
        const standing = [...crossings.map(bridgeOver), ...greatOnes];
        const mine = waysOf(line);
        yield;
        if (!standing.every((bridge) => keepsClearOfPath(bridge, mine))) return false;
        const fresh = wet.map(bridgeOver);
        const paths = [...trodden, ...mine];
        for (const bridge of fresh) {
          if (!(yield* keepsRulesPatiently(bridge, [...standing, ...fresh], { ...land, paths }))) return false;
        }
        trodden.push(...mine);
        return true;
      },
    });
    const bridges = web.crossings.map(bridgeOver);
    const stops = web.loops.flatMap(({ line }) => line).map((at) => ({ at }));
    const isFree = (at: Flat, metres: number): boolean => {
      const up = directionIn(country, at);
      return isInside(at) && heightAt(at) > ground.terrain.seaLevel && (gapAt(at, seed)?.toEdge ?? Infinity) > TRAIL_LAND.offRims + metres && bridges.every((bridge) => standsClear(bridge, up, TRAIL_LAND.offBridges + metres));
    };
    function* linkOf(road: readonly Vec3[]): Patient<readonly Flat[] | undefined> {
      const [before, last] = road.slice(-2).map((at) => flatIn(country, normalize(at)));
      if (!before || !isInside(last)) return undefined;
      const near = stops.filter(({ at }) => Math.hypot(at[0] - last[0], at[1] - last[1]) < TRAIL_LAND.joins && isShown(directionIn(country, at)));
      return yield* joinWayPatiently({ at: last, leaves: [last[0] - before[0], last[1] - before[1]] }, near, { isFree, seed });
    }
    const dry = (yield* mappedPatiently(web.loops, ({ line }) => dryPaths(line), 1)).flat();
    const links: (readonly Flat[])[] = [];
    const roads: (readonly Vec3[])[] = [];
    for (const road of great ? yield* great.roads() : []) {
      const link = yield* linkOf(road);
      if (link) links.push(link);
      roads.push(link ? [...road, ...link.slice(1).map((at) => scale(directionIn(country, at), radius + heightAt(at)))] : road);
    }
    const made = { web, roads, paths: dry.map((line) => line.map((at) => directionIn(country, at))), bridges: [...bridges, ...greatOnes], index: lineIndexOf('Trail', [...dry, ...links].map((line) => thinned(line).map(([x, z]): LinePoint => [x, z, 0, 0, 0, 0, 0, 0])), TRAIL_LAND.reach, () => 0, { means: [2, 7] }) };
    kept.set(seed, made);
    return made;
  }
  const foundFor = (seed: number): Laid => kept.get(seed) ?? hurried(layPatiently(seed));
  return {
    rowsOf: (seed) => foundFor(seed).index.rows,
    layPatiently,
    webOf: (seed) => foundFor(seed).web,
    roadsOf: (seed) => foundFor(seed).roads,
    pathsOf: (seed) => foundFor(seed).paths,
    bridgesOf: (seed) => foundFor(seed).bridges,
    metres: twin('trailMetresIn', (up, seed) => {
      const flat = flatIn(country, up);
      return isInside(flat) ? (foundFor(seed).index.near(...flat)?.metres ?? TRAIL_LAND.reach) : TRAIL_LAND.elsewhere;
    }, (seed) => `
${countryWgsl(country, 'flatForTrails')}
${foundFor(seed).index.wgsl}
fn trailMetresIn(up: vec3f) -> f32 {
  let place = flatForTrails(up);
  if (max(abs(place.x), abs(place.y)) >= ${f(half)}) {
    return ${f(TRAIL_LAND.elsewhere)};
  }
  return min(nearTrail(place).metres, ${f(TRAIL_LAND.reach)});
}
`),
    isClearOfBridges: (up, metres, seed) => foundFor(seed).bridges.every((bridge) => standsClear(bridge, up, metres)),
    metresFromBridges: (up, seed) => foundFor(seed).bridges.reduce((least, bridge) => Math.min(least, metresFromDeck(bridge, up)), Number.POSITIVE_INFINITY),
    groundOf: (seed) => bridgeGround(foundFor(seed).bridges),
  };
}
