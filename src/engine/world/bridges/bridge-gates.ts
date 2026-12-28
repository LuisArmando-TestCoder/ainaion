/** @central The gates of a fortress on a bridge. In each of its passages hangs a portcullis, a grid of iron with spiked feet. It is shut while nobody is near; it begins to rise when somebody on foot or on wing comes within GATES.opensWithin, stays up as long as anybody is there, and sinks behind the last. The picture and the feet read the same height from `lifts`, so a shut gate stops whoever it seems to stop. The iron runs in the middle of the wall, which hides all of it but the spikes when it is up. */
import { add, distanceBetween, scale, type Vec3 } from '../../math/vec3.ts';
import { type Bridge, deckAt } from './bridge-levels.ts';
import { type Part, prism, rectangle, type Span } from './bridge-parts.ts';

export const GATES = {
  opensWithin: 22,
  lift: 5.3,
  rises: 3.4,
  sinks: 1.5,
  tall: 7.5,
  clears: 0.04,
  thick: 0.32,
  bars: { every: 0.62, half: 0.075, rails: 0.8, rail: 0.06, spike: 0.34 },
} as const;

export interface Gate {
  readonly front: number;
  readonly low: number;
  readonly half: number;
}

export interface Gates {
  readonly step: (nearby: readonly Vec3[], seconds: number) => void;
  readonly lifts: () => readonly number[];
}

export function gateParts({ front, low, half }: Gate): readonly Part[] {
  const { tall, clears, bars: { every, half: thin, rails, rail, spike } } = GATES;
  const foot = low + clears;
  const count = Math.round((2 * half) / every);
  const uprights = Array.from({ length: count + 1 }, (_, index) => (index / count) * 2 * half - half).flatMap((side): readonly Part[] => [
    prism({ at: [front, foot + spike, side], plan: rectangle(thin, thin), tall: tall - spike, stone: 'iron', seen: 'whole' }),
    prism({ at: [front, foot, side], plan: rectangle(thin, thin), tall: spike, grows: [0.1, 1.25], stone: 'iron', seen: 'whole' }),
  ]);
  const across = Array.from({ length: Math.floor((tall - spike) / rails) }, (_, index) => foot + spike + 0.1 + index * rails)
    .map((height) => prism({ at: [front, height, 0], plan: rectangle(thin + 0.03, half), tall: 2 * rail, stone: 'iron', seen: 'whole', showsUnder: true }));
  return [...uprights, ...across];
}

export function gateSpan({ front, low, half }: Gate, lift: number, x: number, z: number): Span | undefined {
  if (Math.abs(x - front) > GATES.thick || Math.abs(z) > half) return undefined;
  return { low: low + lift, top: low + lift + GATES.tall };
}

export function gatesOf(bridge: Bridge, passages: readonly number[]): readonly Gate[] {
  return passages.map((front) => ({ front, low: deckAt(bridge, front), half: bridge.level.half + 0.1 }));
}

export function hangGates(standing: readonly { readonly bridge: Bridge; readonly gate: Gate }[]): Gates {
  const places = standing.map(({ bridge: { foot, ahead, up }, gate: { front, low } }) => add(foot, add(scale(ahead, front), scale(up, low))));
  let lifts: readonly number[] = places.map(() => 0);
  return {
    lifts: () => lifts,
    step: (nearby, seconds) => {
      lifts = lifts.map((lift, index) => {
        const isWanted = nearby.some((being) => distanceBetween(being, places[index]!) < GATES.opensWithin);
        return isWanted ? Math.min(GATES.lift, lift + GATES.rises * seconds) : Math.max(0, lift - GATES.sinks * seconds);
      });
    },
  };
}
