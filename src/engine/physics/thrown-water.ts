/** @central The water that a thrust has in the air at this moment, for every vessel: the last few places it struck, newest first, each with what the card needs to work out where its sheets, drops and mist have flown to (shaders/thrown-water.wgsl.ts). The first of each vessel lies under it this very moment and carries the jet itself. How strong, how wide and how high on either side is the strike's own word. */
import { bySource, isThrusting, underVessel, wetForce } from './thrust-wake.ts';
import { THROWN_WATER } from '../world/thrown-water.ts';
import { THRUST, type Strike } from './thrust.ts';

const T = THROWN_WATER;

function inTheAir(strikes: readonly Strike[], now: number): readonly Strike[] {
  return bySource(strikes).flatMap((struck) => {
    const flying = struck.filter((strike) => now - strike.since < T.seconds && wetForce(strike) > T.faintest).toReversed();
    const [newest] = flying;
    return newest && isThrusting(newest, now) ? [{ ...underVessel(newest, now), number: newest.number + 1 }, ...flying] : flying;
  });
}

export function packThrownWater(strikes: readonly Strike[], now: number, target: Float32Array): Float32Array {
  const thrown = strikes.length > 0 ? inTheAir(strikes, now).slice(0, T.most) : [];
  target.set([thrown.length, THRUST.beat]);
  thrown.forEach((strike, index) => {
    const isJet = strike.since === now;
    const next = thrown[index - 1];
    const reachesNext = next !== undefined && next.source === strike.source && next.joined && next.number === strike.number + 1;
    const { at, velocity, along, from, spread, pull, number, wings, share } = strike;
    target.set([...at, now - strike.since, ...velocity, wetForce(strike), ...along, spread, ...from, isJet ? 1 : reachesNext ? 2 : 0, wings.left, wings.right, number % 1024, pull, share, 0, 0, 0], T.header + index * T.floatsEach);
  });
  return target;
}
