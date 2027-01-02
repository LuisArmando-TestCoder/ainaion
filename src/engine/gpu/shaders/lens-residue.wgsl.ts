/** @central How what settles on the lens looks (mappings/lens/residue.ts). Each drop, speck, flake and blade has a turn of its own: those at the rim of the picture come first and the middle stays clear longest, and each grows into place. Drops bend the picture behind them as small lenses and creep down; frost grows inward from the edges as ferns; dust, snow and grass lie out of focus. Nothing here shines by itself: all light is a blurred look at the very picture behind, so at midnight the lens is as dark as the night and a lamp lights it. A kind that does not lie on the lens costs nothing. */
import { defineStruct } from '../struct-layout.ts';
import { COVER_WGSL, SPECKLE_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';

export const LENS_GLASS = defineStruct('LensGlass', [
  { name: 'lain', type: 'vec4f' },
  { name: 'picture', type: 'vec4f' },
  { name: 'dust', type: 'vec4f' },
  { name: 'blades', type: 'vec4f' },
]);

export const LENS_LOOK = {
  rim: [0.25, 1.25],
  turn: { chance: 0.75, middle: 0.72, takes: 0.25 },
  strays: { by: 0.05, every: 0.16, turns: 1.9 },
  drops: { cells: [0.15, 0.07, 0.03], radius: [0.1, 0.21], keeps: 3.1, bends: 0.16, creeps: 0.05, rimDark: 0.45, glint: 0.9 },
  dust: { cells: [0.045, 0.02, 0.009], soft: 0.5, film: 0.5, covers: 0.8 },
  snow: { cells: [0.13, 0.055, 0.022], soft: 0.4, covers: 0.95, albedo: [0.96, 0.98, 1.02] },
  frost: { ferns: 7, warps: 1.3, covers: 0.72, bends: 0.012, albedo: [0.93, 0.98, 1.06] },
  blades: { cells: [0.14, 0.075, 0.045], long: 0.4, wide: 0.035, bows: 0.16, soft: 0.45, covers: 0.95 },
  light: { near: 0.09, brightest: 6, nearShare: 0.45, lifts: 1.25 },
} as const;

const L = LENS_LOOK;
const eachCell = (cells: readonly number[], lineOf: (size: string, salt: string) => string): string => cells.map((size, layer) => lineOf(f(size), f(layer * 13.7 + 3.1))).join('\n');

const GATHERING_WGSL = `
fn rimAt(uv: vec2f) -> f32 {
  return smoothstep(${L.rim.map(f).join(', ')}, length(uv * 2.0 - 1.0));
}

fn cameBy(lain: f32, chance: f32, rim: f32) -> f32 {
  let turn = chance * ${f(L.turn.chance)} + (1.0 - rim) * ${f(L.turn.middle)};
  return smoothstep(turn, turn + ${f(L.turn.takes)}, lain * 1.1);
}

fn cloudy(p: vec2f) -> f32 {
  let cell = floor(p);
  let within = fract(p);
  let eased = within * within * (3.0 - 2.0 * within);
  return mix(mix(speckle(cell), speckle(cell + vec2f(1.0, 0.0)), eased.x), mix(speckle(cell + vec2f(0.0, 1.0)), speckle(cell + 1.0), eased.x), eased.y);
}

fn strayed(at: vec2f, salt: f32) -> vec2f {
  let angle = salt * ${f(L.strays.turns)};
  let turned = vec2f(at.x * cos(angle) - at.y * sin(angle), at.x * sin(angle) + at.y * cos(angle));
  let place = at / ${f(L.strays.every)} + salt;
  return turned + (vec2f(cloudy(place), cloudy(place + 37.0)) - 0.5) * 2.0 * ${f(L.strays.by)};
}

fn seenAt(uv: vec2f) -> vec3f {
  return textureSampleLevel(picture, smoothSampler, uv, 0.0).rgb;
}

fn softly(uv: vec2f) -> vec3f {
  return min(seenAt(uv), vec3f(${f(L.light.brightest)}));
}

fn lightBehind(uv: vec2f) -> vec3f {
  var near = vec3f(0.0);
  var wide = vec3f(0.0);
  for (var tap = 0u; tap < 6u; tap++) {
    let angle = f32(tap) * 1.0471976 + 0.4;
    near += softly(uv + vec2f(cos(angle), sin(angle)) * ${f(L.light.near)}) / 6.0;
  }
  for (var tap = 0u; tap < 9u; tap++) {
    wide += softly(vec2f(f32(tap % 3u), f32(tap / 3u)) * 0.3 + 0.2) / 9.0;
  }
  return mix(wide, near, ${f(L.light.nearShare)}) * ${f(L.light.lifts)};
}
`;

const DROPS_WGSL = `
struct Drop {
  off: vec2f,
  covers: f32,
  deep: f32,
}

fn dropOver(at: vec2f, rim: f32, size: f32, salt: f32) -> Drop {
  let own = speckle(vec2f(floor(at.x / size + salt), salt));
  let place = vec2f(at.x, at.y - glass.picture.z * ${f(L.drops.creeps)} * size * own * own) / size + vec2f(salt, own * 7.0);
  let cell = floor(place);
  let dice = vec2f(speckle(cell + salt), speckle(cell + salt + 31.7));
  let radius = (${f(L.drops.radius[0])} + ${f(L.drops.radius[1])} * dice.x * dice.y) * cameBy(glass.lain.x, speckle(cell + salt + 71.3), rim);
  if (radius <= 0.01) {
    return Drop(vec2f(0.0), 0.0, 1.0);
  }
  let middle = 0.5 + (dice - 0.5) * (1.0 - ${f(L.drops.keeps)} * radius);
  var off = (fract(place) - middle) / radius;
  off.y *= select(1.0, 0.78, off.y < 0.0);
  let ragged = 1.0 + 0.1 * sin(3.0 * atan2(off.y, off.x) + dice.x * 20.0);
  let deep = length(off) * ragged;
  return Drop(off, 1.0 - smoothstep(0.86, 1.0, deep), deep);
}

fn throughDrop(under: vec3f, uv: vec2f, drop: Drop, light: vec3f) -> vec3f {
  let bent = seenAt(uv - drop.off * drop.deep * ${f(L.drops.bends)} * vec2f(1.0 / glass.picture.y, 1.0));
  let rim = 1.0 - ${f(L.drops.rimDark)} * pow(min(drop.deep, 1.0), 5.0);
  let glint = (1.0 - smoothstep(0.08, 0.2, distance(drop.off, vec2f(-0.35, -0.42)))) * ${f(L.drops.glint)};
  return mix(under, bent * rim + light * glint, drop.covers);
}
`;

const SPECKS_WGSL = `
fn speckOver(at: vec2f, rim: f32, size: f32, salt: f32, lain: f32, soft: f32) -> f32 {
  let place = strayed(at, salt) / size + salt;
  let cell = floor(place);
  let dice = vec2f(speckle(cell + salt), speckle(cell + salt + 17.9));
  let radius = (0.12 + 0.3 * dice.x * dice.y) * cameBy(lain, speckle(cell + salt + 43.1), rim);
  let middle = 0.5 + (dice - 0.5) * 0.24;
  let off = fract(place) - middle;
  let ragged = length(off) + 0.16 * radius * 4.0 * (cloudy(place * 5.0 + salt) - 0.5);
  return 1.0 - smoothstep(radius * (1.0 - soft), radius * (1.0 + 0.3 * soft) + 1e-4, ragged);
}

fn dustOver(at: vec2f, rim: f32) -> f32 {
  let lain = glass.lain.y;
  let film = (0.35 + 0.65 * cloudy(at * 9.0) * cloudy(at * 23.0 + 5.0) * 2.0) * cameBy(lain, 0.5, rim) * ${f(L.dust.film)};
  var covers = film;
${eachCell(L.dust.cells, (size, salt) => `  covers = max(covers, speckOver(at, rim, ${size}, ${salt}, lain, ${f(L.dust.soft)}) * ${f(L.dust.covers)});`)}
  return min(covers, 1.0);
}

fn snowOver(at: vec2f, rim: f32) -> f32 {
  var covers = 0.0;
${eachCell(L.snow.cells, (size, salt) => `  covers = max(covers, speckOver(at, rim, ${size}, ${salt} + 50.0, glass.lain.z, ${f(L.snow.soft)}));`)}
  return covers * ${f(L.snow.covers)};
}
`;

const FROST_WGSL = `
fn ferns(at: vec2f) -> f32 {
  var place = at * ${f(L.frost.ferns)};
  var sum = 0.0;
  var weight = 0.5;
  for (var octave = 0u; octave < 4u; octave++) {
    let warped = place + ${f(L.frost.warps)} * vec2f(cloudy(place + 3.3), cloudy(place.yx + 8.1));
    sum += weight * (1.0 - abs(2.0 * cloudy(warped) - 1.0));
    place = vec2f(place.x * 0.8 - place.y * 0.6, place.x * 0.6 + place.y * 0.8) * 2.3;
    weight *= 0.5;
  }
  return sum;
}

fn frostOver(at: vec2f, rim: f32, needles: f32) -> f32 {
  let front = glass.lain.w * 1.15 - (1.0 - rim) + (needles - 0.6) * 0.7;
  return smoothstep(0.0, 0.4, front) * smoothstep(0.35, 0.85, needles) * ${f(L.frost.covers)};
}
`;

const BLADES_WGSL = `
fn bladeOver(at: vec2f, rim: f32, size: f32, salt: f32) -> vec2f {
  let place = strayed(at, salt) / size + salt;
  let cell = floor(place);
  let dice = vec2f(speckle(cell + salt), speckle(cell + salt + 23.9));
  let grown = cameBy(glass.picture.x, speckle(cell + salt + 61.7), rim);
  if (grown <= 0.0) {
    return vec2f(0.0);
  }
  let turn = dice.x * 6.2831853;
  let off = fract(place) - 0.5 - (dice - 0.5) * 0.12;
  let along = dot(off, vec2f(cos(turn), sin(turn))) / (${f(L.blades.long)} * (0.55 + 0.45 * dice.y));
  let across = dot(off, vec2f(-sin(turn), cos(turn))) - (dice.y - 0.5) * ${f(L.blades.bows)} * (along * along - 0.4);
  let wide = ${f(L.blades.wide)} * sqrt(max(1.0 - along * along, 0.0)) * grown;
  let covers = 1.0 - smoothstep(wide * (1.0 - ${f(L.blades.soft)}), wide * (1.0 + ${f(L.blades.soft)}) + 1e-4, abs(across));
  return vec2f(covers * step(abs(along), 1.0) * step(0.001, wide), 0.65 + 0.7 * dice.y - 0.3 * step(0.0, across));
}
`;

export const LENS_RESIDUE_WGSL = `
${LENS_GLASS.wgsl}
@group(0) @binding(0) var<uniform> glass: LensGlass;
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var smoothSampler: sampler;
${COVER_WGSL}
${SPECKLE_WGSL}
${GATHERING_WGSL}${DROPS_WGSL}${SPECKS_WGSL}${FROST_WGSL}${BLADES_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let uv = clip.xy / vec2f(textureDimensions(picture));
  let at = uv * vec2f(glass.picture.y, 1.0);
  let rim = rimAt(uv);
  let light = lightBehind(uv);
  var color = seenAt(uv);
  if (glass.lain.w > 0.0) {
    let needles = ferns(at);
    let covers = frostOver(at, rim, needles);
    let bent = seenAt(uv + (needles - 0.6) * ${f(L.frost.bends)} * step(0.001, covers));
    color = mix(bent, light * vec3f(${L.frost.albedo.map(f).join(', ')}) * (0.7 + 0.5 * needles), covers);
  }
  if (glass.lain.y > 0.0) {
    color = mix(color, light * glass.dust.rgb, dustOver(at, rim));
  }
  if (glass.lain.z > 0.0) {
    color = mix(color, light * vec3f(${L.snow.albedo.map(f).join(', ')}), snowOver(at, rim));
  }
  if (glass.picture.x > 0.0) {
${eachCell(L.blades.cells, (size, salt) => `    {
      let blade = bladeOver(at, rim, ${size}, ${salt});
      color = mix(color, light * glass.blades.rgb * blade.y, blade.x * ${f(L.blades.covers)});
    }`)}
  }
  if (glass.lain.x > 0.0) {
${eachCell(L.drops.cells.toReversed(), (size, salt) => `    color = throughDrop(color, uv, dropOver(at, rim, ${size}, ${salt}), light);`)}
  }
  return vec4f(color, 1.0);
}
`;
