/** @central The measures of a window in the walls of the rift and of the room behind it, in metres of a window of size one, which the mesh of its stone, the look through its glass and the light it throws all read. Seen from the window itself, x runs along the wall, y up from the sill and z into the wall from the face of the stone. */
export const WINDOW_SHAPE = {
  half: 0.42,
  tall: 1.25,
  stone: 0.17,
  sill: { wider: 0.1, tall: 0.13, juts: 0.15 },
  proud: 0.1,
  rooted: 0.5,
  glassAt: 0.26,
  wall: 0.42,
} as const;

export const ROOM_BEHIND = {
  floor: -0.85,
  ceiling: 2.15,
  deep: [2.5, 3.7],
  aside: [0.75, 2.1],
  between: 0.12,
  lampHangs: [0.85, 1.25],
} as const;

export interface WindowPlace {
  readonly at: readonly [x: number, y: number, z: number];
  readonly out: readonly [x: number, z: number];
  readonly size: number;
}

export const asideOf = ({ at, out }: Pick<WindowPlace, 'at' | 'out'>, x: number, z: number): number => (z - at[2]) * out[0] - (x - at[0]) * out[1];

export function roomBetween(own: WindowPlace, others: readonly WindowPlace[]): readonly [left: number, right: number] {
  const [least, most] = ROOM_BEHIND.aside;
  const sides = others.filter(({ at }) => Math.abs(at[1] - own.at[1]) < ROOM_BEHIND.ceiling - ROOM_BEHIND.floor).map(({ at }) => asideOf(own, at[0], at[2]));
  const until = (metres: readonly number[]): number => Math.max(least, Math.min(most, ...metres.map((away) => away / 2 - ROOM_BEHIND.between)));
  return [until(sides.filter((away) => away < 0).map((away) => -away)), until(sides.filter((away) => away > 0))];
}
