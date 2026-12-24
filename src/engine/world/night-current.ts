/** @central The slow air the medusas ride. It is a sum of Beltrami flows, which solve the Navier-Stokes equations as they stand: the air swirls everywhere, and nowhere does it pile up or run out, so what it carries is never swept into one spot. */
import type { Vec3 } from '../math/vec3.ts';

export const NIGHT_CURRENT = {
  eddies: [
    { metres: 210, pace: 0.46, turnsIn: 190 },
    { metres: 84, pace: 0.3, turnsIn: 97 },
  ],
  strengths: [1, 0.82, 0.64],
} as const;

const TAU = 2 * Math.PI;

export function nightCurrentAt([x, y, z]: Vec3, seconds: number): Vec3 {
  const [a, b, c] = NIGHT_CURRENT.strengths;
  let [flowX, flowY, flowZ] = [0, 0, 0];
  for (const { metres, pace, turnsIn } of NIGHT_CURRENT.eddies) {
    const wave = TAU / metres;
    const turn = (TAU * seconds) / turnsIn;
    const [across, above, along] = [x * wave + turn, y * wave - turn * 0.8, z * wave + turn * 0.6];
    flowX += pace * (a * Math.sin(along) + c * Math.cos(above));
    flowY += pace * (b * Math.sin(across) + a * Math.cos(along));
    flowZ += pace * (c * Math.sin(above) + b * Math.cos(across));
  }
  return [flowX, flowY, flowZ];
}
