/** @central The colour theory guardrails every palette must pass: HARMONIES lists the schemes of the colour wheel, `harmonyOf` finds the simplest scheme a set of paints fits, and `harmonised` turns any stray hue onto the nearest spoke of that scheme. */
import { hueApart, hueTurned, linearOf, toneOf, wrappedHue, type Colour } from './colour.ts';

export type LitAndShadow = readonly [lit: string, shadow: string];
export type PaintTable = Readonly<Record<string, LitAndShadow>>;

export const HARMONIES = {
  analogous: [0],
  complementary: [0, 180],
  splitComplementary: [0, 150, 210],
  triadic: [0, 120, 240],
  doubleComplementary: [0, 60, 180, 240],
  square: [0, 90, 180, 270],
} as const satisfies Record<string, readonly number[]>;

export type HarmonyName = keyof typeof HARMONIES;

export const HARMONY_RULES = {
  spokeWidth: 22,
  analogousWidth: 45,
  greyBelowChroma: 0.035,
  baseStep: 2,
} as const;

export interface Harmony {
  readonly scheme: HarmonyName;
  readonly base: number;
  readonly stray: number;
}

export interface Paint {
  readonly name: string;
  readonly lit: Colour;
  readonly shadow: Colour;
}

export function paintsIn(table: PaintTable): readonly Paint[] {
  return Object.entries(table).map(([name, [lit, shadow]]) => ({ name, lit: linearOf(lit), shadow: linearOf(shadow) }));
}

export function coloured(paint: Paint): boolean {
  return toneOf(paint.lit).chroma >= HARMONY_RULES.greyBelowChroma;
}

function toNearestSpoke(hue: number, base: number, spokes: readonly number[]): number {
  return spokes.map((spoke) => hueApart(hue, wrappedHue(base + spoke))).reduce((nearest, turn) => (Math.abs(turn) < Math.abs(nearest) ? turn : nearest));
}

export function widthOf(scheme: HarmonyName): number {
  return scheme === 'analogous' ? HARMONY_RULES.analogousWidth : HARMONY_RULES.spokeWidth;
}

function strayFrom(hue: number, base: number, scheme: HarmonyName): number {
  const turn = toNearestSpoke(hue, base, HARMONIES[scheme]);
  return Math.sign(turn) * Math.max(0, Math.abs(turn) - widthOf(scheme));
}

function fitOf(hues: readonly number[], scheme: HarmonyName): Harmony {
  const bases = Array.from({ length: 360 / HARMONY_RULES.baseStep }, (_, index) => index * HARMONY_RULES.baseStep);
  const strayAt = (base: number): number => hues.reduce((sum, hue) => sum + Math.abs(strayFrom(hue, base, scheme)), 0);
  const base = bases.reduce((best, next) => (strayAt(next) < strayAt(best) ? next : best));
  return { scheme, base, stray: strayAt(base) };
}

export function harmonyOf(paints: readonly Paint[]): Harmony {
  const hues = paints.filter(coloured).map((paint) => toneOf(paint.lit).hue);
  const fits = (Object.keys(HARMONIES) as HarmonyName[]).map((scheme) => fitOf(hues, scheme));
  return fits.find((fit) => fit.stray < 1e-6) ?? fits.reduce((best, next) => (next.stray < best.stray ? next : best));
}

export function harmonised(paints: readonly Paint[]): readonly Paint[] {
  const harmony = harmonyOf(paints);
  return paints.map((paint) => {
    if (!coloured(paint)) return paint;
    const turn = strayFrom(toneOf(paint.lit).hue, harmony.base, harmony.scheme);
    return turn === 0 ? paint : { ...paint, lit: hueTurned(paint.lit, turn), shadow: hueTurned(paint.shadow, turn) };
  });
}

export interface Roles {
  readonly dominant: Colour;
  readonly support: Colour;
  readonly accent: Colour;
  readonly light: Colour;
  readonly dark: Colour;
}

export const ROLE_NAMES = ['dominant', 'support', 'accent', 'light', 'dark'] as const;

export function rolesOf(paints: readonly Paint[]): Roles {
  const hued = paints.filter(coloured);
  const dominant = hued[0]!;
  const apart = (paint: Paint): number => Math.abs(hueApart(toneOf(dominant.lit).hue, toneOf(paint.lit).hue));
  const others = hued.slice(1);
  const accent = others.reduce((farthest, next) => (apart(next) > apart(farthest) ? next : farthest), others[0] ?? dominant);
  const support = others.filter((paint) => paint !== accent).reduce((nearest, next) => (apart(next) < apart(nearest) ? next : nearest), others.find((paint) => paint !== accent) ?? dominant);
  const lightest = paints.reduce((best, next) => (toneOf(next.lit).lightness > toneOf(best.lit).lightness ? next : best));
  const darkest = paints.reduce((best, next) => (toneOf(next.shadow).lightness < toneOf(best.shadow).lightness ? next : best));
  return { dominant: dominant.lit, support: support.lit, accent: accent.lit, light: lightest.lit, dark: darkest.shadow };
}
