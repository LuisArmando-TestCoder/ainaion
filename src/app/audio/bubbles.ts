/** @central The sound of water is the sound of air bubbles trapped in it. A bubble rings like a small bell: its size sets the pitch (Minnaert), energy leaves it by sound and by heat, and one that rises to the surface climbs in pitch as it fades. `drawBubble` picks one the way nature spreads sizes, many small and few large. `renderWater` turns a handful of bubbles, and the slap of a limb, into samples. The model is van den Doel's, with the numbers of Moss and others, Sounding Liquids. Their loudness grows with the radius; here a little slower, `airCarriesSmall`, because high notes leave the water more easily. */
export const BUBBLE = {
  hertzTimesMetres: 3.26,
  soundLoss: 0.13,
  heatLoss: 0.0072,
  rises: 0.1,
  risingShare: 0.5,
  manySmall: 1.8,
  gentlest: 0.01,
  hardest: 0.1,
  manyGentle: 1.5,
  loudRadius: 0.01,
  airCarriesSmall: 0.75,
  fadesTo: 0.002,
  attackSeconds: 0.0004,
} as const;

export interface Bubble {
  readonly delay: number;
  readonly radius: number;
  readonly loudness: number;
  readonly rise: number;
}

export interface Slap {
  readonly level: number;
  readonly hertz: number;
  readonly seconds: number;
}

export function bubbleHertz(radius: number): number {
  return BUBBLE.hertzTimesMetres / radius;
}

export function bubbleDamping(radius: number): number {
  return BUBBLE.soundLoss / radius + BUBBLE.heatLoss * radius ** -1.5;
}

export function bubbleSeconds(radius: number): number {
  return -Math.log(BUBBLE.fadesTo) / bubbleDamping(radius);
}

function powerLaw(least: number, most: number, exponent: number, chance: number): number {
  const power = 1 - exponent;
  return (least ** power + chance * (most ** power - least ** power)) ** (1 / power);
}

export function drawBubble(delay: number, smallest: number, largest: number, random: () => number): Bubble {
  const radius = powerLaw(smallest, Math.max(largest, smallest * 1.01), BUBBLE.manySmall, random());
  const struck = powerLaw(BUBBLE.gentlest, BUBBLE.hardest, BUBBLE.manyGentle, random());
  return { delay, radius, loudness: (struck / BUBBLE.hardest) * (radius / BUBBLE.loudRadius) ** BUBBLE.airCarriesSmall, rise: random() < BUBBLE.risingShare ? BUBBLE.rises : 0 };
}

function addBubble(samples: Float32Array, rate: number, bubble: Bubble): void {
  const damping = bubbleDamping(bubble.radius);
  const turn = 2 * Math.PI * bubbleHertz(bubble.radius);
  const first = Math.floor(bubble.delay * rate);
  const last = Math.min(samples.length, first + Math.ceil(bubbleSeconds(bubble.radius) * rate));
  for (let index = first; index < last; index++) {
    const t = (index - first) / rate;
    const swell = Math.min(1, t / BUBBLE.attackSeconds);
    samples[index]! += bubble.loudness * swell * Math.sin(turn * (t + 0.5 * bubble.rise * damping * t * t)) * Math.exp(-damping * t);
  }
}

function addSlap(samples: Float32Array, rate: number, slap: Slap, random: () => number): void {
  const follow = 1 - Math.exp((-2 * Math.PI * slap.hertz) / rate);
  let held = 0;
  const count = Math.min(samples.length, Math.ceil(slap.seconds * 6 * rate));
  for (let index = 0; index < count; index++) {
    const t = index / rate;
    held += (random() * 2 - 1 - held) * follow;
    samples[index]! += slap.level * held * Math.min(1, t / BUBBLE.attackSeconds) * Math.exp(-t / slap.seconds);
  }
}

export function renderWater(rate: number, bubbles: readonly Bubble[], slap: Slap | null, random: () => number): Float32Array<ArrayBuffer> {
  const lasts = Math.max(slap ? slap.seconds * 6 : 0, ...bubbles.map((bubble) => bubble.delay + bubbleSeconds(bubble.radius)));
  const samples = new Float32Array(Math.max(1, Math.ceil(lasts * rate)));
  bubbles.forEach((bubble) => addBubble(samples, rate, bubble));
  if (slap) addSlap(samples, rate, slap, random);
  return samples;
}
