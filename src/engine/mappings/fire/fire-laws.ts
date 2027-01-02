/** @central How flames behave, as measured, in metres, seconds and kilowatts. Everything a fire does follows from two numbers, how wide it is and how much heat it gives off. `flameHeight` is Heskestad's correlation, L = 0.235 Q^(2/5) - 1.02 D. `gasSpeed` is McCaffrey's (NBSIR 79-1910): gas climbs at 6.84 sqrt(z) where the flame is steady, keeps 1.93 Q^(1/5) where it flickers, and slows as z^(-1/3) in the plume; the zones meet at 0.08 and 0.20 Q^(2/5). That first law is free fall upwards under the lift of gas that is 797 degrees hotter than air, `LIFTED` times the pull of the ground, less a tenth. `gasAge` is how long ago the gas at a height left the wood. A ring of swirling air is shed at the foot `puffsPerSecond` times, 1.5/sqrt(D) (Cetegen and Ahmed 1993; 0.48 sqrt(g/D) in Xia and Zhang 2018); it pinches the flame and tears its top off, and its strength is the 0.35 of the mean that McCaffrey measured. A ring rolls between the gas and the still air, so it is carried at the mean of their speeds, `edge`. The soot in it glows as Planck's law says for its heat, `glowOf`; the blue at the foot is no glow but the light of fuel that meets air before any soot has formed, as in Nguyen, Fedkiw and Jensen (2002). The cheap flow (flame.wgsl.ts) and the fluid (gpu/fire-fluid.ts) both take their numbers here, and nothing else may say how fast a fire is. */
import type { Vec3 } from '../../math/vec3.ts';

export const FIRE_LAWS = {
  airKelvin: 293,
  hotterBy: 797,
  climbs: 6.84,
  steadyBelow: 0.08,
  flickersBelow: 0.2,
  cools: { flickers: 62.9, plume: 21.6 },
  height: { heat: 0.235, width: 1.02 },
  puffs: 1.5,
  swings: 0.35,
  edge: 0.5,
  glows: { crease: 1550, tongue: 1090, tip: 880 },
  lightAcross: 0.55,
  slowerBeat: 0.53,
} as const;

const LAW = FIRE_LAWS;

export const LIFTED = LAW.hotterBy / LAW.airKelvin;

export interface Burner {
  readonly across: number;
  readonly kilowatts: number;
}

export const heatLength = (kilowatts: number): number => kilowatts ** 0.4;
export const steadyHeight = (kilowatts: number): number => LAW.steadyBelow * heatLength(kilowatts);
export const flameHeight = ({ across, kilowatts }: Burner): number => LAW.height.heat * heatLength(kilowatts) - LAW.height.width * across;
export const heatForHeight = (tall: number, across: number): number => ((tall + LAW.height.width * across) / LAW.height.heat) ** 2.5;
export const puffsPerSecond = (across: number): number => LAW.puffs / Math.sqrt(across);

export function gasSpeed(height: number, kilowatts: number): number {
  const length = heatLength(kilowatts);
  const fastest = LAW.climbs * Math.sqrt(LAW.steadyBelow * length);
  if (height < LAW.steadyBelow * length) return LAW.climbs * Math.sqrt(height);
  return height < LAW.flickersBelow * length ? fastest : fastest * Math.cbrt((LAW.flickersBelow * length) / height);
}

export function gasHotterBy(height: number, kilowatts: number): number {
  const scaled = height / heatLength(kilowatts);
  if (scaled < LAW.steadyBelow) return LAW.hotterBy;
  return scaled < LAW.flickersBelow ? LAW.cools.flickers / scaled : LAW.cools.plume / scaled ** (5 / 3);
}

export function gasAge(height: number, kilowatts: number): number {
  const steady = steadyHeight(kilowatts);
  const climbed = (2 * Math.sqrt(Math.min(height, steady))) / LAW.climbs;
  return climbed + Math.max(0, height - steady) / (LAW.climbs * Math.sqrt(steady));
}

const PLANCK = { secondConstant: 0.0143878, metres: [610e-9, 550e-9, 465e-9] } as const;

export function glowOf(kelvin: number): Vec3 {
  const shines = PLANCK.metres.map((metres) => metres ** -5 / Math.expm1(PLANCK.secondConstant / (metres * kelvin)));
  return shines.map((shine) => shine / shines[0]!) as unknown as Vec3;
}

const beat = 2 * Math.PI * puffsPerSecond(LAW.lightAcross);
export const LIGHT_BEATS = { quick: beat, slow: beat * LAW.slowerBeat } as const;
