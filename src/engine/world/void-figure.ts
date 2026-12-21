export const VOID_FIGURE = {
  mark: 0,
  markBelow: 0.5,
  rimPixels: 1.6,
  glowPixels: 5,
  referenceHeight: 720,
  gold: [1, 0.5, 0.05],
  ember: [1, 0.2, 0.02],
  rimGain: 5,
  glowGain: 0.5,
  flowPerPixel: 0.22,
  flowPerSecond: 2.4,
  bearings: 8,
  figureMiddle: 0.9,
  figureReach: 2.6,
} as const;

export type Offset = readonly [number, number];

export function haloBearings(): Offset[] {
  return Array.from({ length: VOID_FIGURE.bearings }, (_, bearing) => {
    const angle = (2 * Math.PI * bearing) / VOID_FIGURE.bearings;
    return [Math.cos(angle), Math.sin(angle)];
  });
}

export function pixelsAt(reference: number, screenHeight: number): number {
  return Math.max(1, (reference * screenHeight) / VOID_FIGURE.referenceHeight);
}

export function haloStrength(inside: boolean, coveredBearings: number): number {
  return inside ? 0 : Math.min(1, (2 * coveredBearings) / VOID_FIGURE.bearings);
}
