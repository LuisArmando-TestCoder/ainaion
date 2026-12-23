import { type Rng } from '../../engine/rng/index.ts';

export const WHALE_ECHO = {
  seconds: 7,
  fallsDecibels: 60,
  bloomSeconds: 0.09,
  brightHertz: 3200,
  darkHertz: 420,
  darkensSeconds: 1.6,
} as const;

export function echoTail(sampleRate: number, random: Rng): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.floor(sampleRate * WHALE_ECHO.seconds));
  let softened = 0;
  for (let index = 0; index < samples.length; index++) {
    const at = index / sampleRate;
    const tone = WHALE_ECHO.darkHertz + (WHALE_ECHO.brightHertz - WHALE_ECHO.darkHertz) * Math.exp(-at / WHALE_ECHO.darkensSeconds);
    softened += (1 - Math.exp((-2 * Math.PI * tone) / sampleRate)) * (random() * 2 - 1 - softened);
    const fades = 10 ** ((-WHALE_ECHO.fallsDecibels * at) / WHALE_ECHO.seconds / 20) * (1 - at / WHALE_ECHO.seconds);
    samples[index] = softened * fades * (1 - Math.exp(-at / WHALE_ECHO.bloomSeconds));
  }
  return samples;
}
