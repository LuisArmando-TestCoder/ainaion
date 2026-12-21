import { haloBearings, VOID_FIGURE as LOOK } from '../../world/void-figure.ts';

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;

export const VOID_MARK_WGSL = `
const VOID_MARK = ${f(LOOK.mark)};
const VOID_MARK_BELOW = ${f(LOOK.markBelow)};
`;

export const HALO_WGSL = `
const HALO_BEARINGS = ${LOOK.bearings};
const HALO_OFFSETS = array<vec2f, ${LOOK.bearings}>(${haloBearings()
  .map(([x, y]) => `vec2f(${f(x)}, ${f(y)})`)
  .join(', ')});
const HALO_REFERENCE_HEIGHT = ${f(LOOK.referenceHeight)};
const HALO_RIM_PIXELS = ${f(LOOK.rimPixels)};
const HALO_GLOW_PIXELS = ${f(LOOK.glowPixels)};
const HALO_GOLD = ${rgb(LOOK.gold)};
const HALO_EMBER = ${rgb(LOOK.ember)};
const HALO_RIM_GAIN = ${f(LOOK.rimGain)};
const HALO_GLOW_GAIN = ${f(LOOK.glowGain)};
const HALO_FLOW_PER_PIXEL = ${f(LOOK.flowPerPixel)};
const HALO_FIGURE_MIDDLE = ${f(LOOK.figureMiddle)};
const HALO_FIGURE_REACH = ${f(LOOK.figureReach)};
const HALO_FLOW_PER_SECOND = ${f(LOOK.flowPerSecond)};
`;
