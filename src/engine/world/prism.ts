/** @central The one shape everything is assembled from: a prism whose two ends each have their own place and size. Four sides make a block, a wedge or a wing; eight make a box with its long edges cut off, which is what hulls are made of; ten make a tube. */
import type { Vec3 } from '../math/vec3.ts';

export const PRISM_SIDES = { block: 4, hull: 8, tube: 10 } as const;
export type PrismForm = keyof typeof PRISM_SIDES;
type Across = 'x' | 'z';

export interface PrismEnd {
  readonly at: Vec3;
  readonly half: readonly [across: number, thick: number];
}

export interface Prism<Paint extends string> {
  readonly form: PrismForm;
  readonly across: Across;
  readonly paint: Paint;
  readonly from: PrismEnd;
  readonly to: PrismEnd;
}

export const prismEnd = (x: number, y: number, z: number, across: number, thick: number = across): PrismEnd => ({ at: [x, y, z], half: [across, thick] });

const mirroredEnd = ({ at: [x, y, z], half }: PrismEnd): PrismEnd => ({ at: [-x, y, z], half });

export function withMirror<Paint extends string>(shapes: readonly Prism<Paint>[]): readonly Prism<Paint>[] {
  return shapes.flatMap((shape) => [shape, { ...shape, from: mirroredEnd(shape.from), to: mirroredEnd(shape.to) }]);
}

export function prismChain<Paint extends string>(form: PrismForm, across: Across, paint: Paint, ends: readonly PrismEnd[]): readonly Prism<Paint>[] {
  return ends.slice(1).map((to, index) => ({ form, across, paint, from: ends[index]!, to }));
}

export function prismBand<Paint extends string>({ form, across, from, to }: Prism<string>, paint: Paint, starts: number, stops: number, grows: number): Prism<Paint> {
  const between = (one: number, other: number, share: number): number => one + (other - one) * share;
  const cut = (share: number): PrismEnd => ({
    at: [between(from.at[0], to.at[0], share), between(from.at[1], to.at[1], share), between(from.at[2], to.at[2], share)],
    half: [between(from.half[0], to.half[0], share) + grows, between(from.half[1], to.half[1], share) + grows],
  });
  return { form, across, paint, from: cut(starts), to: cut(stops) };
}

export function prismTriangles(form: PrismForm): number {
  return PRISM_SIDES[form] * 2 + (PRISM_SIDES[form] - 2) * 2;
}
