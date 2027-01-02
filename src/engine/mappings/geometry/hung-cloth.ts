/** @central A cloth hung between two rails and borne down by whatever lies on it, seen from the side. Under loads that only press down, the pull along the ground is the same everywhere in the cloth, so its slope turns in each place by the weight that lies there: that is the whole law, and it holds for an empty canvas, a hammock and a sling with somebody in it. `long` is the length of the cloth from rail to rail, and how deep it hangs follows from it; `bears` says how much weight lies where, as [share of the way, weight] with straight lines between. `hungCloth` gives the line to whoever draws it, `onHungCloth` the height to whoever lies on it, so both mean one cloth. */
import { smoothstep } from '../../math/smoothstep.ts';

export type Flat2 = readonly [x: number, y: number];

export interface HungCloth {
  readonly from: Flat2;
  readonly to: Flat2;
  readonly long: number;
  readonly bears: readonly Flat2[];
}

export const HUNG_CLOTH = { steps: 32, edgeRise: 0.25, halvings: 24 } as const;

const between = (from: number, to: number, share: number): number => from + (to - from) * share;

function weightAt(bears: readonly Flat2[], share: number): number {
  const next = bears.findIndex(([at]) => at >= share);
  if (next <= 0) return (next === 0 ? bears[0] : bears.at(-1))?.[1] ?? 1;
  const [[low, one], [high, other]] = [bears[next - 1]!, bears[next]!];
  return between(one, other, (share - low) / (high - low));
}

function hangsUnder(bears: readonly Flat2[]): readonly number[] {
  const { steps } = HUNG_CLOTH;
  const weights = Array.from({ length: steps + 1 }, (_, nth) => weightAt(bears, nth / steps));
  const under = weights.map((_, nth) => weights.reduce((sum, weight, at) => sum + weight * Math.min(nth, at) * (steps - Math.max(nth, at)), 0));
  const deepest = Math.max(...under);
  return under.map((each) => each / deepest);
}

const lengthOf = (line: readonly Flat2[]): number => line.slice(1).reduce((sum, [x, y], nth) => sum + Math.hypot(x - line[nth]![0], y - line[nth]![1]), 0);

export function hungCloth({ from, to, long, bears }: HungCloth): readonly Flat2[] {
  const unders = hangsUnder(bears);
  const hanging = (sags: number): readonly Flat2[] => unders.map((under, nth): Flat2 => {
    const share = nth / HUNG_CLOTH.steps;
    return [between(from[0], to[0], share), between(from[1], to[1], share) - sags * under];
  });
  let [tight, loose] = [0, long];
  for (let halving = 0; halving < HUNG_CLOTH.halvings; halving++) {
    const sags = (tight + loose) / 2;
    if (lengthOf(hanging(sags)) < long) tight = sags;
    else loose = sags;
  }
  return hanging(tight);
}

export function onHungCloth(line: readonly Flat2[], x: number): number {
  const next = Math.max(1, line.findIndex(([at]) => at >= x));
  const [[low, one], [high, other]] = [line[next - 1]!, line[next]!];
  return between(one, other, (x - low) / (high - low));
}

export const edgeRises = (along: number, across: number): number => smoothstep(0, HUNG_CLOTH.edgeRise, Math.min(along, 1 - along)) * (2 * across - 1) ** 2;
