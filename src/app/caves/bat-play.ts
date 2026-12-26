/** @central Brings the red bats, the caves and the being together. It says where bats live: in every chamber whose climate is in BAT_PLAY.climates, up to the middle of the way to the next. It tells the bats where he stands and what is rock, and tells him which of them are on their way to him. */
import { type BatDoor, type Bats, type BatSqueak, BAT, createBats, placeOf, shownOf } from '../../engine/life/index.ts';
import { distanceBetween, dot, normalize, type Restore, scale, sub, add, type Vec3 } from '../../engine/math/index.ts';
import type { Dodging, WalkerState } from '../../engine/physics/index.ts';
import { type CaveSpace, type CaveTunnel, CHAMBERS, type ClimateName, type Sight } from '../../engine/world/index.ts';

export const BAT_PLAY = { climates: ['lagoon'] as readonly ClimateName[], noticedWithin: 9, upInCleft: 0.45, outOfCleft: 3 } as const;

export interface HeardBat extends Omit<BatSqueak, 'at'> {
  readonly at: Vec3;
}

export interface BatPlay {
  readonly step: (walker: WalkerState, isOnFoot: boolean, seconds: number) => void;
  readonly each: Bats['each'];
  readonly rows: Bats['rows'];
  readonly heard: () => readonly HeardBat[];
  readonly keep: () => Restore;
}

export const batsLiveAt = (depth: number): boolean => BAT_PLAY.climates.includes(CHAMBERS[Math.round(Math.max(0, Math.min(CHAMBERS.length - 1, depth)))]!.climate);

export const batDoorsOf = (clefts: readonly CaveTunnel[]): readonly BatDoor[] => clefts.map(({ points, height }) => {
  const [mouth, inside] = points as readonly [Vec3, Vec3];
  const outside = add(mouth, scale(normalize(sub(mouth, inside)), BAT_PLAY.outOfCleft));
  return [outside, ...points].map((point) => add(point, [0, height * BAT_PLAY.upInCleft, 0])).reverse();
});

export function createBatPlay(space: Pick<CaveSpace, 'worldOf' | 'localOf'>, { clearShare }: Pick<Sight, 'clearShare'>, livesAt: (place: Vec3) => boolean, clefts: readonly CaveTunnel[], dodging: Pick<Dodging, 'beware'>): BatPlay {
  const bats = createBats({
    clearMetres: (from, way, most) => most * clearShare(space.worldOf(from), space.worldOf(add(from, scale(way, most)))),
  }, batDoorsOf(clefts));
  const directionOf = ({ position, forward }: WalkerState): Vec3 => {
    const [x, , z] = sub(space.localOf(add(position, scale(forward, 0.1))), space.localOf(position));
    return normalize([x, 0, z]);
  };
  return {
    each: bats.each,
    rows: bats.rows,
    heard: () => bats.squeaks().map((squeak) => ({ ...squeak, at: space.worldOf(squeak.at) })),
    keep: bats.keep,
    step: (walker, isOnFoot, seconds) => {
      const isQuarry = isOnFoot && livesAt(walker.position);
      bats.step(isQuarry ? { feet: space.localOf(walker.position), ahead: directionOf(walker), speed: walker.speed } : undefined, seconds);
      const near = bats.each().map((bat) => ({ bat, at: space.worldOf(placeOf(bat)) })).filter(({ bat, at }) => shownOf(bat) > 0 && distanceBetween(at, walker.position) < BAT_PLAY.noticedWithin);
      dodging.beware(near.filter(({ bat }) => dot(sub(bat.line, bat.at), bat.way) > -bat.pace).map(({ bat, at }) => ({ at, velocity: scale(sub(space.worldOf(add(bat.at, bat.way)), space.worldOf(bat.at)), bat.pace), reach: BAT.reach })));
    },
  };
}
