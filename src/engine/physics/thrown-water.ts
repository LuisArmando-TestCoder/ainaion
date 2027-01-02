/** @central The two wings that a thrust has in the air at this moment, of water or of whatever ground it runs over, for every vessel: the last few places it struck, newest first, each with what the card needs to work out where its sheets, drops and mist have flown to (shaders/thrown-water.wgsl.ts). The first of each vessel lies under it this very moment, so the sheets begin there; where the jet leaves the vessel is told to nobody who draws. How strong, how wide and how high on either side is the strike's own word. */
import { bySource, isThrusting, underVessel } from './thrust-wake.ts';
import { sheetOf } from './thrown.ts';
import { THROWN_WATER } from '../world/thrown-water.ts';
import { scale } from '../math/vec3.ts';
import { THRUST, type Strike } from './thrust.ts';

const T = THROWN_WATER;

function inTheAir(strikes: readonly Strike[], now: number): readonly Strike[] {
  return bySource(strikes).flatMap((struck) => {
    const flying = struck.filter((strike) => now - strike.since < T.seconds && sheetOf(strike).force > T.faintest).toReversed();
    const [newest] = flying;
    return newest && isThrusting(newest, now) ? [{ ...underVessel(newest, now), number: newest.number + 1 }, ...flying] : flying;
  });
}

export function packThrownWater(strikes: readonly Strike[], now: number, target: Float32Array): Float32Array {
  const thrown = strikes.length > 0 ? inTheAir(strikes, now).slice(0, T.most) : [];
  target.set([thrown.length, THRUST.beat]);
  thrown.forEach((strike, index) => {
    const isUnder = strike.since === now;
    const next = thrown[index - 1];
    const reachesNext = next !== undefined && next.source === strike.source && next.joined && next.number === strike.number + 1;
    const { at, velocity, along, spread, pull, number, wings, share } = strike;
    const { force, thick, grain, colour, sward } = sheetOf(strike);
    target.set([...at, now - strike.since, ...velocity, force, ...scale(along, -1), spread, wings.left, wings.right, number % 1024, pull, share, thick, isUnder ? 1 : reachesNext ? 2 : 0, sward, ...colour, grain], T.header + index * T.floatsEach);
  });
  return target;
}
