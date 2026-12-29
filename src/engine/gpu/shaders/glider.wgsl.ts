/** @central Paints the staff glider after Himalayan temples: madder and saffron silk with a woven diaper, a row of lotus petals, a lapis border with a gold key fret between gold cords, red lacquered ribs, dark timber, turquoise inlay and worn gilt. The silk lets the sun through, so from below the wings glow. In flight the cloth fills and ripples here, without its shape being sent again. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { GLIDER } from '../../world/glider.ts';
import { GLIDER_MATTERS } from '../../mesh/glider-mesh.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const GLIDER_LOOK = {
  madder: [0.27, 0.017, 0.02],
  saffron: [0.62, 0.21, 0.018],
  lapis: [0.012, 0.045, 0.2],
  gold: [0.72, 0.4, 0.085],
  petal: [0.72, 0.6, 0.46],
  turquoise: [0.02, 0.27, 0.27],
  wood: [0.07, 0.027, 0.011],
  lacquer: [0.24, 0.016, 0.011],
  fills: 0.075,
  ripples: 0.012,
  shinesThrough: 0.55,
} as const;

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;
const matter = (name: (typeof GLIDER_MATTERS)[number]): number => GLIDER_MATTERS.indexOf(name);
const L = GLIDER_LOOK;

export const GLIDER_PLACE_WGSL = `
struct Placed {
  turn: vec4f,
  at: vec4f,
  air: vec4f,
}

@group(1) @binding(0) var<uniform> placed: Placed;

struct VertexIn {
  @location(0) at: vec4f,
  @location(1) normal: vec4f,
  @location(2) lies: vec4f,
}

fn gliderStands(in: VertexIn) -> vec3f {
  let turn = normalize(placed.turn);
  let load = placed.air.x;
  let pace = placed.air.y;
  let wave = sin(in.lies.x * 9.0 - frame.camera.w * (5.0 + pace * 0.9) + in.lies.z * 1.7 + in.lies.y * 3.0);
  let lift = in.normal.w * (load * ${f(L.fills)} + wave * ${f(L.ripples)} * min(pace * 0.12, 1.6) * in.lies.w);
  return placed.at.xyz + turnedBy(turn, in.at.xyz + vec3f(0.0, lift, 0.0));
}
`;

export function gliderWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}

${INTERLEAVED_WGSL}
${GLIDER_PLACE_WGSL}struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) lies: vec4f,
  @location(3) @interpolate(flat) matter: u32,
}


@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
  let turn = normalize(placed.turn);
  let world = gliderStands(in);
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, turnedBy(turn, in.normal.xyz), in.lies, u32(in.at.w));
}

fn ruled(distance: f32, half: f32, blur: f32) -> f32 {
  return 1.0 - smoothstep(half - blur, half + blur, abs(distance));
}

fn repeated(value: f32, every: f32) -> f32 {
  return (fract(value / every) - 0.5) * every;
}

fn keyFret(p: vec2f, blur: f32) -> f32 {
  let cell = vec2f(fract(p.x / 0.075) * 6.0, p.y / 0.075 * 6.0);
  let b = blur * 80.0;
  let base = ruled(cell.y - 0.5, 0.3, b);
  let left = ruled(cell.x - 0.5, 0.3, b) * step(0.3, cell.y) * step(cell.y, 4.8);
  let top = ruled(cell.y - 4.5, 0.3, b) * step(0.3, cell.x) * step(cell.x, 4.3);
  let right = ruled(cell.x - 4.0, 0.3, b) * step(2.0, cell.y) * step(cell.y, 4.8);
  let curl = ruled(cell.y - 2.3, 0.3, b) * step(2.0, cell.x) * step(cell.x, 4.3);
  return max(max(max(base, left), max(top, right)), curl) * step(0.0, cell.y) * step(cell.y, 5.2);
}

struct Silk {
  colour: vec3f,
  gilt: f32,
}

fn silkAt(lies: vec4f, blur: f32) -> Silk {
  let reach = lies.x;
  let fan = floor(lies.z / 10.0 + 0.001);
  let panel = lies.z - fan * 10.0;
  let edge = reach / max(lies.w, 0.001);
  let within = edge - reach;
  let sector = select(select(${f(GLIDER.armOpens / 4)}, ${f(GLIDER.outerOpens / 4)}, fan > 0.5), ${f(GLIDER.tailFan.opens / 2)}, fan > 1.5);
  let across = lies.y * sector * reach;
  let isSaffron = (fan > 0.5 && fan < 1.5 && panel % 2.0 > 0.5) || (fan < 0.5 && panel % 2.0 < 0.5 && panel > 1.5);
  let ground = select(select(${rgb(L.madder)}, ${rgb(L.saffron)}, isSaffron), ${rgb(L.lapis)}, fan > 1.5);
  let weave = 1.0 + 0.1 * gradientNoise3(vec3f(lies.x * 40.0, lies.y * 30.0, lies.z), 411u);
  var colour = ground * weave;
  var gilt = 0.0;

  let lattice = vec2f(lies.y * 6.0, reach / 0.085);
  let diamond = abs(fract(lattice) - 0.5);
  let isHeld = smoothstep(0.2, 0.3, reach) * step(0.2, within);
  let trellis = ruled(abs(diamond.x + diamond.y - 0.5), 0.028, blur * 9.0 + 0.012) * isHeld;
  let bud = (1.0 - smoothstep(0.1, 0.1 + blur * 14.0 + 0.02, length(diamond * vec2f(1.0, 1.0)))) * isHeld;
  colour = mix(colour, mix(ground * 1.9 + 0.01, ${rgb(L.gold)} * 0.55, 0.45), trellis * 0.55);
  gilt = max(gilt, bud * 0.8);

  let petals = 7.0;
  let leaf = (fract(lies.y * petals) - 0.5) * 2.0;
  let height = (within - 0.135) / 0.085;
  let outline = height - sqrt(max(1.0 - leaf * leaf, 0.0)) * (0.72 + 0.28 * (1.0 - abs(leaf)));
  let soft = blur * 12.0 + 0.03;
  let isLeaf = (1.0 - smoothstep(-soft, soft, outline)) * step(0.0, height);
  let petal = mix(${rgb(L.petal)}, ${rgb(L.turquoise)}, smoothstep(0.15, 0.85, 1.0 - height + 0.35 * abs(leaf)));
  colour = mix(colour, petal, isLeaf * 0.92);
  gilt = max(gilt, ruled(outline, 0.07, soft) * step(-0.05, height));

  let isBorder = 1.0 - smoothstep(0.135 - blur, 0.135 + blur, within);
  colour = mix(colour, ${rgb(L.lapis)} * weave, isBorder);
  gilt = gilt * (1.0 - isBorder);
  gilt = max(gilt, keyFret(vec2f(across, within - 0.036), blur) * step(0.02, within) * isBorder * 0.9);
  gilt = max(gilt, max(ruled(within - 0.128, 0.0055, blur), ruled(within - 0.02, 0.0055, blur)));
  colour = mix(colour, ${rgb(L.madder)}, 1.0 - smoothstep(0.012 - blur, 0.012 + blur, within));

  let ray = 1.0 - smoothstep(0.17, 0.2, reach);
  let beams = smoothstep(0.35, 0.65, abs(fract(lies.y * 4.0) - 0.5) * 2.0);
  colour = mix(colour, mix(${rgb(L.saffron)}, ${rgb(L.madder)}, beams), ray);
  gilt = max(gilt * (1.0 - ray), ruled(reach - 0.2, 0.006, blur));
  return Silk(mix(colour, ${rgb(L.gold)}, clamp(gilt, 0.0, 1.0)), clamp(gilt, 0.0, 1.0));
}

fn drumAt(lies: vec4f) -> f32 {
  let round = fract(lies.y + placed.air.z);
  let along = (lies.x - 0.742) / 0.108;
  let lotus = abs(fract(round * 8.0) - 0.5) * 2.0;
  let bead = length(vec2f((fract(round * 24.0) - 0.5) * 0.9, (abs(along - 0.5) - 0.42) * 9.0));
  let arch = abs(along - 0.22 - 0.5 * sqrt(max(1.0 - lotus * lotus, 0.0)));
  let stem = max(1.0 - smoothstep(0.03, 0.08, arch), 1.0 - smoothstep(0.05, 0.12, abs(lotus - 0.04)) * step(0.2, along));
  return max(stem * step(0.14, along) * step(along, 0.86), 1.0 - smoothstep(0.22, 0.42, bead));
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let blur = max(length(fwidth(in.lies.xy * vec2f(1.0, max(in.lies.x, 0.05) * 0.45))) * 0.7, 0.0006);
  if (cutAway(in.world) || interleaved(in.clip.xy, frame.screen.z % 64.0) >= placed.air.w) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let view = normalize(frame.camera.xyz - in.world);
  let sun = frame.sun.xyz;
  let faced = normalize(in.normal);
  let isBehind = dot(faced, view) < 0.0;
  let n = select(faced, -faced, isBehind);
  if (in.matter == ${matter('cloth')}u) {
    let silk = silkAt(in.lies, min(blur, 0.05));
    let lit = litSurface(in.world, n, silk.colour, 1.0);
    let through = max(dot(-n, sun), 0.0);
    var glow = vec3f(0.0);
    if (through > 0.0) {
      let deep = silk.colour * sqrt(max(silk.colour, vec3f(0.0)));
      glow = deep * sunLightAt(in.world, sun, frame.sun.w) * through * ${f(L.shinesThrough)} * mix(1.6, 0.25, silk.gilt) * groundVisibility(in.world, sun, SHADOW_STEPS_NEAR);
    }
    let sheen = pow(max(dot(n, normalize(sun + view)), 0.0), mix(14.0, 60.0, silk.gilt)) * mix(0.05, 0.5, silk.gilt) * max(dot(n, sun), 0.0);
    return vec4f(lit + glow + silk.colour * sheen * sunLightAt(in.world, sun, frame.sun.w), 1.0);
  }
  var albedo = ${rgb(L.gold)};
  var gloss = 1.0;
  let worn = gradientNoise3(vec3f(in.lies.x * 34.0, in.lies.y * 9.0, f32(in.matter)), 421u);
  if (in.matter == ${matter('wood')}u) {
    let fibre = gradientNoise3(vec3f(in.lies.x * 7.0, in.lies.y * 22.0, 3.0), 422u);
    albedo = ${rgb(L.wood)} * (1.0 + 0.7 * fibre);
    gloss = 0.04;
  } else if (in.matter == ${matter('lacquer')}u) {
    let cord = max(ruled(repeated(in.lies.x, 0.235), 0.011, 0.002), ruled(repeated(in.lies.x + 0.018, 0.235), 0.0035, 0.0015));
    albedo = mix(${rgb(L.lacquer)} * (1.0 + 0.25 * worn), ${rgb(L.gold)}, cord);
    gloss = mix(0.7, 1.0, cord);
  } else if (in.matter == ${matter('turquoise')}u) {
    let vein = smoothstep(0.32, 0.42, abs(gradientNoise3(vec3f(in.lies.x * 90.0, in.lies.y * 14.0, 8.0), 423u)));
    albedo = mix(${rgb(L.turquoise)} * (1.0 + 0.5 * worn), ${rgb(L.wood)}, vein * 0.6);
    gloss = 0.5;
  } else if (in.matter == ${matter('drum')}u) {
    let raised = drumAt(in.lies);
    albedo = mix(${rgb(L.madder)} * 0.5, ${rgb(L.gold)}, raised);
    gloss = mix(0.35, 1.0, raised);
  } else {
    albedo *= 1.0 - 0.3 * smoothstep(0.1, 0.5, worn);
  }
  let lit = litSurface(in.world, n, albedo, 1.0);
  let shine = pow(max(dot(n, normalize(sun + view)), 0.0), 70.0) * gloss * max(dot(n, sun), 0.0);
  let mirrored = pow(max(1.0 - max(dot(n, view), 0.0), 0.0), 3.0) * 0.5 + 0.18;
  let isGold = gloss * step(0.3, albedo.r) * step(albedo.b, 0.2);
  let sky = skyAmbient(reflect(-view, n), sun) * mirrored * mix(vec3f(gloss * 0.25), albedo * 1.5, isGold);
  return vec4f(lit + shine * mix(vec3f(0.5), albedo * 2.0, isGold) * sunLightAt(in.world, sun, frame.sun.w) + sky, 1.0);
}
`;
}
