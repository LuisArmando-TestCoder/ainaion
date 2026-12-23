/** @central Colour arithmetic in the OKLab space, where equal steps look equal: converting to and from linear light, reading lightness, chroma and hue, turning a hue, and blending two colours along the shorter way round the wheel. */
export type Colour = readonly [number, number, number];

export interface Tone {
  readonly lightness: number;
  readonly chroma: number;
  readonly hue: number;
}

const FULL_TURN = 360;

export function linearOf(hex: string): Colour {
  const channel = (at: number): number => {
    const encoded = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

export function brightnessOf(colour: Colour): number {
  return 0.2126 * colour[0] + 0.7152 * colour[1] + 0.0722 * colour[2];
}

export function toOklab([r, g, b]: Colour): Colour {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

export function fromOklab([L, a, b]: Colour): Colour {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const inGamut = (value: number): number => Math.min(1, Math.max(0, value));
  return [inGamut(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), inGamut(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), inGamut(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}

export function wrappedHue(degrees: number): number {
  return ((degrees % FULL_TURN) + FULL_TURN) % FULL_TURN;
}

export function hueApart(from: number, to: number): number {
  return ((to - from + FULL_TURN * 1.5) % FULL_TURN) - FULL_TURN / 2;
}

export function toneOf(colour: Colour): Tone {
  const [lightness, a, b] = toOklab(colour);
  return { lightness, chroma: Math.sqrt(a * a + b * b), hue: wrappedHue((Math.atan2(b, a) * 180) / Math.PI) };
}

export function colourOf(tone: Tone): Colour {
  const angle = (tone.hue * Math.PI) / 180;
  return fromOklab([tone.lightness, tone.chroma * Math.cos(angle), tone.chroma * Math.sin(angle)]);
}

export function hueTurned(colour: Colour, degrees: number): Colour {
  const tone = toneOf(colour);
  return colourOf({ ...tone, hue: wrappedHue(tone.hue + degrees) });
}

export function blended(from: Colour, to: Colour, share: number): Colour {
  const [a, b] = [toneOf(from), toneOf(to)];
  const chroma = a.chroma + (b.chroma - a.chroma) * share;
  const steadier = a.chroma < 1e-4 ? b.hue : b.chroma < 1e-4 ? a.hue : a.hue + hueApart(a.hue, b.hue) * share;
  return colourOf({ lightness: a.lightness + (b.lightness - a.lightness) * share, chroma, hue: wrappedHue(steadier) });
}
