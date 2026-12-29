/** @central How a repeated part wears its four layers. `wear` tells once, at the top of the fragment, how the surface runs under the pixel; `faceOn` then reads colour, metal, lean, height and roughness of a face, and may be asked in any branch. `finedBy` lays the grain that shows only from close by over a face, and costs nothing from afar. `mendedOn` breaks the repeat of the marble with a second, much wider look at the same picture, so no crack comes back in a row. A carved line sinks and a bead stands out whichever side of a face is seen and whether the building's own frame is left- or right-handed. What is smaller than a pixel turns from lean into roughness, so nothing glitters from afar. */
import { FACE_GRID_WGSL } from './baked-faces.wgsl.ts';
import { PART_FACES, PART_PAINTS, type PartFace, partLayer } from './part-bake.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const PART_COAT = { finerUntil: [0.02, 0.1], repeatsAfter: 4.37, mends: [0.33, 0.37], hollow: [0.12, 0.55, 0.5], calms: { from: 0.02, until: 0.4, rough: 0.16 } } as const;

const C = PART_COAT;
const WHITE = vec3(PART_PAINTS.white);

export const partWgsl = (face: PartFace): string => `${partLayer(face)}, ${f(PART_FACES[face].metres)}`;

export const partCoatWgsl = (group: number, first: number): string => `
@group(${group}) @binding(${first}) var partLeans: texture_2d_array<f32>;
@group(${group}) @binding(${first + 1}) var partPaints: texture_2d_array<f32>;
@group(${group}) @binding(${first + 2}) var partSampler: sampler;
${FACE_GRID_WGSL}
struct Wear {
  on: vec2f,
  across: vec2f,
  down: vec2f,
  grid: Grid,
  foot: f32,
}

struct Coat {
  paint: vec3f,
  metal: f32,
  lean: vec2f,
  high: f32,
  rough: f32,
}

var<private> worn: Wear;

fn wear(q: vec3f, n: vec3f, on: vec2f, isMeasured: bool, slid: vec2f) {
  let across = dpdx(q);
  let down = dpdy(q);
  let onAcross = dpdx(on);
  let onDown = dpdy(on);
  let foot = max(length(across), length(down));
  if (isMeasured) {
    let grid = gridOf(n, across, down, onAcross, onDown);
    let hand = select(-1.0, 1.0, dot(across, cross(down, n)) > 0.0);
    worn = Wear(on + slid, onAcross, onDown, Grid(grid.right * hand, grid.over * hand), foot);
    return;
  }
  let much = abs(n);
  let isLevel = much.y >= max(much.x, much.z);
  let isAhead = much.x > much.z;
  let right = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), !isLevel && isAhead);
  let over = select(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0), isLevel);
  worn = Wear(
    vec2f(dot(q, right), dot(q, over)) + slid,
    vec2f(dot(across, right), dot(across, over)),
    vec2f(dot(down, right), dot(down, over)),
    Grid(right - n * dot(n, right), over - n * dot(n, over)),
    foot,
  );
}

fn faceOn(layer: i32, metres: f32) -> Coat {
  let on = worn.on / metres;
  let across = worn.across / metres;
  let down = worn.down / metres;
  let shape = textureSampleGrad(partLeans, partSampler, on, layer, across, down);
  let paint = textureSampleGrad(partPaints, partSampler, on, layer, across, down);
  return Coat(paint.rgb * paint.rgb, paint.a, shape.xy * 2.0 - 1.0, shape.z, shape.w);
}

fn mendedOn() -> Coat {
  var coat = faceOn(${partWgsl('mended')});
  let wide = ${f(PART_FACES.mended.metres * C.repeatsAfter)};
  let there = textureSampleGrad(partLeans, partSampler, worn.on.yx / wide + 0.31, ${partLayer('mended')}, worn.across.yx / wide, worn.down.yx / wide).w;
  let mends = smoothstep(${f(C.mends[0])}, ${f(C.mends[1])}, there);
  let gone = coat.metal * (1.0 - mends);
  coat.paint = mix(coat.paint, ${WHITE}, gone);
  coat.metal *= mends;
  coat.lean *= 1.0 - gone;
  return coat;
}

fn finedBy(coat: Coat, layer: i32, metres: f32) -> Coat {
  let much = 1.0 - smoothstep(metres * ${f(C.finerUntil[0])}, metres * ${f(C.finerUntil[1])}, worn.foot);
  if (much <= 0.0) {
    return coat;
  }
  let finer = faceOn(layer, metres);
  return Coat(coat.paint * mix(vec3f(1.0), finer.paint * 2.0, much * (1.0 - coat.metal)), coat.metal, coat.lean + finer.lean * much, coat.high, clamp(coat.rough + (finer.rough - 0.5) * 0.4 * much, 0.08, 1.0));
}

fn laidOver(under: Coat, veined: Coat, much: f32) -> Coat {
  let gold = veined.metal * much;
  let tinted = under.paint * mix(vec3f(1.0), veined.paint / ${WHITE}, much * (1.0 - veined.metal));
  return Coat(mix(tinted, veined.paint, gold), max(under.metal, gold), under.lean + veined.lean * much, under.high, mix(under.rough, veined.rough, gold));
}

fn leant(n: vec3f, coat: Coat) -> vec3f {
  let lean = coat.lean * min(1.0, 0.95 / max(length(coat.lean), 1e-3));
  return normalize(n * sqrt(1.0 - dot(lean, lean)) + worn.grid.right * lean.x + worn.grid.over * lean.y);
}

fn roughOf(coat: Coat) -> f32 {
  return min(coat.rough + ${f(C.calms.rough)} * smoothstep(${f(C.calms.from)}, ${f(C.calms.until)}, worn.foot), 1.0);
}

fn opennessOf(coat: Coat) -> f32 {
  return mix(${f(C.hollow[2])}, 1.0, smoothstep(${f(C.hollow[0])}, ${f(C.hollow[1])}, coat.high));
}
`;
