/** @central The magnetic field of round coils that share one axis, and the lines that run through it. A coil is told by its ends: at each `height` its winding grows by `winds`, and the windings of all ends add up to zero. The field is the exact one of a thin winding (Derby and Olbert, 2010), one inside a long winding of 1. Places are given as metres from the axis and metres up. */
import { completeElliptic } from '../math/elliptic.ts';

export interface CoilEnd {
  readonly height: number;
  readonly winds: number;
}

export interface Coils {
  readonly radius: number;
  readonly ends: readonly CoilEnd[];
}

export interface AxialPlace {
  readonly out: number;
  readonly up: number;
}

export const LINE_STEPS = { shortest: 0.4, longest: 8, shareOfDistance: 0.04, nearestAxis: 1e-4 } as const;

function fieldOfEnd(radius: number, out: number, above: number): AxialPlace {
  const across = Math.hypot(above, out + radius);
  const lean = (radius - out) / (radius + out);
  const kc = Math.hypot(above, radius - out) / across;
  return {
    out: ((radius / across) * completeElliptic(kc, 1, 1, -1)) / Math.PI,
    up: ((radius / (radius + out)) * (above / across) * completeElliptic(kc, lean * lean, 1, lean)) / Math.PI,
  };
}

export function coilField({ radius, ends }: Coils, { out, up }: AxialPlace): AxialPlace {
  const beside = Math.max(LINE_STEPS.nearestAxis, out);
  return ends.reduce((sum, { height, winds }) => {
    const field = fieldOfEnd(radius, beside, up - height);
    return { out: sum.out + winds * field.out, up: sum.up + winds * field.up };
  }, { out: 0, up: 0 });
}

function stepAt({ ends }: Coils, { out, up }: AxialPlace): number {
  const nearest = Math.min(...ends.map(({ height }) => Math.hypot(out, up - height)));
  return Math.max(LINE_STEPS.shortest, Math.min(LINE_STEPS.longest, nearest * LINE_STEPS.shareOfDistance));
}

export function fieldLine(coils: Coils, from: AxialPlace, sense: 1 | -1, endsAt: (place: AxialPlace, metres: number) => boolean): readonly AxialPlace[] {
  const moved = (place: AxialPlace, along: AxialPlace, metres: number): AxialPlace => {
    const field = coilField(coils, along);
    const share = (sense * metres) / Math.hypot(field.out, field.up);
    return { out: Math.max(LINE_STEPS.nearestAxis, place.out + field.out * share), up: place.up + field.up * share };
  };
  const line = [from];
  let [place, metres] = [from, 0];
  while (!endsAt(place, metres)) {
    const step = stepAt(coils, place);
    place = moved(place, moved(place, place, step / 2), step);
    metres += step;
    line.push(place);
  }
  return line;
}
