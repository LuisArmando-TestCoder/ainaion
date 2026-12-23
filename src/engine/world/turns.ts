/** @central Angles around a circle: a whole turn, an angle brought into one turn, and the short way from one angle to another. */
export const FULL_TURN = Math.PI * 2;

export const turned = (angle: number): number => ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN;

export function angleApart(a: number, b: number): number {
  const apart = turned(a - b);
  return apart > Math.PI ? apart - FULL_TURN : apart;
}
