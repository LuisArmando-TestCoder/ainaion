/** @central The wake that a thrust leaves on water, for every vessel that hands one over. Its strikes are laid out as one path, newest first, that starts under the vessel where it is this very moment; the card draws the whole wake from that path, in `wakeWave` of shaders/sea-surface.wgsl.ts. No strike on water, no path and no cost. */
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { THRUST_WAKE } from '../world/ripple-params.ts';
import type { Ripple } from './ripples.ts';
import { THRUST, type Strike } from './thrust.ts';

const W = THRUST_WAKE;

export const wetForce = ({ force, matter }: Strike): number => force * (matter.water ?? 0);

export function bySource(strikes: readonly Strike[]): readonly (readonly Strike[])[] {
  const vessels = new Map<string, Strike[]>();
  strikes.forEach((strike) => vessels.set(strike.source, [...(vessels.get(strike.source) ?? []), strike]));
  return [...vessels.values()].toSorted((one, other) => other.at(-1)!.share - one.at(-1)!.share);
}

const nodeOf = (strike: Strike, joined: boolean): Ripple => ({ position: strike.at, born: strike.since, strength: wetForce(strike), size: joined ? 1 : 0, kind: 'wake', wide: strike.spread });

export function underVessel(strike: Strike, now: number): Strike {
  const moved = scale(strike.velocity, now - strike.since);
  return { ...strike, at: add(strike.at, moved), from: add(strike.from, moved), since: now };
}

export const isThrusting = ({ since }: Strike, now: number): boolean => now - since < THRUST.beat * THRUST.joinsWithin;

export function jetsOnWater(strikes: readonly Strike[], now: number): readonly { readonly source: string; readonly at: Vec3; readonly velocity: Vec3; readonly force: number }[] {
  const newest = new Map(strikes.map((strike) => [strike.source, strike]));
  return [...newest.values()].filter((strike) => isThrusting(strike, now) && wetForce(strike) > 0).map((strike) => ({ ...underVessel(strike, now), force: wetForce(strike) }));
}

function pathOf(strikes: readonly Strike[], now: number): Ripple[] {
  const newestFirst = strikes.toReversed();
  const [newest] = newestFirst;
  if (!newest) return [];
  const head = isThrusting(newest, now) ? [nodeOf(underVessel(newest, now), true)] : [];
  const kept = newestFirst.flatMap((strike, index) => {
    const isLast = index === newestFirst.length - 1;
    if (strike.number % W.everyStrike !== 0 && strike.joined && index > 0 && !isLast) return [];
    return [nodeOf(strike, strike.joined && !isLast)];
  });
  return [...head, ...kept];
}

export function wakesOf(strikes: readonly Strike[], now: number): readonly Ripple[] {
  if (!strikes.some((strike) => wetForce(strike) > 0)) return [];
  return bySource(strikes).flatMap((struck) => pathOf(struck, now)).slice(0, W.capacity);
}
