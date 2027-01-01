/** @central Where every point of a jungle plant stands before the wind and the being move it: turned and sized by its own row, and with the feet of the giants laid along the ground that was walked round each of them (ground-lay.ts), so a root goes over an edge and down its face instead of out into the air. The picture of the jungle and its shade both stand their plants here, so a shadow always lies under what casts it. */
import { GROUND_LAY } from '../../world/roots/ground-lay.ts';
import { ASIDE_STEPS, JUNGLE_MATTER, MATTER_STEP } from '../../mesh/roots/plant-body.ts';
import { GIANT_SEEN } from '../../mesh/roots/tree-trunk.ts';
import { SETTLES_WGSL } from '../../mappings/geometry/index.ts';
import { f } from './wgsl-values.ts';

const G = GROUND_LAY;
const BODY_ENDS = [GIANT_SEEN.far, GIANT_SEEN.spare, GIANT_SEEN.whole].reduce((farther, ends) => `select(${farther}, ${f(ends)}, metres < ${f(ends)})`, f(GIANT_SEEN.distant));

export const JUNGLE_STANDS_WGSL = `
${SETTLES_WGSL}
@group(1) @binding(0) var groundLays: texture_2d<f32>;

struct PlantIn {
  @location(0) at: vec3f,
  @location(1) out: vec3f,
  @location(2) normal: vec4f,
  @location(3) paint: vec4f,
  @location(4) place: vec4f,
  @location(5) own: vec4f,
  @location(6) yields: f32,
  @location(7) lies: vec4f,
}

override isTree: bool = false;

struct Stands {
  upright: vec3f,
  normal: vec3f,
}

fn laidAt(row: i32, side: i32, step: i32) -> vec2f {
  return textureLoad(groundLays, vec2i((side % ${G.turns}) * ${G.steps + 1} + step, row), 0).rg;
}

struct Laid {
  at: vec3f,
  along: vec2f,
  folds: f32,
}

fn laidOn(at: vec3f, row: i32) -> Laid {
  let out = length(at.xz);
  let round = fract(atan2(at.z, at.x) / 6.2831853 + 1.0) * ${f(G.turns)};
  let far = min(out * ${f(G.steps / G.metres)}, ${f(G.steps - 1e-3)});
  let side = i32(round);
  let step = i32(far);
  let before = mix(laidAt(row, side, step), laidAt(row, side + 1, step), fract(round));
  let along = mix(laidAt(row, side, step + 1), laidAt(row, side + 1, step + 1), fract(round)) - before;
  let way = along / max(length(along), 1e-4);
  let folds = 1.0 - smoothstep(${f(G.folds.full)}, ${f(G.folds.none)}, at.y);
  let bent = before + along * fract(far) + vec2f(-way.y, way.x) * at.y;
  return Laid(vec3f(at.xz * mix(1.0, bent.x / max(out, 1e-4), folds), mix(at.y, bent.y, folds)).xzy, way, folds);
}

fn foldedAt(normal: vec3f, at: vec3f, laid: Laid) -> vec3f {
  let outward = at.xz / max(length(at.xz), 1e-4);
  let along = dot(normal.xz, outward);
  let turned = vec2f(along * laid.along.x - normal.y * laid.along.y, along * laid.along.y + normal.y * laid.along.x);
  return normalize(mix(normal, vec3f(normal.xz + outward * (turned.x - along), turned.y).xzy, laid.folds));
}

fn matterOf(in: PlantIn) -> u32 {
  return u32(round(in.paint.x * 255.0)) / ${MATTER_STEP}u;
}

fn asideOf(in: PlantIn) -> f32 {
  return f32(u32(round(in.paint.x * 255.0)) % ${MATTER_STEP}u) / ${f(ASIDE_STEPS)} - 1.0;
}

fn metresToGiant(in: PlantIn, eye: vec3f) -> f32 {
  return distance(vec3f(in.place.x, clamp(eye.y, in.place.y, in.place.y + in.lies.z), in.place.z), eye) / in.own.x;
}

fn reliefLeft(metres: f32) -> f32 {
  return standsBefore(${BODY_ENDS}, metres);
}

fn standsAt(in: PlantIn, size: f32, relief: f32) -> Stands {
  let turned = vec2f(cos(in.place.w), sin(in.place.w));
  let isBark = matterOf(in) == ${JUNGLE_MATTER.bark}u;
  let grown = in.at + select(in.out, -in.normal.xyz * sinksIn(in.paint.y) * (1.0 - relief), isBark);
  var body = vec3f(grown.x * turned.x - grown.z * turned.y, grown.y, grown.x * turned.y + grown.z * turned.x);
  var normal = vec3f(in.normal.x * turned.x - in.normal.z * turned.y, in.normal.y, in.normal.x * turned.y + in.normal.z * turned.x);
  if (isTree) {
    let laid = laidOn(body, i32(in.lies.x));
    normal = foldedAt(normal, body, laid);
    body = laid.at;
  }
  return Stands(body * size, normal);
}
`;
