/** @central How a whole body turns when nothing holds it, as a skater or a diver does. It has a `momentum` about each of its three axes, right, up and ahead, and that is all it has to spend: `ratesOf` divides it by how hard the body is to turn in the shape it has now, so whoever draws in spins faster and whoever opens slows down. What the limbs and the trunk already whirl by themselves is taken off what is left for the root, which is why the root follows late and why it catches up while the trunk unwinds. `steppedSpin` winds the joints, from the head down, after turn-chain.ts: the head goes first, and each joint that nears its lock takes the next one along, until the body turns as one. Inertia and momentum are for a body of one kilogram. */
import { add, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Hinge, restingChain, steppedChain, type TurnChain, turnsOf } from './turn-chain.ts';

export type AboutEach<Value> = readonly [right: Value, up: Value, ahead: Value];

export interface SpinShape {
  readonly inertia: Vec3;
  readonly whirl: Vec3;
}

export interface SpinBuild {
  readonly hinges: AboutEach<readonly Hinge[]>;
  readonly windsFullyAt: Vec3;
  readonly windsPast: number;
}

export interface Spin {
  readonly momentum: Vec3;
  readonly chains: AboutEach<TurnChain>;
}

const STILL: Vec3 = [0, 0, 0];
const forEach = <From, To>([right, up, ahead]: AboutEach<From>, made: (value: From, axis: 0 | 1 | 2) => To): AboutEach<To> => [made(right, 0), made(up, 1), made(ahead, 2)];

export const restingSpin = ({ hinges }: SpinBuild): Spin => ({ momentum: STILL, chains: forEach(hinges, restingChain) });

export const ratesOf = (momentum: Vec3, { inertia, whirl }: SpinShape): Vec3 => forEach(sub(momentum, whirl), (left, axis) => left / inertia[axis]);

export const momentumOf = (rates: Vec3, { inertia, whirl }: SpinShape): Vec3 => add(forEach(rates, (rate, axis) => rate * inertia[axis]), whirl);

export const pushedOn = (momentum: Vec3, goal: Vec3, share: number): Vec3 => add(momentum, scale(sub(goal, momentum), share));

export function windsToward(momentum: Vec3, { hinges, windsFullyAt, windsPast }: SpinBuild): Vec3 {
  return forEach(momentum, (amount, axis) => {
    const share = Math.max(-1, Math.min(1, amount / windsFullyAt[axis]));
    const reach = hinges[axis].reduce((sum, { least, most }) => sum + (share < 0 ? -least : most), 0);
    return share * reach * windsPast;
  });
}

export const steppedSpin = ({ chains }: Spin, momentum: Vec3, wishes: Vec3, { hinges }: SpinBuild, seconds: number): Spin => ({ momentum, chains: forEach(chains, (chain, axis) => steppedChain(chain, hinges[axis], wishes[axis], seconds)) });

export const windings = ({ chains }: Spin): AboutEach<readonly number[]> => forEach(chains, turnsOf);
