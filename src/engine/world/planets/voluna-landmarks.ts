/** @central The landmarks of Voluna, found in the world itself: the bridges the paths laid, the falls and rivers the water cut, and the woods, thickets and peaks the noise raised. No place is written down here, so whatever another seed or a new bridge brings is a landmark at once. Every kind is a list with the finest first. A landmark says where one stands to see it and what lies ahead; places on a path are free of trees, and places by the water stand on its dry bank. The misty coast is where the misty woods come down to the great lake, and one looks out over its water with the woods at one side; the misty woods further inland are not a coast. */
import { add, cross, distanceBetween, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { mappedPatiently, type Patient } from '../../math/patience.ts';
import type { Bridge, BridgeName } from '../bridges/index.ts';
import type { NamedPlace } from '../planet-recipe.ts';
import { directionIn, netOver, type RiverLand } from '../rivers/index.ts';
import type { TrailLand } from '../trails/index.ts';
import type { AirshipOf } from '../airship/index.ts';
import type { ChaletOf } from '../chalet/index.ts';
import { shoresPatiently, wayToLeast } from '../shore-views.ts';
import { countryAt, HABITAT } from '../woodland/habitats.ts';
import { risesAt } from '../woodland/thicket.ts';

export const VOLUNA_LANDMARKS = ['fortress', 'stone-bridge', 'arched-bridge', 'railed-bridge', 'plank-bridge', 'waterfall', 'spring', 'river', 'estuary', 'chalet', 'airship', 'golden-valley', 'autumn-crown', 'misty-coast', 'thicket', 'peak'] as const;
export type Landmark = (typeof VOLUNA_LANDMARKS)[number];
export type Landmarks = Readonly<Record<Landmark, readonly NamedPlace[]>>;

export const LANDMARK_VIEW = {
  overGround: 0.15,
  pitch: 0.06,
  bridge: { back: 6, share: 0.12, fortress: 42 },
  bank: { dry: 2, step: 1, most: 30 },
  fall: { back: 9, perDrop: 1.5, pitch: 0.1 },
  mouth: { before: 40 },
  meets: 1,
  every: 6,
  apart: { wood: 320, coast: 320, thicket: 160, peak: 420 },
  woodFrom: 8,
  most: 6,
  thicketAside: 6,
  thicketFrom: 0.12,
  slopeLooks: 40,
  bearings: 12,
  stride: 32,
} as const;

export interface LandmarkLand {
  readonly radius: number;
  readonly seaLevel: number;
  readonly heightAt: (up: Vec3, seed: number) => number;
  readonly metresFromLake: (up: Vec3) => number;
  readonly isOpen: (up: Vec3) => boolean;
  readonly rivers: RiverLand;
  readonly trails: TrailLand;
  readonly chalet: ChaletOf;
  readonly airship: AirshipOf;
}

interface Spot {
  readonly up: Vec3;
  readonly toward: Vec3;
  readonly worth: number;
}

const V = LANDMARK_VIEW;

function finest(spots: readonly Spot[], apartMetres: number, radius: number): readonly Spot[] {
  return spots.toSorted((one, other) => other.worth - one.worth).reduce<readonly Spot[]>((kept, spot) => (kept.length < V.most && kept.every(({ up }) => distanceBetween(up, spot.up) * radius > apartMetres) ? [...kept, spot] : kept), []);
}

export function landmarksIn({ radius, seaLevel, heightAt, metresFromLake, isOpen, rivers, trails, chalet, airship }: LandmarkLand): (seed: number) => Patient<Landmarks> {
  const moved = (up: Vec3, toward: Vec3, metres: number): Vec3 => normalize(add(scale(up, radius), scale(toward, metres)));
  const headingTo = (from: Vec3, to: Vec3): Vec3 => normalize(tangentPart(sub(to, from), from));

  return function* find(seed) {
    const standing = ({ up, toward }: Pick<Spot, 'up' | 'toward'>, pitch: number = V.pitch): NamedPlace => ({ up, toward: normalize(tangentPart(toward, up)), pitch, above: heightAt(up, seed) + V.overGround });
    const isDry = (up: Vec3): boolean => heightAt(up, seed) > seaLevel && (rivers.riverAt(up, seed)?.toBank ?? Infinity) >= V.bank.dry;
    const bankBeside = (water: Vec3, along: Vec3, level: number): Vec3 => {
      const aside = normalize(cross(along, water));
      const banks = [-1, 1].map((side) => Array.from({ length: V.bank.most / V.bank.step }, (_, step) => moved(water, aside, side * (step + 1) * V.bank.step)).find(isDry)).filter((up) => up !== undefined);
      return banks.toSorted((one, other) => Math.abs(heightAt(one, seed) - level) - Math.abs(heightAt(other, seed) - level))[0] ?? water;
    };

    const bridges = (name: BridgeName): readonly NamedPlace[] => {
      const before = ({ up, ahead, long, level }: Bridge): NamedPlace => {
        const back = level.name === 'fortress' ? V.bridge.fortress : V.bridge.back + V.bridge.share * long;
        return standing({ up: moved(up, ahead, -long / 2 - back), toward: ahead });
      };
      return trails.bridgesOf(seed).filter(({ level }) => level.name === name).toSorted((one, other) => other.long - one.long).map(before);
    };

    const waterfalls = yield* mappedPatiently(rivers.fallsOf(seed).toSorted((one, other) => other.drop - one.drop), ({ lip, toward, drop, pool }) => {
      const below = moved(normalize(lip), toward, V.fall.back + V.fall.perDrop * drop);
      const up = bankBeside(below, toward, pool.level);
      return standing({ up, toward: headingTo(up, normalize(lip)) }, V.fall.pitch);
    }, 1);

    const lines = rivers.netOf(seed).lines.toSorted((one, other) => other.length - one.length);
    const byRiver = (line: (typeof lines)[number], index: number): NamedPlace => {
      const [here, next] = [line[index]!, line[Math.min(line.length - 1, index + 2)]!];
      const [water, onward] = [directionIn(rivers.country, here.at), directionIn(rivers.country, next.at)];
      const up = bankBeside(water, headingTo(water, onward), here.level);
      return standing({ up, toward: headingTo(up, onward) });
    };
    const widestOf = (line: (typeof lines)[number]): number => {
      const [from, to] = [0.3, 0.85].map((share) => Math.floor(share * line.length)) as [number, number];
      return line.reduce((widest, { half }, index) => (index >= from && index <= to && half > line[widest]!.half ? index : widest), from);
    };
    const reachesSea = (line: (typeof lines)[number]): boolean => line.at(-1)!.level <= seaLevel + V.meets;

    const steps = trails.webOf(seed).loops.flatMap(({ line }) => line.slice(0, -1).map((at, index) => ({ at, next: line[index + 1]! })).filter((_, index) => index % V.every === 0));
    const onTrails = (yield* mappedPatiently(steps, ({ at, next }) => {
      const up = directionIn(rivers.country, at);
      return isDry(up) ? [{ up, toward: headingTo(up, directionIn(rivers.country, next)) }] : [];
    }, V.stride)).flat();
    const countries = yield* mappedPatiently(onTrails, (spot) => ({ spot, country: countryAt(spot.up, radius, seed) }), V.stride);
    const woods = (worthOf: (country: ReturnType<typeof countryAt>) => number): readonly NamedPlace[] =>
      finest(countries.map(({ spot, country }) => ({ ...spot, worth: worthOf(country) })).filter(({ worth }) => worth > V.woodFrom), V.apart.wood, radius).map((spot) => standing(spot));

    const beside = (yield* mappedPatiently(onTrails, ({ up, toward }) => [-1, 1].map((side): Spot => {
      const aside = scale(cross(toward, up), side);
      const [x, y, z] = scale(moved(up, aside, V.thicketAside), radius);
      return { up, toward: aside, worth: countryAt(up, radius, seed).toCrown > -V.thicketAside ? 0 : risesAt({ x, y, z }) };
    }), V.stride)).flat();

    const net = netOver(rivers.country);
    const downhill = (up: Vec3): Vec3 => wayToLeast({ up, ahead: rivers.country.ahead, metres: V.slopeLooks, radius, bearings: V.bearings }, (spot) => heightAt(spot, seed));
    const places = Array.from({ length: net.places }, (_, place) => place);
    const coasts = yield* shoresPatiently({
      radius,
      ahead: rivers.country.ahead,
      inside: (up) => HABITAT['misty coast'].inside!(countryAt(up, radius, seed)),
      metresFromWater: metresFromLake,
      isFree: (up) => isOpen(up) && isDry(up),
    }, places.map((place) => directionIn(rivers.country, net.flatOf(place))));

    const heights = (yield* mappedPatiently(places, (place) => {
      const up = directionIn(rivers.country, net.flatOf(place));
      return isOpen(up) && isDry(up) ? [{ up, toward: up, worth: heightAt(up, seed) }] : [];
    }, V.stride)).flat();

    const kinds: Readonly<Record<Landmark, () => readonly NamedPlace[]>> = {
      fortress: () => bridges('fortress'),
      'stone-bridge': () => bridges('stone'),
      'arched-bridge': () => bridges('arched'),
      'railed-bridge': () => bridges('railed'),
      'plank-bridge': () => bridges('planks'),
      waterfall: () => waterfalls,
      spring: () => lines.map((line) => byRiver(line, 0)),
      river: () => lines.map((line) => byRiver(line, widestOf(line))),
      estuary: () => lines.filter(reachesSea).map((line) => byRiver(line, Math.max(0, line.length - 1 - Math.round(V.mouth.before / distanceBetween([...line[0]!.at, 0], [...line[1]!.at, 0]))))),
      chalet: () => chalet.outlooksOf(seed).map(({ up, toward, above }) => ({ up, toward, pitch: V.pitch, above: above + V.overGround })),
      airship: () => [airship.roomsOf(seed)['airship-terrace']],
      'golden-valley': () => woods(HABITAT['golden valley'].inside!),
      'autumn-crown': () => woods(HABITAT['autumn crown'].inside!),
      'misty-coast': () => finest(coasts, V.apart.coast, radius).map((spot) => standing(spot)),
      thicket: () => finest(beside.filter(({ worth }) => worth > V.thicketFrom), V.apart.thicket, radius).map((spot) => standing(spot)),
      peak: () => finest(heights, V.apart.peak, radius).map(({ up }) => standing({ up, toward: downhill(up) })),
    };
    return Object.fromEntries(yield* mappedPatiently(VOLUNA_LANDMARKS, (kind) => [kind, kinds[kind]()] as const, 1)) as unknown as Landmarks;
  };
}
