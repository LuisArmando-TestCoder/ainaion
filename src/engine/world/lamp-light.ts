/** @central The warm yellow that garden lamps, pond lanterns and fireflies share, so the small lights of the night read as one family. Each scales it to its own brightness. */
export const LAMP_YELLOW = [1, 0.66, 0.2] as const;

export function lampLight(brightness: number): readonly [number, number, number] {
  return [LAMP_YELLOW[0] * brightness, LAMP_YELLOW[1] * brightness, LAMP_YELLOW[2] * brightness];
}
