/** @central The old grass that lies between the blades and the ground they grow from, for everything that bears grass. `thatchedWgsl` lays it over a ground that has layers of its own, whose `low` places it gathers in; `sandy` ground keeps less of it. `soddedWgsl` is for grass on rock, on a floor or in a cave, where the blocks of the soil are not at hand: `sodded` brings its own earth, with clods and crumbs by noise and never much darker than its grass, so no gap between blades shows black, and lays the same old grass over it along the surface that faces `out`, which `strays` keeps from lying in rows on a level floor. Both fade by the width of a pixel and need no distance. */
import { SEEN_FROM_AFAR_WGSL, SOIL_WRAPS, SPOTS_WGSL, STREWN, strewnKitWgsl, strewnWgsl, THATCH, THATCH_LITTER } from '../../mappings/textures/index.ts';
import { groundColour } from '../../world/ground-colours.ts';
import type { Paint } from '../../world/meadow-paint.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { standaloneWgsl } from './standalone.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const SOD = { lumps: [{ metres: 0.42, by: 0.5 }, { metres: 0.11, by: 0.45 }, { metres: 0.028, by: 0.4 }], shades: 0.8, darker: 0.85, strays: 0.3 } as const;

const lumpWgsl = ({ metres, by }: (typeof SOD.lumps)[number], index: number): string => `${f(by)} * stillSeen(${f(metres)}, metresPerPixel) * gradientNoise3(p * ${f(1 / metres)}, ${571 + index}u)`;

export const thatchedWgsl = `${strewnWgsl('thatchStrewn', THATCH_LITTER, SOIL_WRAPS)}
fn thatched(lying: Spot, ground: vec3f, low: f32, grass: vec3f, sandy: f32) -> vec3f {
  let hides = clamp(mix(${f(THATCH.onSoil)}, ${f(THATCH.onSand)}, sandy) + ${f(THATCH.gathers)} * low, 0.0, 1.0);
  let old = thatchStrewn(lying, outOf(lying));
  let mat = mix(ground, grass * ${f(THATCH.soaks)}, hides) * (1.0 - ${f(STREWN.shades)} * old.shades);
  return mix(mat, grass * old.paint, old.covers);
}
`;

export const soddedWgsl = (earth?: Paint): string => standaloneWgsl('sodded', ['sodded'], `
${GRADIENT_NOISE_WGSL}${SEEN_FROM_AFAR_WGSL}${SPOTS_WGSL}${strewnKitWgsl({ chipped: false })}${thatchedWgsl}
const BRIGHTNESS = vec3f(0.2126, 0.7152, 0.0722);
const EARTH_TINT = ${vec3(groundColour('grass', earth))} / dot(${vec3(groundColour('grass', earth))}, BRIGHTNESS);

fn sodded(p: vec3f, out: vec3f, grass: vec3f, metresPerPixel: f32) -> vec3f {
  let across = normalize(cross(out, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(out.y) > 0.7)));
  let broad = ${lumpWgsl(SOD.lumps[0], 0)};
  let high = broad + ${SOD.lumps.slice(1).map((lump, index) => lumpWgsl(lump, index + 1)).join(' + ')};
  let earth = EARTH_TINT * (dot(grass, BRIGHTNESS) * ${f(SOD.darker)} * (1.0 + ${f(SOD.shades)} * high));
  return thatched(Spot(p + out * (${f(SOD.strays)} * broad), across * metresPerPixel, cross(across, out) * metresPerPixel), earth, -high, grass * (1.0 + ${f(SOD.shades)} * high), 0.0);
}
`);
