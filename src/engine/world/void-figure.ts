/** @central How the being is known in a picture and how it shows through what hides it. Everything marked below `markBelow` is the being, and is whole black: whatever paints air, light or glow leaves it alone. In the clear it carries `bodyMark` and has no line; only the part that something hides carries a mark below `lineBelow`, and the golden line goes round that. HIDDEN_BODY says what counts as hiding: whatever stands at least `metresBefore` nearer to the eye and covers `covers` of the small patch round a pixel, so neither the staff on the back nor a blade of grass brings the shape out. */
export const VOID_FIGURE = {
  mark: 0,
  lineBelow: 0.05,
  bodyMark: 0.1,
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

export const HIDDEN_BODY = { metresBefore: 1, covers: 0.9, rings: [3, 9], bearings: 6 } as const;

export type Offset = readonly [number, number];

function evenBearings(count: number, turned = 0): Offset[] {
  return Array.from({ length: count }, (_, bearing) => {
    const angle = (2 * Math.PI * (bearing + turned)) / count;
    return [Math.cos(angle), Math.sin(angle)];
  });
}

export const haloBearings = (): Offset[] => evenBearings(VOID_FIGURE.bearings);

export const hidingPatch = (): Offset[] => HIDDEN_BODY.rings.flatMap((pixels, ring) => evenBearings(HIDDEN_BODY.bearings, ring / 2).map(([x, y]): Offset => [x * pixels, y * pixels]));

export function pixelsAt(reference: number, screenHeight: number): number {
  return Math.max(1, (reference * screenHeight) / VOID_FIGURE.referenceHeight);
}

export function haloStrength(inside: boolean, coveredBearings: number): number {
  return inside ? 0 : Math.min(1, (2 * coveredBearings) / VOID_FIGURE.bearings);
}
