/** @central When a height is worth a shape. A texture goes when it is too narrow for a pixel; a shape goes when it is too low for one, because until then it still changes the outline of the thing, and afterwards its light is all that is left of it, which is the work of the texture. Every form of every thing asks here, so nobody ever types a distance for one. `settles` is between how many pixels a height sinks back into the skin, `strays` how many pixels the flat faces between corners may miss the true form by, and `pixel` how wide a pixel is one metre from the lens, in metres. */
import { smoothstep } from '../../math/smoothstep.ts';

export const STANDS_OUT = { settles: [3.5, 7], strays: 2, pixel: 0.0011 } as const;

const [GONE, WHOLE] = STANDS_OUT.settles;

export const pixelFrom = (metresAway: number): number => metresAway * STANDS_OUT.pixel;

export const stillStands = (height: number, metresPerPixel: number): number => (height <= 0 ? 0 : smoothstep(GONE, WHOLE, height / metresPerPixel));
