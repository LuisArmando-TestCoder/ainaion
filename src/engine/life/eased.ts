/** @central A number that is never set, only wanted: it moves to what is wanted along a critically damped curve, with no jump in value or in speed, and that curve can be read ahead of time. */
export interface Eased {
  readonly value: number;
  readonly change: number;
  readonly wanted: number;
}

export const atRest = (value: number): Eased => ({ value, change: 0, wanted: value });

export function eased({ value, change, wanted }: Eased, rate: number, seconds: number): Eased {
  const fade = Math.exp(-rate * seconds);
  const slope = change + rate * (value - wanted);
  return { wanted, value: wanted + (value - wanted + slope * seconds) * fade, change: (change - rate * slope * seconds) * fade };
}
