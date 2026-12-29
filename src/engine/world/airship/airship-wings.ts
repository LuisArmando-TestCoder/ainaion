/** @central The soft bodies that grow out of the hull of an airship: its swept fins and the two rounded pods that hold the gondola between them. A fin is a wing: blunt in front, thin behind, round at the tip, and it widens where it leaves the hull as if it were poured from it. A pod is a lens on a rounded plan, longer in front than behind. The mesh, the feet and the camera all read these same few sums. */
import type { Span } from '../bridges/index.ts';
import type { Vec3 } from '../../math/vec3.ts';
import type { AirshipWish } from './airship-measures.ts';

export interface FinSection {
  readonly lead: number;
  readonly long: number;
  readonly middle: number;
  readonly thick: number;
}

const THICKEST = 0.4555;

export const foilAt = (along: number): number => (Math.sqrt(along) * (1 - along) ** 0.65) / THICKEST;

export function finAt({ fins: { root: [front, back], tip: [tipAhead], sits, drops, thick, half, flares } }: Pick<AirshipWish, 'fins'>, share: number): FinSection {
  const middle = (front + (tipAhead - front) * share ** 1.25 + back + (tipAhead - back) * share ** 1.6) / 2;
  const flare = Math.exp(-Math.max(0, share - flares.at) / flares.over);
  const reach = half * (1 - share) ** 0.6 * (1 + flares.wider * flare);
  return { lead: middle + reach, long: 2 * reach, middle: -sits - drops * share ** 1.4, thick: thick * Math.sqrt(1 - share ** 1.5) * (1 + flares.by * flare) };
}

export function finSpan(wish: Pick<AirshipWish, 'fins'>, x: number, z: number): Span | undefined {
  const { from, tip: [, tipAside] } = wish.fins;
  const share = (Math.abs(z) - from) / (tipAside - from);
  if (share < 0 || share >= 1) return undefined;
  const { lead, long, middle, thick } = finAt(wish, share);
  const along = (lead - x) / long;
  if (along <= 0 || along >= 1) return undefined;
  const half = thick * foilAt(along);
  return { low: middle - half, top: middle + half };
}

export function finLowAt(wish: Pick<AirshipWish, 'fins'>, x: number, z: number): number {
  const { sits, drops, from, tip: [, tipAside] } = wish.fins;
  return finSpan(wish, x, z)?.low ?? -sits - drops * ((z - from) / (tipAside - from)) ** 1.4;
}

export type PodName = keyof AirshipWish['pods']['shapes'];
export const POD_NAMES: readonly PodName[] = ['brow', 'keel'];

interface PodPlan {
  readonly middle: number;
  readonly ahead: number;
  readonly behind: number;
}

export function podPlan({ pods: { middle, shapes }, halls: { arcade }, bay }: AirshipWish, name: PodName): PodPlan {
  const [first, last] = arcade.bays;
  return { middle, ahead: (last + 1) * bay + shapes[name].ahead - middle, behind: middle - first * bay + shapes[name].behind };
}

const gaugeOf = (wish: AirshipWish, name: PodName, x: number, z: number): number => {
  const { middle, ahead, behind } = podPlan(wish, name);
  const { corners, shapes } = wish.pods;
  const [long, corner] = x > middle ? [ahead, corners.ahead] : [behind, corners.behind];
  return (Math.abs((x - middle) / long) ** corner + Math.abs(z / shapes[name].wide) ** corner) ** (1 / corner);
};

const swell = ([metres, corner]: readonly [number, number], gauge: number): number => metres * Math.sqrt(Math.max(0, 1 - gauge ** corner));

export function podSpan(wish: AirshipWish, name: PodName, x: number, z: number): Span | undefined {
  const gauge = gaugeOf(wish, name, x, z);
  const { rim, below, above } = wish.pods.shapes[name];
  return gauge < 1 ? { low: rim - swell(below, gauge), top: rim + swell(above, gauge) } : undefined;
}

export function podSpot(wish: AirshipWish, name: PodName, round: number, over: number): Vec3 {
  const { middle, ahead, behind } = podPlan(wish, name);
  const { rim, below, above, wide } = wish.pods.shapes[name];
  const [cos, sin] = [Math.cos(round), Math.sin(round)];
  const [x, z] = [middle + cos * (cos > 0 ? ahead : behind), sin * wide];
  const gauge = Math.sin(over);
  const out = gauge / gaugeOf(wish, name, x, z);
  return [middle + (x - middle) * out, over < Math.PI / 2 ? rim - swell(below, gauge) : rim + swell(above, gauge), z * out];
}
