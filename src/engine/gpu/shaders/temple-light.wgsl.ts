/** @central How light behaves inside the temple. Everything is worked out in hall space: a ray from any point toward the sun meets one wall, and only if it leaves through a window, clear of its edges and lattice, the gallery, its thickness, the eaves and the columns, does sunlight come back, in the colour of the very piece of glass it crossed. The same rule lights the floor, the walls and the haze, so the coloured picture on the ground moves and stretches with the real sun. The farther the glass, the softer its picture, because the sun is a disc. HALL_LIGHT holds the strengths. */
import { lampFlames } from '../../mesh/temple-courts.ts';
import { glassPictures, PANE_PITCH, paneShapes, type Pane, SHRINE, SHRINE_WINDOWS } from '../../world/shrine.ts';
import { GLASS_COLOURS, STAINED_GLASS } from './stained-glass.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const HALL_LIGHT = {
  steps: 18,
  haze: 0.021,
  hazeGlow: 0.05,
  sunDisc: 0.0075,
  sunThroughGlass: 1.5,
  windowGlow: 1.5,
  windowSun: 0.32,
  windowLight: 1.1,
  bounce: 0.075,
  lantern: [1, 0.5, 0.2],
  lanternLight: 0.62,
  candleLight: 0.6,
  settled: [0.05, 0.04, 0.032],
  woodShine: 0.012,
} as const;

const H = HALL_LIGHT;
const { hall, well, eaves, upperEaves, column, seat, lanterns, altar, censer, gallery, skirt, balcony, statue } = SHRINE;
const SHAPES = Object.fromEntries(paneShapes.map((shape, index) => [shape, index])) as Readonly<Record<Pane['shape'], number>>;
const rows = [SHRINE_WINDOWS.front, SHRINE_WINDOWS.back, SHRINE_WINDOWS.aside, SHRINE_WINDOWS.highFront, SHRINE_WINDOWS.highBack, SHRINE_WINDOWS.highAside, SHRINE_WINDOWS.well];
const pitches = [PANE_PITCH.long, PANE_PITCH.long, PANE_PITCH.short, PANE_PITCH.long, PANE_PITCH.long, PANE_PITCH.short, PANE_PITCH.well];
const skirted = [skirt.out, skirt.low] as const;
const eavesOf = [[balcony.front - hall.front - hall.wall, gallery.level - gallery.thick], skirted, skirted, [eaves, hall.tall], [eaves, hall.tall], [eaves, hall.tall], [upperEaves, well.tall]] as const;
const clearShare = (names: readonly (keyof typeof GLASS_COLOURS)[]): readonly number[] => [0, 1, 2].map((channel) => (0.62 * names.reduce((sum, name) => sum + GLASS_COLOURS[name][channel]!, 0)) / names.length);
const AREAS = [
  { at: [hall.front, 3.6, 0], inward: [-1, 0, 0], size: 34, tint: [0.6, 0.64, 0.74], half: 9 },
  { at: [-hall.front, 5.4, 0], inward: [1, 0, 0], size: 36, tint: clearShare(['ruby', 'blue', 'gold', 'violet', 'pale']), half: 8 },
  { at: [0, 4.4, hall.side], inward: [0, 0, -1], size: 38, tint: [0.44, 0.42, 0.46], half: 7 },
  { at: [0, 4.4, -hall.side], inward: [0, 0, 1], size: 38, tint: [0.44, 0.42, 0.46], half: 7 },
  { at: [0, 13, 0], inward: [0, -1, 0], size: 46, tint: clearShare(['gold', 'orange', 'teal', 'blue', 'pale']), half: 3 },
] as const;

const PANES = rows.flat();
export const hallNumbers = (): Float32Array<ArrayBuffer> => new Float32Array([
  ...PANES.flatMap(({ along, low, half, tall, picture, shape }) => [along, low, half, tall, picture, SHAPES[shape], 0, 0]),
  ...pitches.flatMap((pitch, row) => [pitch, ...eavesOf[row]!, 0]),
  ...lampFlames.flatMap((at) => [...at, 0]),
]);

export const HALL_DAY_BYTES = 16 * (1 + AREAS.length);

export const HALL_DAY_WGSL = `
struct HallDay {
  open: vec4f,
  sky: array<vec4f, ${AREAS.length}>,
}
`;

export const SUN_SHAFTS = { size: 512, reach: Math.hypot(hall.front, well.tall / 2, hall.side), middle: well.tall / 2, redrawnAfterTurn: 0.0015, group: 8 } as const;
export const HALL_VEILS = { most: 16, startsBelow: 0.1, fullBelow: 0.45, deepest: -1000, tints: 0.85, armsTint: 0.6, wide: 1.05, margin: 1.7, focuses: 1.7 } as const;
export const SHAFT_MAP_FORMAT = 'rgba16float';

export const SUN_SHAFTS_WGSL = `
struct SunShafts {
  sun: vec4f,
  right: vec4f,
  over: vec4f,
}
`;

const shaftLookWgsl = (group: number): string => `
${SUN_SHAFTS_WGSL}${HALL_DAY_WGSL}
@group(${group}) @binding(4) var<uniform> hallDay: HallDay;
@group(${group}) @binding(5) var<uniform> sunShafts: SunShafts;
@group(${group}) @binding(6) var shaftMap: texture_2d_array<f32>;

const HALL_HALF = vec3f(${f(hall.front)}, ${f(hall.tall)}, ${f(hall.side)});
const WELL_HALF = vec3f(${f(well.front)}, ${f(well.tall)}, ${f(well.side)});

fn isUnderGallery(p: vec3f, way: vec3f) -> bool {
  if (p.y >= ${f(gallery.level)} || way.y <= 1e-5) {
    return false;
  }
  let over = p + way * ((${f(gallery.level)} - p.y) / way.y);
  return all(abs(over.xz) < HALL_HALF.xz) && (over.x > ${f(gallery.front)} || abs(over.z) > ${f(gallery.side)});
}

fn fromMiddle(p: vec3f) -> vec3f {
  return p - vec3f(0.0, ${f(SUN_SHAFTS.middle)}, 0.0);
}

fn inShaftMap(p: vec3f) -> vec2f {
  let offset = fromMiddle(p);
  return vec2f(dot(offset, sunShafts.right.xyz), dot(offset, sunShafts.over.xyz)) * ${f(0.5 / SUN_SHAFTS.reach)} + 0.5;
}

fn shaftAt(p: vec3f) -> vec3f {
  if (isUnderGallery(p, sunShafts.sun.xyz)) {
    return vec3f(0.0);
  }
  return textureSampleLevel(shaftMap, clean, inShaftMap(p), select(0, 1, p.y >= HALL_HALF.y), 0.0).rgb;
}

`;

export const hallAirWgsl = (group: number): string => `
@group(${group}) @binding(2) var clean: sampler;
${shaftLookWgsl(group)}
struct HallPlace {
  floor: vec4f,
  front: vec4f,
  up: vec4f,
  side: vec4f,
}
@group(${group}) @binding(0) var<uniform> hallPlace: HallPlace;

fn hallPointOf(world: vec3f) -> vec3f {
  let offset = world - hallPlace.floor.xyz;
  return vec3f(dot(offset, hallPlace.front.xyz), dot(offset, hallPlace.up.xyz), dot(offset, hallPlace.side.xyz));
}
`;

export const HALL_GLOW_WGSL = `
struct Lit {
  way: vec3f,
  sun: vec3f,
  open: vec3f,
}

const LANTERNS = array<vec3f, ${lanterns.length}>(${lanterns.map(([a, b, c]) => vec3([a, b + 0.35, c])).join(', ')});

fn hallGlow(p: vec3f, n: vec3f, lit: Lit) -> vec3f {
  var total = vec3f(0.0);
${AREAS.map(({ at, inward, size, tint, half }, index) => `  {
    let along = ${index === 4 ? 'vec3f(p.x, 0.0, p.z)' : Math.abs(inward[0]) > 0 ? 'vec3f(0.0, 0.0, p.z)' : 'vec3f(p.x, 0.0, 0.0)'};
    let to = ${vec3(at)} + clamp(along, vec3f(-${f(half)}), vec3f(${f(half)})) - p;
    let away = dot(to, to);
    let way = to / sqrt(max(away, 1e-4));
    total += hallDay.sky[${index}].rgb * ${vec3(tint)} * ${f(size)} * max(0.15 - dot(way, ${vec3(inward)}), 0.0) * max(dot(n, way) * 0.75 + 0.25, 0.0) / (away * 3.1416 + ${f(size)});
  }`).join('\n')}
  let entering = lit.open * max(max(abs(lit.sun.x), abs(lit.sun.z)), 0.0) * smoothstep(-0.02, 0.2, lit.sun.y);
  let warmth = vec3f(1.0, 0.72, 0.5) * ${f(H.bounce)} * (0.6 - 0.4 * n.y);
  return total * ${f(H.windowLight)} + entering * warmth;
}

fn lanternGlow(p: vec3f, n: vec3f) -> vec3f {
  var total = 0.0;
  for (var index = 0u; index < ${lanterns.length}u; index++) {
    let to = LANTERNS[index] - p;
    let away = dot(to, to);
    total += ${f(H.lanternLight)} * max(dot(n, to) / sqrt(away) * 0.7 + 0.3, 0.0) / (away * 0.32 + 0.4);
  }
  let seconds = frame.camera.w;
  for (var index = 0u; index < 2u; index++) {
    let to = vec3f(${f(altar.front + altar.deep - 0.1)}, ${f(altar.tall + 0.62)}, select(-1.9, 1.9, index == 1u)) - p;
    let away = dot(to, to);
    let flicker = 0.92 + 0.05 * sin(seconds * 7.3 + f32(index) * 2.0) * sin(seconds * 3.1) + 0.03 * sin(seconds * 13.7 + f32(index));
    total += ${f(H.candleLight)} * flicker * max(dot(n, to) / sqrt(away) * 0.7 + 0.3, 0.0) / (away * 0.6 + 0.22);
  }
  return ${vec3(H.lantern)} * total;
}

`;

export const TEMPLE_LIGHT_WGSL = `
${shaftLookWgsl(1)}
${HALL_GLOW_WGSL}
@group(1) @binding(8) var veilMap: texture_2d<f32>;
struct Pane {
  along: f32,
  low: f32,
  half: f32,
  tall: f32,
  picture: i32,
  shape: u32,
}

struct HallNumbers {
  panes: array<vec4f, ${2 * PANES.length}>,
  rows: array<vec4f, ${rows.length}>,
  flames: array<vec4f, ${lampFlames.length}>,
}

@group(1) @binding(3) var<uniform> hallNumbers: HallNumbers;

const COLUMN_AT = vec2f(${f(column.front)}, ${f(column.side)});

fn roomInPane(pane: Pane, along: f32, height: f32) -> f32 {
  let x = abs(along - pane.along);
  let y = height - pane.low;
  if (pane.shape == ${SHAPES.none}u) {
    return -1.0;
  }
  if (pane.shape == ${SHAPES.rose}u || pane.shape == ${SHAPES.moon}u) {
    return pane.half - length(vec2f(x, y - pane.half));
  }
  if (pane.shape == ${SHAPES.door}u || pane.shape == ${SHAPES.lattice}u) {
    return min(pane.half - x, min(pane.tall - y, y + select(0.0, 0.5, pane.shape == ${SHAPES.door}u)));
  }
  let springs = pane.tall - 1.7320508 * pane.half;
  return min(y, select(pane.half - x, 2.0 * pane.half - length(vec2f(x + pane.half, y - springs)), y > springs));
}

fn nearestPane(row: u32, along: f32) -> Pane {
  let at = row * 5u + u32(clamp(round(along / hallNumbers.rows[row].x) + 2.0, 0.0, 4.0));
  let sizes = hallNumbers.panes[2u * at];
  let look = hallNumbers.panes[2u * at + 1u];
  return Pane(sizes.x, sizes.y, sizes.z, sizes.w, i32(look.x), u32(look.y));
}

fn rowAt(height: f32, isFront: bool, isAhead: bool) -> u32 {
  if (height >= HALL_HALF.y) {
    return 6u;
  }
  return select(2u, select(1u, 0u, isAhead), isFront) + select(0u, 3u, height > ${f(gallery.level)});
}

fn latticeOpen(pane: Pane, along: f32, height: f32, soft: f32) -> f32 {
  let at = vec2f(along - pane.along, height - pane.low);
  let bar = 0.024;
  if (pane.shape == ${SHAPES.moon}u) {
    let q = at - vec2f(0.0, pane.half);
    let away = length(q) / pane.half;
    let eye = abs(away - 0.56) * pane.half;
    let turn = (atan2(q.y, q.x) - 0.3 * max(away - 0.56, 0.0) / 0.44) / 6.2831853 * 15.0 - 0.25;
    let spoke = select(1.0, abs(fract(turn + 0.5) - 0.5) * 0.4189 * away * pane.half, away > 0.56);
    return smoothstep(-soft, soft, min(eye, spoke) - bar);
  }
  if (pane.shape == ${SHAPES.lattice}u) {
    let column = (at.x / (2.0 * pane.half) + 0.5) * 7.0;
    let upright = abs(fract(column + 0.5) - 0.5) * 2.0 * pane.half / 7.0;
    let row = at.y / pane.tall * 3.0 - select(0.72, 0.3, floor(column) % 2.0 == 0.0);
    let level = abs(fract(row + 0.5) - 0.5) * pane.tall / 3.0;
    return smoothstep(-soft, soft, min(upright, level) - bar);
  }
  return 1.0;
}

fn glassColour(pane: Pane, along: f32, height: f32, blur: f32) -> vec4f {
  let uv = vec2f((along - pane.along) / (2.0 * pane.half) + 0.5, 1.0 - (height - pane.low) / pane.tall);
  let size = log2(max(blur * ${f(STAINED_GLASS.size[1])} / pane.tall, 1.0));
  return textureSampleLevel(stained, clean, uv, pane.picture, size);
}

fn throughPane(row: u32, along: f32, height: f32, slope: vec2f, metres: f32, thick: f32, eave: vec2f) -> vec3f {
  let pane = nearestPane(row, along);
  let soft = 0.006 + metres * ${f(H.sunDisc)};
  let out = vec2f(along, height) + slope * thick;
  var open = smoothstep(-soft, soft, roomInPane(pane, along, height)) * smoothstep(-soft, soft, roomInPane(pane, out.x, out.y));
  if (open <= 0.0) {
    return vec3f(0.0);
  }
  open *= 1.0 - smoothstep(eave.y - 0.12 - soft, eave.y + soft, out.y + slope.y * eave.x);
  if (pane.shape >= ${SHAPES.door}u) {
    return vec3f(open * latticeOpen(pane, along + slope.x * thick * 0.5, height + slope.y * thick * 0.5, soft));
  }
  let middle = vec2f(along, height) + slope * thick * 0.5;
  return glassColour(pane, middle.x, middle.y, metres * ${f(H.sunDisc)}).rgb * open;
}

fn windowAhead(p: vec3f, way: vec3f, withEaves: bool) -> vec4f {
  if (isUnderGallery(p, way)) {
    return vec4f(0.0);
  }
  return windowBeyond(p, way, withEaves);
}

fn windowBeyond(p: vec3f, way: vec3f, withEaves: bool) -> vec4f {
  let d = select(way, vec3f(1e-5), abs(way) < vec3f(1e-5));
  var half = HALL_HALF;
  var thick = ${f(hall.wall)};
  var origin = p;
  var gone = 0.0;
  if (p.y < half.y) {
    let sides = (sign(d.xz) * half.xz - p.xz) / d.xz;
    let up = select(1e6, (half.y - p.y) / d.y, d.y > 0.0);
    if (up < min(sides.x, sides.y)) {
      origin = p + d * up;
      gone = up;
      if (abs(origin.x) > WELL_HALF.x || abs(origin.z) > WELL_HALF.z) {
        return vec4f(0.0);
      }
    }
  }
  if (origin.y >= half.y) {
    half = WELL_HALF;
    thick = ${f(well.wall)};
  }
  let sides = (sign(d.xz) * half.xz - origin.xz) / d.xz;
  let metres = min(sides.x, sides.y);
  let at = origin + d * metres;
  let isFront = sides.x < sides.y;
  let along = select(at.x, at.z, isFront);
  let slope = select(vec2f(d.x, d.y) / abs(d.z), vec2f(d.z, d.y) / abs(d.x), isFront);
  let row = select(rowAt(at.y, isFront, d.x > 0.0), 6u, origin.y >= HALL_HALF.y);
  return vec4f(throughPane(row, along, at.y, slope, gone + metres, thick, select(vec2f(0.0, 1e4), hallNumbers.rows[row].yz, withEaves)), gone + metres);
}

fn clearOfColumns(p: vec3f, d: vec3f) -> f32 {
  let flat = max(dot(d.xz, d.xz), 1e-6);
  var clear = 1.0;
  for (var index = 0u; index < 4u; index++) {
    let corner = COLUMN_AT * vec2f(select(-1.0, 1.0, (index & 1u) == 1u), select(-1.0, 1.0, index > 1u));
    let origin = p.xz - corner;
    let along = -dot(origin, d.xz) / flat;
    if (along > 0.02 && p.y + d.y * along < ${f(hall.tall)}) {
      let soft = 0.01 + along * ${f(H.sunDisc)};
      clear *= smoothstep(${f(column.reach)} - soft, ${f(column.reach)} + soft, length(origin + d.xz * along));
    }
  }
  return clear;
}

fn clearOfBody(p: vec3f, d: vec3f, middle: vec3f, size: vec3f) -> f32 {
  let origin = (p - middle) / size;
  let way = d / size;
  let along = -dot(origin, way) / dot(way, way);
  return select(1.0, smoothstep(0.9, 1.1, length(origin + way * along)), along > 0.0 && dot(origin, origin) > 1.3);
}

fn veilAt(p: vec3f) -> vec3f {
  if (sunShafts.sun.w == 0.0) {
    return vec3f(1.0);
  }
  let veil = textureSampleLevel(veilMap, clean, inShaftMap(p), 0.0);
  return mix(vec3f(1.0), veil.rgb, smoothstep(${f(HALL_VEILS.startsBelow)}, ${f(HALL_VEILS.fullBelow)}, veil.a - dot(fromMiddle(p), sunShafts.sun.xyz)));
}

fn sunInHall(p: vec3f, sun: vec3f) -> vec3f {
  let glass = windowAhead(p, sun, true);
  if (glass.w <= 0.0 || max(glass.r, max(glass.g, glass.b)) <= 0.001) {
    return vec3f(0.0);
  }
  return glass.rgb * veilAt(p) * clearOfColumns(p, sun)
    * clearOfBody(p, sun, ${vec3([seat[0], seat[1] + 0.62 * statue, 0])}, vec3f(${[0.32, 0.1, 0.1].map((size) => f(size * statue)).join(', ')}))
    * clearOfBody(p, sun, ${vec3([seat[0], seat[1] + 0.82 * statue, 0])}, vec3f(${[0.14, 0.11, 0.3].map((size) => f(size * statue)).join(', ')}));
}

fn flameSparks(p: vec3f, back: vec3f) -> vec3f {
  var total = 0.0;
  for (var index = 0u; index < ${lanterns.length}u; index++) {
    let to = LANTERNS[index] - p;
    total += pow(max(dot(back, normalize(to)), 0.0), 18.0) * ${f(H.lanternLight)} * 9.0 / (dot(to, to) * 0.12 + 1.0);
  }
  for (var index = 0u; index < 2u; index++) {
    let to = vec3f(${f(altar.front + altar.deep - 0.1)}, ${f(altar.tall + 0.62)}, select(-1.9, 1.9, index == 1u)) - p;
    total += pow(max(dot(back, normalize(to)), 0.0), 14.0) * ${f(H.candleLight)} * 4.0 / (dot(to, to) * 0.3 + 0.5);
  }
  return ${vec3(H.lantern)} * total;
}

fn hazeInHall(eye: vec3f, p: vec3f, lit: Lit, dither: f32) -> vec3f {
  let way = p - eye;
  let metres = max(length(way), 1e-3);
  let d = way / metres;
  let steep = select(d, vec3f(1e-5), abs(d) < vec3f(1e-5));
  let low = (vec3f(-HALL_HALF.x, 0.0, -HALL_HALF.z) - eye) / steep;
  let high = (vec3f(HALL_HALF.x, WELL_HALF.y, HALL_HALF.z) - eye) / steep;
  let enters = max(max(max(min(low.x, high.x), min(low.y, high.y)), min(low.z, high.z)), 0.0);
  let leaves = min(min(min(max(low.x, high.x), max(low.y, high.y)), max(low.z, high.z)), metres);
  if (leaves <= enters) {
    return vec3f(0.0);
  }
  let stride = (leaves - enters) / ${f(H.steps)};
  var total = vec3f(0.0);
  let steps = select(0, ${H.steps}, max(lit.open.r, lit.open.b) > 0.001);
  for (var step = 0; step < min(steps, ${H.steps}); step++) {
    let at = eye + d * (enters + (f32(step) + dither) * stride);
    let light = shaftAt(at);
    if (max(light.r, max(light.g, light.b)) > 0.002) {
      let curl = 0.72 + 0.6 * gradientNoise3(at * vec3f(0.9, 0.6, 0.9) + vec3f(0.0, -frame.camera.w * 0.035, frame.camera.w * 0.02), 911u);
      total += light * veilAt(at) * clearOfColumns(at, lit.sun) * curl;
    }
  }
  let toward = dot(d, lit.sun);
  let forward = 0.55 + 1.6 * pow(max(0.5 + 0.5 * toward, 0.0), 6.0);
  let axis = eye.xz - vec2f(${f(censer.front)}, ${f(censer.side)});
  let nearest = clamp(-dot(axis, d.xz) / max(dot(d.xz, d.xz), 1e-5), 0.0, metres);
  let plume = eye + d * nearest;
  let rise = plume.y - ${f(censer.tall + 0.15)};
  let sway = vec2f(sin(rise * 1.7 - frame.camera.w * 0.5), cos(rise * 1.3 - frame.camera.w * 0.37)) * 0.07 * max(rise, 0.0);
  let wide = 0.03 + 0.07 * max(rise, 0.0);
  let strays = (plume.xz - vec2f(${f(censer.front)}, ${f(censer.side)}) - sway) / wide;
  let smoke = exp(-dot(strays, strays)) * smoothstep(0.0, 0.2, rise) * exp(-max(rise, 0.0) * 0.55);
  return lit.open * total * stride * ${f(H.haze)} * forward + smoke * (0.05 * ${vec3(H.lantern)} + lit.open * sunInHall(plume, lit.sun) * 0.12);
}
`;
export const PICTURE_COUNT = glassPictures.length;
