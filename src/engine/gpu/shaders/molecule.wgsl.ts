/** @central The molecule hanging free in front of the living world, which its atoms mirror. Atoms are true spheres and bonds true rods, met by each ray of light. Everything around it stays clear. */
import { COVER_WGSL } from './screen.wgsl.ts';

export const MOLECULE_PICTURE = { mostAtoms: 100, mostBonds: 400, reach: 1, mirror: [64, 36], mirrorSamples: 6 } as const;

export const mirrorShader = `
${COVER_WGSL}
@group(0) @binding(0) var world: texture_2d<f32>;
@group(0) @binding(1) var smooth_: sampler;

@fragment fn fragmentMain(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let size = vec2f(${MOLECULE_PICTURE.mirror.join('.0, ')}.0);
  var sum = vec3f(0.0);
  for (var i = 0; i < ${MOLECULE_PICTURE.mirrorSamples ** 2}; i++) {
    let beside = (vec2f(f32(i % ${MOLECULE_PICTURE.mirrorSamples}), f32(i / ${MOLECULE_PICTURE.mirrorSamples})) + 0.5) / ${MOLECULE_PICTURE.mirrorSamples}.0 - 0.5;
    sum += pow(max(textureSampleLevel(world, smooth_, (at.xy + beside * 2.0) / size, 0.0).rgb, vec3f(0.0)), vec3f(2.2));
  }
  return vec4f(sum / ${MOLECULE_PICTURE.mirrorSamples ** 2}.0, 1.0);
}
`;

export const moleculeShader = `
struct Scene {
  size: vec2f,
  seconds: f32,
  atoms: f32,
  bonds: f32,
  zoom: f32,
  unusedA: f32,
  unusedB: f32,
}
struct Atom { place: vec4f, paint: vec4f }
struct Rod { from_: vec4f, to_: vec4f, paintFrom: vec4f, paintTo: vec4f }
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<storage, read> atoms: array<Atom>;
@group(0) @binding(2) var<storage, read> rods: array<Rod>;
@group(0) @binding(3) var world: texture_2d<f32>;
@group(0) @binding(4) var smooth_: sampler;

const GLOW_REACH = ${(MOLECULE_PICTURE.reach * 1.45).toFixed(3)};
const EDGE_SAMPLES = array(vec2f(-0.375, -0.125), vec2f(0.125, -0.375), vec2f(0.375, 0.125), vec2f(-0.125, 0.375));
const NOWHERE = 100.0;
const SUN = vec3f(-0.52, 0.66, 0.54);
const EMBER = vec3f(1.0, 0.36, 0.16);
const DUSK = vec3f(0.16, 0.19, 0.36);

@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i32(index & 1u) * 4 - 1), f32(i32(index >> 1u) * 4 - 1), 0, 1);
}

fn hash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }

fn room(direction: vec3f) -> vec3f {
  let seen = textureSampleLevel(world, smooth_, vec2f(0.5 + direction.x * 0.45, 0.5 - direction.y * 0.45), 0.0).rgb;
  return seen * 1.7 + DUSK * 0.16 * max(direction.y, 0.0);
}

fn windowLight(direction: vec3f) -> f32 {
  let across = direction.xy / max(abs(direction.z), 0.05);
  let pane = smoothstep(0.75, 0.6, abs(across.x + 0.95)) * smoothstep(1.0, 0.85, abs(across.y - 0.62));
  let bar = smoothstep(0.02, 0.05, abs(across.x + 0.95)) * smoothstep(0.02, 0.05, abs(across.y - 0.62));
  return pane * bar * step(0.0, direction.z);
}

struct Met { distance: f32, normal: vec3f, paint: vec3f, isAtEdge: bool }

fn meetMolecule(origin: vec3f, ray: vec3f, pixel: f32) -> Met {
  var met = Met(NOWHERE, vec3f(0.0), vec3f(0.0), false);
  var isAtEdge = false;
  for (var i = 0u; i < min(u32(scene.atoms), ${MOLECULE_PICTURE.mostAtoms}u); i++) {
    let atom = atoms[i];
    let offset = origin - atom.place.xyz;
    let b = dot(offset, ray);
    let h = b * b - dot(offset, offset) + atom.place.w * atom.place.w;
    isAtEdge = isAtEdge || abs(h) < 3.0 * pixel * atom.place.w;
    if (h < 0.0) { continue; }
    let t = -b - sqrt(h);
    if (t > 0.0 && t < met.distance) { met = Met(t, (offset + ray * t) / atom.place.w, atom.paint.rgb, false); }
  }
  for (var i = 0u; i < min(u32(scene.bonds), ${MOLECULE_PICTURE.mostBonds}u); i++) {
    let rod = rods[i];
    let axis = rod.to_.xyz - rod.from_.xyz;
    let offset = origin - rod.from_.xyz;
    let aa = dot(axis, axis);
    let ar = dot(axis, ray);
    let ao = dot(axis, offset);
    let a = aa - ar * ar;
    let b = aa * dot(offset, ray) - ao * ar;
    let c = aa * dot(offset, offset) - ao * ao - rod.from_.w * rod.from_.w * aa;
    let h = b * b - a * c;
    if (a < 1e-6) { continue; }
    let t = (-b - sqrt(max(h, 0.0))) / a;
    let along = (ao + t * ar) / aa;
    isAtEdge = isAtEdge || (abs(h) < 3.0 * pixel * rod.from_.w * a * aa && along > 0.0 && along < 1.0);
    if (h < 0.0) { continue; }
    if (t <= 0.0 || t >= met.distance || along < 0.0 || along > 1.0) { continue; }
    met = Met(t, (offset + ray * t - axis * along) / rod.from_.w, select(rod.paintFrom.rgb, rod.paintTo.rgb, along > 0.5), false);
  }
  met.isAtEdge = isAtEdge;
  return met;
}

fn openness(p: vec3f, normal: vec3f) -> f32 {
  var hidden = 0.0;
  for (var i = 0u; i < min(u32(scene.atoms), ${MOLECULE_PICTURE.mostAtoms}u); i++) {
    let gap = atoms[i].place.xyz - p;
    let apart = length(gap);
    let size = atoms[i].place.w;
    if (apart < size * 1.02) { continue; }
    hidden += clamp(dot(normal, gap / apart), 0.0, 1.0) * size * size / (apart * apart);
  }
  return exp(-0.9 * hidden);
}

fn shadowOn(p: vec3f, toLight: vec3f) -> f32 {
  var light = 1.0;
  for (var i = 0u; i < min(u32(scene.atoms), ${MOLECULE_PICTURE.mostAtoms}u); i++) {
    let gap = atoms[i].place.xyz - p;
    let along = dot(gap, toLight);
    if (along < atoms[i].place.w * 0.5) { continue; }
    let miss = sqrt(max(dot(gap, gap) - along * along, 0.0));
    light = min(light, smoothstep(atoms[i].place.w * 0.7, atoms[i].place.w * 0.7 + 0.12 + along * 0.18, miss));
  }
  return light;
}

fn leanGlow(origin: vec3f, ray: vec3f, farthest: f32) -> vec3f {
  var glow = vec3f(0.0);
  for (var i = 0u; i < min(u32(scene.atoms), ${MOLECULE_PICTURE.mostAtoms}u); i++) {
    let atom = atoms[i];
    let gap = atom.place.xyz - origin;
    let along = min(dot(gap, ray), farthest);
    if (along < 0.0) { continue; }
    let miss = length(gap - ray * along) / (atom.place.w * 1.75);
    let tint = select(vec3f(0.35, 0.62, 1.0), EMBER, atom.paint.w < 0.0);
    glow += tint * abs(atom.paint.w) * exp(-miss * miss * 1.6) * 0.42;
  }
  return glow;
}

fn shadeMolecule(p: vec3f, ray: vec3f, met: Met) -> vec3f {
  let toLight = normalize(SUN);
  let lit = max(dot(met.normal, toLight), 0.0) * shadowOn(p + met.normal * 0.01, toLight);
  let open = openness(p, met.normal);
  let above = 0.5 + 0.5 * met.normal.y;
  var colour = met.paint * (mix(vec3f(0.3, 0.27, 0.26), DUSK * 1.5 + 0.12, above) * open + vec3f(1.0, 0.9, 0.8) * lit * 1.12);
  let bounced = reflect(ray, met.normal);
  let edge = pow(1.0 - clamp(dot(-ray, met.normal), 0.0, 1.0), 4.0);
  colour += room(bounced) * (0.05 + 0.5 * edge) * open;
  colour += vec3f(1.0, 0.95, 0.88) * windowLight(bounced) * 0.55;
  return colour;
}

fn seenAlong(eye: vec3f, ray: vec3f, met: Met) -> vec4f {
  if (met.distance >= NOWHERE) { return vec4f(0.0); }
  return vec4f(shadeMolecule(eye + ray * met.distance, ray, met), 1.0);
}

@fragment fn fragmentMain(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let eye = vec3f(0.0, 0.55, 7.4);
  let forward = normalize(-eye);
  let right = normalize(cross(forward, vec3f(0.0, 1.0, 0.0)));
  let up = cross(right, forward);
  let view = (at.xy - scene.size * 0.5) / scene.size.y * vec2f(1.0, -1.0);
  let ray = normalize(forward * scene.zoom + right * view.x + up * view.y);
  let nearest = dot(eye, ray);
  if (dot(eye, eye) - nearest * nearest > GLOW_REACH * GLOW_REACH) { return vec4f(0.0); }

  let pixel = length(eye) / (scene.size.y * scene.zoom);
  let met = meetMolecule(eye, ray, pixel);
  var seen = seenAlong(eye, ray, met);
  if (met.isAtEdge) {
    seen = vec4f(0.0);
    for (var i = 0; i < 4; i++) {
      let beside = view + EDGE_SAMPLES[i] / scene.size.y;
      let slanted = normalize(forward * scene.zoom + right * beside.x + up * beside.y);
      seen += seenAlong(eye, slanted, meetMolecule(eye, slanted, pixel)) * 0.25;
    }
  }
  let glow = leanGlow(eye, ray, met.distance) * (0.8 + 0.2 * sin(scene.seconds * 1.3));
  let solid = pow(clamp(seen.rgb / max(seen.a, 0.001) + glow, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)) * seen.a;
  let halo = glow * (1.0 - seen.a);
  let dither = (hash(at.xy + fract(scene.seconds)) - 0.5) / 255.0;
  return vec4f(solid + halo + dither * seen.a, seen.a);
}
`;
