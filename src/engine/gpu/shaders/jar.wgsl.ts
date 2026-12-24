/** @central The jar on its table: the glass standing in the meadow behind the page, which it bends and mirrors, and the molecule turning inside. Atoms are true spheres and bonds true rods, met by each ray of light. */
export const JAR = { mostAtoms: 72, mostBonds: 88, radius: 1, height: 1.28, shoulder: 0.42, glass: 0.03 } as const;

export const jarShader = `
struct Scene {
  size: vec2f,
  seconds: f32,
  atoms: f32,
  bonds: f32,
  zoom: f32,
  busy: f32,
  unused: f32,
  corner: vec2f,
  span: vec2f,
}
struct Atom { place: vec4f, paint: vec4f }
struct Rod { from_: vec4f, to_: vec4f, paintFrom: vec4f, paintTo: vec4f }
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<storage, read> atoms: array<Atom>;
@group(0) @binding(2) var<storage, read> rods: array<Rod>;
@group(0) @binding(3) var backdrop: texture_2d<f32>;
@group(0) @binding(4) var smooth_: sampler;

const RADIUS = ${JAR.radius.toFixed(3)};
const HEIGHT = ${JAR.height.toFixed(3)};
const SHOULDER = ${JAR.shoulder.toFixed(3)};
const FLOOR = -HEIGHT - 0.02;
const SUN = vec3f(-0.52, 0.66, 0.54);
const EMBER = vec3f(1.0, 0.36, 0.16);
const DUSK = vec3f(0.16, 0.19, 0.36);

@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i32(index & 1u) * 4 - 1), f32(i32(index >> 1u) * 4 - 1), 0, 1);
}

fn hash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }

fn jarDistance(p: vec3f) -> f32 {
  let body = vec2f(length(p.xz) - RADIUS + SHOULDER, abs(p.y) - HEIGHT + SHOULDER);
  let shell = min(max(body.x, body.y), 0.0) + length(max(body, vec2f(0.0))) - SHOULDER;
  let neck = max(length(p.xz) - 0.62, abs(p.y - HEIGHT - 0.06) - 0.16);
  let lip = length(vec2f(length(p.xz) - 0.64, p.y - HEIGHT - 0.2)) - 0.055;
  let joined = min(neck, lip);
  let blend = clamp(0.5 + 0.5 * (joined - shell) / 0.12, 0.0, 1.0);
  return mix(joined, shell, blend) - 0.12 * blend * (1.0 - blend);
}

fn stopperDistance(p: vec3f) -> f32 {
  let q = vec2f(length(p.xz) - 0.56, abs(p.y - HEIGHT - 0.27) - 0.16);
  return min(max(q.x, q.y), 0.0) + length(max(q, vec2f(0.0))) - 0.05;
}

fn jarNormal(p: vec3f) -> vec3f {
  let e = vec2f(0.004, 0.0);
  return normalize(vec3f(jarDistance(p + e.xyy) - jarDistance(p - e.xyy), jarDistance(p + e.yxy) - jarDistance(p - e.yxy), jarDistance(p + e.yyx) - jarDistance(p - e.yyx)));
}

fn meadow(across: vec2f, blur: f32) -> vec3f {
  return textureSampleLevel(backdrop, smooth_, clamp(scene.corner + across * scene.span, vec2f(0.002), vec2f(0.998)), blur).rgb;
}

fn room(direction: vec3f) -> vec3f {
  let seen = meadow(vec2f(0.5 + direction.x * 0.9, 0.5 - direction.y * 0.7), 4.5);
  return seen * 1.7 + DUSK * 0.16 * max(direction.y, 0.0);
}

fn windowLight(direction: vec3f) -> f32 {
  let across = direction.xy / max(abs(direction.z), 0.05);
  let pane = smoothstep(0.75, 0.6, abs(across.x + 0.95)) * smoothstep(1.0, 0.85, abs(across.y - 0.62));
  let bar = smoothstep(0.02, 0.05, abs(across.x + 0.95)) * smoothstep(0.02, 0.05, abs(across.y - 0.62));
  return pane * bar * step(0.0, direction.z);
}

struct Met { distance: f32, normal: vec3f, paint: vec3f, lean: f32 }

fn meetMolecule(origin: vec3f, ray: vec3f, farthest: f32) -> Met {
  var met = Met(farthest, vec3f(0.0), vec3f(0.0), 0.0);
  for (var i = 0u; i < u32(scene.atoms); i++) {
    let atom = atoms[i];
    let offset = origin - atom.place.xyz;
    let b = dot(offset, ray);
    let h = b * b - dot(offset, offset) + atom.place.w * atom.place.w;
    if (h < 0.0) { continue; }
    let t = -b - sqrt(h);
    if (t > 0.0 && t < met.distance) { met = Met(t, (offset + ray * t) / atom.place.w, atom.paint.rgb, atom.paint.w); }
  }
  for (var i = 0u; i < u32(scene.bonds); i++) {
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
    if (h < 0.0 || a < 1e-6) { continue; }
    let t = (-b - sqrt(h)) / a;
    let along = (ao + t * ar) / aa;
    if (t <= 0.0 || t >= met.distance || along < 0.0 || along > 1.0) { continue; }
    met = Met(t, (offset + ray * t - axis * along) / rod.from_.w, select(rod.paintFrom.rgb, rod.paintTo.rgb, along > 0.5), 0.0);
  }
  return met;
}

fn openness(p: vec3f, normal: vec3f) -> f32 {
  var hidden = 0.0;
  for (var i = 0u; i < u32(scene.atoms); i++) {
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
  for (var i = 0u; i < u32(scene.atoms); i++) {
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
  for (var i = 0u; i < u32(scene.atoms); i++) {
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

fn shade(origin: vec3f, ray: vec3f) -> f32 {
  if (ray.y >= -0.001) { return 0.0; }
  let p = origin + ray * (FLOOR - origin.y) / ray.y;
  let toLight = normalize(SUN);
  let up = p + toLight * ((0.0 - FLOOR) / toLight.y);
  return 0.34 * smoothstep(1.35, 0.5, length(up.xz * vec2f(1.0, 0.8))) + 0.5 * smoothstep(1.5, 0.75, length(p.xz));
}

@fragment fn fragmentMain(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let view = (at.xy - scene.size * 0.5) / scene.size.y * vec2f(1.0, -1.0);
  let eye = vec3f(0.0, 0.55, 7.4);
  let forward = normalize(vec3f(0.0, -0.02, 0.0) - eye);
  let right = normalize(cross(forward, vec3f(0.0, 1.0, 0.0)));
  let up = cross(right, forward);
  let ray = normalize(forward * scene.zoom + right * view.x + up * view.y);
  let across = at.xy / scene.size;
  var colour = vec3f(0.0);
  var cover = shade(eye, ray);

  let bound = dot(eye - vec3f(0.0, 0.12, 0.0), ray);
  let hasJar = bound * bound - dot(eye, eye) + 3.4;
  if (hasJar > 0.0) {
    var t = max(-bound - sqrt(hasJar), 0.0);
    let last = -bound + sqrt(hasJar);
    var isMet = false;
    var isStopper = false;
    var nearest = 1.0;
    let pixel = t / (scene.size.y * scene.zoom);
    for (var i = 0; i < 72; i++) {
      let p = eye + ray * t;
      let glass = jarDistance(p);
      let stopper = stopperDistance(p);
      let gap = min(glass, stopper);
      nearest = min(nearest, gap);
      if (gap < 0.0015) { isMet = true; isStopper = stopper < glass; break; }
      t += gap * 0.92;
      if (t > last) { break; }
    }
    if (isMet && isStopper) {
      cover = 1.0;
      let p = eye + ray * t;
      let e = vec2f(0.004, 0.0);
      let normal = normalize(vec3f(stopperDistance(p + e.xyy) - stopperDistance(p - e.xyy), stopperDistance(p + e.yxy) - stopperDistance(p - e.yxy), stopperDistance(p + e.yyx) - stopperDistance(p - e.yyx)));
      let bark = 0.86 + 0.14 * hash(floor(vec2f(atan2(p.x, p.z) * 26.0, p.y * 60.0)));
      let lit = max(dot(normal, normalize(SUN)), 0.0);
      colour = vec3f(0.78, 0.52, 0.36) * bark * (0.32 + 0.95 * lit + 0.2 * max(normal.y, 0.0));
    } else if (isMet) {
      cover = 1.0;
      let p = eye + ray * t;
      let normal = jarNormal(p);
      let facing = clamp(dot(-ray, normal), 0.0, 1.0);
      let slant = 1.0 - facing;
      let edge = pow(max(slant, 0.0), 3.2);
      let bend = vec2f(-dot(normal, right), dot(normal, up)) * pow(max(slant, 0.0), 2.4) * 0.3;
      let inside = p + ray * 0.01;
      let met = meetMolecule(inside, ray, 6.0);
      var within = meadow(across + bend, 0.6 + 2.0 * edge) * vec3f(0.93, 0.97, 0.98);
      if (met.distance < 6.0) { within = shadeMolecule(inside + ray * met.distance, ray, met); }
      within += leanGlow(inside, ray, met.distance) * (0.8 + 0.2 * sin(scene.seconds * 1.3));
      let mote = hash(floor(at.xy * 0.5));
      within += scene.busy * 0.05 * mote;
      let bounced = reflect(ray, normal);
      let shine = 0.04 + 0.86 * edge;
      let inner = pow(max(slant, 0.0), 1.4) * 0.16;
      colour = within * (1.0 - shine * 0.8 - inner) + room(bounced) * shine + EMBER * edge * 0.22;
      colour += vec3f(1.0, 0.94, 0.86) * windowLight(bounced) * 0.3;
      colour += vec3f(1.0, 0.85, 0.72) * pow(max(dot(bounced, normalize(SUN)), 0.0), 90.0) * 1.4;
      colour += vec3f(0.6, 0.75, 1.0) * pow(max(dot(bounced, normalize(vec3f(0.85, 0.25, 0.3))), 0.0), 24.0) * 0.28;
    } else if (nearest < pixel * 1.5) {
      colour = meadow(across, 2.0) * 1.2 + EMBER * 0.1;
      cover = max(cover, 1.0 - nearest / (pixel * 1.5));
    }
  }
  let dither = (hash(at.xy + fract(scene.seconds)) - 0.5) / 255.0;
  return vec4f((pow(clamp(colour, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)) + dither * step(0.999, cover)) * cover, cover);
}
`;
