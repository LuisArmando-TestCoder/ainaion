/** @central The wave shapes an oscillator can move between, from a plain sine to a bright saw, and the warmth that a circuit adds when it is driven. Each shape is a row of overtones whose loudness falls by a law of its own. `warm` bends the loudest part of a wave softly, so chords thicken instead of growing sharper. */
export const WAVE_SHAPES = {
  round: { overtones: 3, falls: 3, evens: 0.3 },
  hollow: { overtones: 15, falls: 1.5, evens: 0.06 },
  reed: { overtones: 18, falls: 1.25, evens: 0.45 },
  bright: { overtones: 24, falls: 1, evens: 1 },
  folds: { overtones: 32, falls: 1.3, evens: 1 },
} as const satisfies Record<string, { readonly overtones: number; readonly falls: number; readonly evens: number }>;

export type Shape = keyof typeof WAVE_SHAPES;
export type ShapeBank = Readonly<Record<Shape, PeriodicWave>>;

const WARM_POINTS = 2049;

export function overtonesOf(shape: Shape): Float32Array<ArrayBuffer> {
  const { overtones, falls, evens } = WAVE_SHAPES[shape];
  return Float32Array.from({ length: overtones + 1 }, (_, index) => (index === 0 ? 0 : (index % 2 === 0 ? evens : 1) * index ** -falls));
}

export function shapeBank(context: BaseAudioContext): ShapeBank {
  const waveOf = (shape: Shape): PeriodicWave => {
    const sines = overtonesOf(shape);
    return context.createPeriodicWave(new Float32Array(sines.length), sines);
  };
  return { round: waveOf('round'), hollow: waveOf('hollow'), reed: waveOf('reed'), bright: waveOf('bright'), folds: waveOf('folds') };
}

export const warmed = (value: number, drive: number): number => Math.tanh(drive * value) / drive;

export function warm(context: BaseAudioContext, drive: number): WaveShaperNode {
  const curve = Float32Array.from({ length: WARM_POINTS }, (_, index) => warmed((2 * index) / (WARM_POINTS - 1) - 1, drive));
  return new WaveShaperNode(context, { curve, oversample: '2x' });
}
