/** @central The long coat's material, split into its parts: COAT_PARTS says where the zipper, buttons and cut edges sit on the garment, LEATHER and COAT_METAL say how each part looks, and every garment shader shades with coatColor so the fitted upper and the cloth tails always match. */
export const LEATHER = {
  hide: [0.02, 0.019, 0.021],
  lining: [0.07, 0.006, 0.01],
  cutEdge: [0.085, 0.07, 0.06],
  pebblesPerMetre: 520,
  pebbleDepth: 0.55,
  grainFadesFrom: 0.12,
  grainGoneBy: 0.45,
  creasesPerMetre: 14,
  creaseDepth: 0.5,
  gloss: 46,
  shine: 0.3,
  skyShine: 0.5,
  rimShine: 0.22,
} as const;

export const COAT_METAL = {
  steel: [0.56, 0.57, 0.6],
  gloss: 90,
  tape: [0.012, 0.012, 0.013],
} as const;

export const COAT_PARTS = {
  zipper: { halfWidth: 0.006, tapeHalfWidth: 0.016, teethPerMetre: 240, from: 0.3, to: 1.36 },
  buttons: { across: 0.062, first: 0.74, spacing: 0.125, count: 6, radius: 0.015, rim: 0.2, holeRing: 0.35, hole: 0.12 },
  edge: { width: 0.012 },
  belt: { width: 0.05, buckleHalfWidth: 0.03, buckleFrame: 0.3 },
  frontFacing: [0.15, 0.5],
} as const;

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;

export const LEATHER_WGSL = `
const PART_LEATHER = 0u;
const PART_ZIPPER_TAPE = 1u;
const PART_ZIPPER_TEETH = 2u;
const PART_BUTTON = 3u;
const PART_EDGE = 4u;
const PART_LINING = 5u;
const PART_BELT = 6u;
const PART_BUCKLE = 7u;

struct Garment {
  across: f32,
  height: f32,
  front: f32,
  edge: f32,
  belt: f32,
  lined: f32,
  grain: vec2f,
}

fn coatNoise(cell: vec2i, salt: u32) -> vec2f {
  let bits = hash3(vec3i(cell, 0), SEED + salt);
  return vec2f(f32(bits & 0xffffu), f32((bits >> 16u) & 0xffffu)) / 65535.0;
}

fn pebbles(at: vec2f) -> f32 {
  let cell = vec2i(floor(at));
  var nearest = 8.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let other = cell + vec2i(x, y);
      let away = vec2f(other) + coatNoise(other, 81u) - at;
      nearest = min(nearest, dot(away, away));
    }
  }
  return 1.0 - smoothstep(0.0, 0.55, sqrt(nearest));
}

fn creases(at: vec2f) -> f32 {
  let cell = vec2i(floor(at));
  let part = fract(at);
  let ease = part * part * (3.0 - 2.0 * part);
  let low = mix(coatNoise(cell, 82u).x, coatNoise(cell + vec2i(1, 0), 82u).x, ease.x);
  let high = mix(coatNoise(cell + vec2i(0, 1), 82u).x, coatNoise(cell + vec2i(1, 1), 82u).x, ease.x);
  return 1.0 - abs(mix(low, high, ease.y) * 2.0 - 1.0);
}

fn hideRelief(grain: vec2f) -> f32 {
  return pebbles(grain * ${f(LEATHER.pebblesPerMetre)}) * ${f(LEATHER.pebbleDepth)} + pow(creases(grain * ${f(LEATHER.creasesPerMetre)}), 6.0) * ${f(LEATHER.creaseDepth)};
}

fn buttonOffset(garment: Garment) -> vec2f {
  let row = clamp(round((garment.height - ${f(COAT_PARTS.buttons.first)}) / ${f(COAT_PARTS.buttons.spacing)}), 0.0, ${f(COAT_PARTS.buttons.count - 1)});
  return vec2f(garment.across - ${f(COAT_PARTS.buttons.across)}, garment.height - (${f(COAT_PARTS.buttons.first)} + row * ${f(COAT_PARTS.buttons.spacing)})) / ${f(COAT_PARTS.buttons.radius)};
}

fn coatPart(garment: Garment, inside: bool) -> u32 {
  if (inside && garment.lined > 0.5) {
    return PART_LINING;
  }
  if (garment.belt < ${f(COAT_PARTS.belt.width)}) {
    return select(PART_BELT, PART_BUCKLE, garment.front > 0.5 && abs(garment.across) < ${f(COAT_PARTS.belt.buckleHalfWidth)});
  }
  if (garment.edge < ${f(COAT_PARTS.edge.width)}) {
    return PART_EDGE;
  }
  if (garment.front < 0.5) {
    return PART_LEATHER;
  }
  if (length(buttonOffset(garment)) < 1.0) {
    return PART_BUTTON;
  }
  let zipped = garment.height > ${f(COAT_PARTS.zipper.from)} && garment.height < ${f(COAT_PARTS.zipper.to)};
  if (zipped && abs(garment.across) < ${f(COAT_PARTS.zipper.halfWidth)}) {
    return PART_ZIPPER_TEETH;
  }
  if (zipped && abs(garment.across) < ${f(COAT_PARTS.zipper.tapeHalfWidth)}) {
    return PART_ZIPPER_TAPE;
  }
  return PART_LEATHER;
}

struct Finish {
  albedo: vec3f,
  mirror: vec3f,
  gloss: f32,
  relief: vec2f,
}

fn leatherFinish(garment: Garment, sharp: f32) -> Finish {
  if (sharp <= 0.0) {
    return Finish(${rgb(LEATHER.hide)} * ${f(0.75 + 0.25 * LEATHER.pebbleDepth * 0.5)}, vec3f(${f(LEATHER.shine)}), ${f(LEATHER.gloss)}, vec2f(0.0));
  }
  let reach = 0.35 / ${f(LEATHER.pebblesPerMetre)};
  let here = hideRelief(garment.grain);
  let slope = vec2f(hideRelief(garment.grain + vec2f(reach, 0.0)) - here, hideRelief(garment.grain + vec2f(0.0, reach)) - here) * sharp;
  return Finish(${rgb(LEATHER.hide)} * (0.75 + 0.25 * here), vec3f(${f(LEATHER.shine)}), ${f(LEATHER.gloss)}, -slope * 2.2);
}

fn teethFinish(garment: Garment) -> Finish {
  let along = fract(garment.height * ${f(COAT_PARTS.zipper.teethPerMetre)} + select(0.0, 0.5, garment.across > 0.0));
  let tooth = smoothstep(0.08, 0.2, along) * (1.0 - smoothstep(0.62, 0.74, along));
  let dome = vec2f(garment.across / ${f(COAT_PARTS.zipper.halfWidth)}, (along - 0.4) * 2.0) * tooth;
  return Finish(mix(${rgb(COAT_METAL.tape)}, ${rgb(COAT_METAL.steel)} * 0.12, tooth), ${rgb(COAT_METAL.steel)} * tooth, ${f(COAT_METAL.gloss)}, dome * 0.7);
}

fn buttonFinish(garment: Garment) -> Finish {
  let offset = buttonOffset(garment);
  let away = length(offset);
  let rim = smoothstep(${f(1 - COAT_PARTS.buttons.rim)}, 1.0, away);
  let holes = abs(offset) - vec2f(${f(COAT_PARTS.buttons.holeRing)});
  let pierced = 1.0 - smoothstep(${f(COAT_PARTS.buttons.hole * 0.7)}, ${f(COAT_PARTS.buttons.hole)}, length(holes));
  let dome = offset * (0.35 + rim * 1.2);
  return Finish(${rgb(COAT_METAL.steel)} * 0.1 * (1.0 - pierced), ${rgb(COAT_METAL.steel)} * (1.0 - pierced), ${f(COAT_METAL.gloss)}, dome);
}

fn buckleFinish(garment: Garment) -> Finish {
  let offset = vec2f(garment.across / ${f(COAT_PARTS.belt.buckleHalfWidth)}, garment.belt / ${f(COAT_PARTS.belt.width)} * 2.0 - 1.0);
  let frame = step(${f(1 - COAT_PARTS.belt.buckleFrame)}, max(abs(offset.x), abs(offset.y)));
  return Finish(mix(${rgb(LEATHER.hide)}, ${rgb(COAT_METAL.steel)} * 0.1, frame), mix(vec3f(${f(LEATHER.shine)}), ${rgb(COAT_METAL.steel)}, frame), ${f(COAT_METAL.gloss)}, offset * frame * 0.5);
}

fn beltFinish(garment: Garment, sharp: f32) -> Finish {
  let strap = leatherFinish(garment, sharp);
  let lip = abs(garment.belt / ${f(COAT_PARTS.belt.width)} * 2.0 - 1.0);
  return Finish(strap.albedo * 0.8, strap.mirror * 1.4, strap.gloss, strap.relief + vec2f(0.0, sign(garment.belt - ${f(COAT_PARTS.belt.width / 2)}) * smoothstep(0.6, 1.0, lip) * 0.9));
}

fn finishOf(part: u32, garment: Garment, sharp: f32) -> Finish {
  switch part {
    case PART_BUCKLE: { return buckleFinish(garment); }
    case PART_BELT: { return beltFinish(garment, sharp); }
    case PART_ZIPPER_TEETH: { return teethFinish(garment); }
    case PART_BUTTON: { return buttonFinish(garment); }
    case PART_ZIPPER_TAPE: { return Finish(${rgb(COAT_METAL.tape)}, vec3f(0.02), 8.0, vec2f(0.0)); }
    case PART_EDGE: { return Finish(${rgb(LEATHER.cutEdge)}, vec3f(0.08), 12.0, vec2f(0.0)); }
    case PART_LINING: { return Finish(${rgb(LEATHER.lining)}, vec3f(0.12), 24.0, vec2f(0.0)); }
    default: { return leatherFinish(garment, sharp); }
  }
}

fn coatColor(world: vec3f, surface: vec3f, garment: Garment) -> vec3f {
  let view = normalize(frame.camera.xyz - world);
  let sun = frame.sun.xyz;
  let up = normalize(world);
  var n = normalize(surface);
  let inside = dot(n, view) < 0.0;
  if (inside) {
    n = -n;
  }
  let footprint = max(fwidth(garment.grain.x), fwidth(garment.grain.y)) * ${f(LEATHER.pebblesPerMetre)};
  let sharp = 1.0 - smoothstep(${f(LEATHER.grainFadesFrom)}, ${f(LEATHER.grainGoneBy)}, footprint);
  let finish = finishOf(coatPart(garment, inside), garment, sharp);
  let acrossCoat = normalize(dpdx(world) * dpdy(garment.grain.y) - dpdy(world) * dpdx(garment.grain.y));
  let downCoat = normalize(cross(n, acrossCoat));
  n = normalize(n + acrossCoat * finish.relief.x + downCoat * finish.relief.y);

  let shadow = terrainShadow(world + up * 0.05, sun, SHADOW_STEPS_NEAR);
  let sunLight = sunLightAt(world, sun, frame.sun.w) * shadow;
  let ambient = skyAmbient(up, sun);
  let lit = clamp(dot(n, sun), 0.0, 1.0);
  let glint = pow(clamp(dot(n, normalize(sun + view)), 0.0, 1.0), finish.gloss) * (finish.gloss + 8.0) / 25.0 * lit;
  let grazing = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 4.0);
  let mirrored = reflect(-view, n);
  let sky = ambient * (0.5 + 0.5 * dot(mirrored, up)) * ${f(LEATHER.skyShine)};
  let diffuse = finish.albedo * (sunLight * lit + ambient * (0.55 + 0.45 * dot(n, up)));
  let gleam = finish.mirror * (sunLight * glint + sky * mix(0.35, 1.0, grazing)) + finish.mirror * ambient * grazing * ${f(LEATHER.rimShine)};
  return diffuse + gleam;
}
`;
