/** @central The faces of the parts a building repeats, each as four layers made once from nothing but numbers: its colour (albedo), the way it leans (normal), how rough it is and where it is bare metal. Marble mended with gold, the honed grain that shows from close by, gold leaf, carved stucco, riveted steel, an inlaid floor, mosaic and pile. PART_FACES says how many metres one picture covers and how deep it is; PART_PAINTS holds the colours. One picture keeps lean, height and roughness, the other colour and metal, so a pixel reads two pictures where it once reckoned seven noises. */
import { faceCoatWgsl, faceHeightWgsl, type FaceRelief, faceLeanWgsl } from './baked-faces.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const PART_FACES = {
  mended: { metres: 12, relief: 0.02 },
  honed: { metres: 1.2, relief: 0.0011 },
  gilt: { metres: 0.6, relief: 0.0024 },
  stucco: { metres: 2.4, relief: 0.05 },
  steel: { metres: 0.8, relief: 0.006 },
  inlay: { metres: 8, relief: 0.012 },
  mosaic: { metres: 12, relief: 0.016 },
  pile: { metres: 0.5, relief: 0.01 },
} as const satisfies Readonly<Record<string, FaceRelief>>;
export type PartFace = keyof typeof PART_FACES;

export const PART_PICTURE = { texels: 512 } as const;

export const PART_PAINTS = {
  white: [0.83, 0.81, 0.77],
  vein: [0.42, 0.42, 0.44],
  gold: [0.94, 0.63, 0.24],
  bole: [0.36, 0.1, 0.05],
  steel: [0.66, 0.63, 0.58],
  bareSteel: [0.56, 0.55, 0.54],
  slate: [0.44, 0.46, 0.49],
  sand: [0.71, 0.66, 0.57],
  pale: [0.5, 0.64, 0.72],
} as const;

export const PART_ROUGH = { marble: 0.36, floor: 0.42, gold: 0.34, stucco: 0.58, steel: 0.44, grout: 0.62 } as const;

const FACES = Object.keys(PART_FACES) as readonly PartFace[];
export const partLayer = (face: PartFace): number => FACES.indexOf(face);

const P = PART_PAINTS;
const R = PART_ROUGH;
const TILE = 1;

const PART_SHAPES_WGSL = `
struct Worked {
  paint: vec3f,
  metal: f32,
  high: f32,
  rough: f32,
}

fn lined(away: f32, wide: f32) -> f32 {
  return 1.0 - smoothstep(wide, wide + 0.0022, abs(away));
}

fn petalled(p: vec2f, many: f32) -> f32 {
  return length(p) / (0.62 + 0.38 * abs(cos(atan2(p.y, p.x) * many * 0.5)));
}

fn seamNoise(p: vec2f, cells: i32, salt: u32) -> f32 {
  let sway = vec2f(noise(p, vec2i(5), salt + 1u), noise(p, vec2i(5), salt + 2u));
  return noise(p + 0.035 * sway, vec2i(cells), salt);
}

fn toSeam(p: vec2f, cells: i32, salt: u32) -> f32 {
  let step_ = 0.002;
  let here = seamNoise(p, cells, salt);
  let slope = vec2f(seamNoise(p + vec2f(step_, 0.0), cells, salt), seamNoise(p + vec2f(0.0, step_), cells, salt)) - here;
  return abs(here) * step_ / max(length(slope), 0.0015);
}

fn mendedAt(p: vec2f) -> Worked {
  let sway = 0.05 * vec2f(layered(p, 3, 701u), layered(p, 3, 705u));
  let cloudy = clamp(0.5 + 0.6 * layered(p + sway, 2, 709u), 0.0, 1.0);
  let broad = 1.0 - smoothstep(0.0, 0.016, toSeam(p + sway * 0.6, 4, 713u));
  let thin = 1.0 - smoothstep(0.0, 0.006, toSeam(p + sway, 9, 717u));
  let veins = clamp(broad * cloudy + 0.5 * thin * (1.0 - cloudy), 0.0, 1.0);
  let trunk = toSeam(p, 3, 721u);
  let branch = max(toSeam(p, 7, 725u), 0.0) + 0.02 * smoothstep(0.03, 0.12, trunk);
  let gold = max(lined(trunk, 0.0024), lined(branch, 0.0011) * smoothstep(0.14, 0.08, trunk));
  let bead = max(sqrt(max(1.0 - trunk * trunk / 1.6e-5, 0.0)), 0.6 * sqrt(max(1.0 - branch * branch / 5.0e-6, 0.0)) * smoothstep(0.14, 0.08, trunk));
  let paint = mix(${vec3(P.white)}, ${vec3(P.vein)}, 0.5 * veins + 0.13 * cloudy);
  return Worked(mix(paint, ${vec3(P.gold)}, gold), gold, 0.5 + 0.45 * bead - 0.05 * veins, mix(${f(R.marble)} + 0.12 * (cloudy - 0.5) + 0.08 * veins, ${f(R.gold)}, gold));
}

fn honedAt(p: vec2f) -> Worked {
  let grain = layered(p, 22, 731u);
  let pits = smoothstep(0.34, 0.6, noise(p, vec2i(56), 735u));
  let strokes = 0.5 * noise(p, vec2i(8, 170), 736u) + 0.5 * noise(p, vec2i(150, 7), 737u);
  let tone = 0.5 + 0.09 * layered(p, 7, 738u) + 0.06 * grain - 0.12 * pits;
  return Worked(vec3f(tone), 0.0, 0.62 + 0.16 * grain + 0.12 * strokes - 0.4 * pits, 0.5 + 0.22 * grain + 0.12 * strokes + 0.25 * pits);
}

fn giltAt(p: vec2f) -> Worked {
  let leaves = p * 7.0 + 0.09 * vec2f(noise(p, vec2i(14), 741u), noise(p, vec2i(14), 742u));
  let leaf = vec2i(floor(leaves));
  let own = chances(wrapped(leaf, vec2i(7)), 743u);
  let inside = abs(fract(leaves) - 0.5);
  let lap = smoothstep(0.455, 0.49, max(inside.x, inside.y));
  let at = p * 13.0;
  var nearest = 9.0;
  for (var step_ = 0; step_ < 9; step_++) {
    let beside = vec2i(floor(at)) + vec2i(step_ % 3 - 1, step_ / 3 - 1);
    nearest = min(nearest, distance(at, vec2f(beside) + 0.5 + 0.6 * (chances(wrapped(beside, vec2i(13)), 744u).xy - 0.5)));
  }
  let worn = smoothstep(0.42, 0.66, layered(p, 5, 745u) + 0.3 * lap + 0.15 * noise(p, vec2i(60), 749u));
  let shade = 0.86 + 0.16 * own.x + 0.08 * layered(p, 9, 750u);
  let high = 0.35 + 0.36 * nearest * nearest + 0.12 * lap + 0.05 * layered(p, 40, 754u) - 0.12 * worn;
  return Worked(mix(${vec3(P.gold)} * shade, ${vec3(P.bole)}, 0.7 * worn), 1.0 - 0.75 * worn, high, ${f(R.gold)} + 0.1 * (own.y - 0.5) + 0.08 * lap + 0.24 * worn);
}

fn carvedLeaf(q: vec2f, many: f32, wide: f32) -> f32 {
  let shape = petalled(q, many) / wide;
  let turn = atan2(q.y, q.x);
  let body = sqrt(clamp(1.0 - shape * shape, 0.0, 1.0));
  return body * (0.8 + 0.2 * abs(cos(turn * many * 0.5))) - 0.12 * step(shape, 1.0) * smoothstep(0.75, 1.0, abs(cos(turn * many * 1.5)));
}

fn stuccoAt(p: vec2f) -> Worked {
  let q = (p - vec2f(0.5, 0.54)) * 2.0;
  let corner = (fract(p + vec2f(0.0, 0.46)) - 0.5) * 2.0;
  let side = vec2f(1.0 - abs(q.x), abs(q.y));
  let rose = carvedLeaf(q, 8.0, 0.62);
  let heart = sqrt(clamp(1.0 - dot(q, q) / 0.02, 0.0, 1.0));
  let sprig = carvedLeaf(side - vec2f(0.0, 0.62), 5.0, 0.3);
  let round_ = length(q);
  let strand = (round_ - 0.8) / 0.045;
  let wreath = sqrt(clamp(1.0 - strand * strand, 0.0, 1.0)) * (0.75 + 0.25 * sin(atan2(q.y, q.x) * 28.0 + round_ * 40.0));
  let bead = vec2f((fract(p.x * 24.0) - 0.5) / 24.0, p.y - 0.045);
  let beads = sqrt(clamp(1.0 - dot(bead, bead) / 0.00032, 0.0, 1.0));
  let fillet = max(lined(p.y - 0.075, 0.004), lined(p.y - 0.015, 0.004));
  let gold = max(step(0.05, beads), fillet);
  let carved = max(max(rose * 0.75, heart * 0.95), max(sprig * 0.6, wreath * 0.5));
  let high = 0.16 + 0.8 * max(carved, max(beads * 0.7, fillet * 0.35)) + 0.02 * layered(p, 26, 761u);
  let dust = 1.0 - 0.2 * (1.0 - smoothstep(0.14, 0.36, high));
  let gilt = max(gold, step(0.05, heart));
  let paint = ${vec3(P.white)} * (0.94 + 0.05 * layered(p, 6, 765u) + 0.04 * step(1.0, abs(corner.x))) * dust;
  return Worked(mix(paint, ${vec3(P.gold)}, gilt), gilt, high, mix(${f(R.stucco)}, ${f(R.gold)}, gilt));
}

fn steelAt(p: vec2f) -> Worked {
  let rivet = vec2f((fract(p.x * 8.0) - 0.5) / 8.0, min(abs(p.y - 0.1), abs(p.y - 0.9)));
  let dome = sqrt(clamp(1.0 - dot(rivet, rivet) / 0.00036, 0.0, 1.0));
  let brushed = 0.6 * noise(p, vec2i(5, 130), 771u) + 0.4 * noise(p, vec2i(11, 230), 772u);
  let chipped = smoothstep(0.4, 0.5, layered(p, 9, 773u) + 0.16 * dome);
  let stained = smoothstep(0.1, 0.6, layered(p, 4, 777u));
  let paint = ${vec3(P.steel)} * (1.0 - 0.14 * stained + 0.05 * brushed);
  return Worked(mix(paint, ${vec3(P.bareSteel)}, chipped), chipped, 0.4 + 0.5 * dome + 0.06 * brushed - 0.12 * chipped, ${f(R.steel)} + 0.08 * stained + 0.06 * brushed - 0.08 * chipped);
}

struct Slab {
  high: f32,
  open: f32,
  own: vec4f,
}

fn slabAt(p: vec2f, many: i32, joint: f32, salt: u32) -> Slab {
  let at = p * f32(many);
  let own = chances(wrapped(vec2i(floor(at)), vec2i(many)), salt);
  let inside = fract(at) - 0.5;
  let edge = (0.5 - max(abs(inside.x), abs(inside.y))) / f32(many);
  let open = smoothstep(joint * 0.5, joint * 1.6, edge);
  return Slab(open * (0.8 + 0.12 * dot(inside, own.xy - 0.5) + 0.05 * (own.z - 0.5)), open, own);
}

fn inlayAt(p: vec2f) -> Worked {
  let slab = slabAt(p, 4, 0.0022, 781u);
  let q = abs(p - 0.5);
  let toDiamond = (q.x + q.y - 0.425) * 0.7071;
  let within = step(toDiamond, 0.0);
  let toSquare = max(q.x, q.y) - 0.115;
  let heart = step(toSquare, 0.0);
  let brass = max(lined(toDiamond, 0.0022), lined(toSquare, 0.0018));
  let veined = 1.0 - smoothstep(0.0, 0.007, toSeam(p + 0.02 * slab.own.xy, 7, 785u));
  let tone = 0.93 + 0.1 * (slab.own.w - 0.5) + 0.06 * layered(p, 5, 789u) - 0.12 * veined;
  let stone = mix(mix(${vec3(P.white)}, ${vec3(P.slate)}, within * (1.0 - heart)), ${vec3(P.sand)}, heart) * tone;
  let grouted = mix(stone * 0.42, stone, slab.open);
  let trodden = smoothstep(-0.2, 0.5, layered(p, 3, 793u));
  let rough = mix(${f(R.grout)}, ${f(R.floor)} + 0.07 * (slab.own.z - 0.5) - 0.06 * trodden + 0.05 * veined, slab.open);
  return Worked(mix(grouted, ${vec3(P.gold)} * 0.85, brass), brass * 0.9, mix(slab.high, 0.72, brass), mix(rough, ${f(R.gold)} + 0.08, brass));
}

fn mosaicAt(p: vec2f) -> Worked {
  let chips = 96;
  let bent = p + 0.0012 * vec2f(noise(p, vec2i(24), 801u), noise(p, vec2i(24), 802u));
  let chip = slabAt(bent, chips, 0.0009, 803u);
  let middle = (floor(bent * f32(chips)) + 0.5) / f32(chips);
  let star = petalled(middle - 0.5, 8.0);
  let corner = petalled(fract(middle + 0.5) - 0.5, 4.0);
  let blue = max(step(star, 0.3) * step(0.19, star), step(corner, 0.158));
  let edge = max(abs(middle.x - 0.5), abs(middle.y - 0.5));
  let gold = max(max(step(abs(star - 0.3), 0.0075), step(abs(star - 0.19), 0.006)), max(step(abs(corner - 0.158), 0.006), step(0.489, edge)));
  let shade = 0.86 + 0.24 * chip.own.w;
  let glazed_ = mix(${vec3(P.white)}, ${vec3(P.pale)}, 0.8 * blue) * shade;
  let paint = mix(vec3f(0.5, 0.48, 0.44), mix(glazed_, ${vec3(P.gold)} * shade, gold), chip.open);
  let tilt = dot(fract(bent * f32(chips)) - 0.5, chip.own.xy - 0.5) * 0.5;
  return Worked(paint, gold * chip.open * 0.9, chip.open * (0.7 + tilt), mix(${f(R.grout)}, ${f(R.floor)} - 0.06 + 0.14 * chip.own.z, chip.open));
}

fn tuftsAt(p: vec2f) -> Worked {
  let combed = p + 0.02 * vec2f(noise(p, vec2i(7), 811u), noise(p, vec2i(7), 812u));
  let tufts = noise(combed, vec2i(34, 48), 813u) + 0.6 * noise(combed, vec2i(80, 110), 814u);
  let hairs = noise(combed, vec2i(130, 190), 815u);
  return Worked(vec3f(0.5 + 0.16 * tufts + 0.1 * hairs), 0.0, 0.5 + 0.34 * tufts + 0.14 * hairs, 0.86);
}

fn workedAt(p: vec2f, layer: u32) -> Worked {
  switch layer {
    case ${partLayer('mended')}u: { return mendedAt(p); }
    case ${partLayer('honed')}u: { return honedAt(p); }
    case ${partLayer('gilt')}u: { return giltAt(p); }
    case ${partLayer('stucco')}u: { return stuccoAt(p); }
    case ${partLayer('steel')}u: { return steelAt(p); }
    case ${partLayer('inlay')}u: { return inlayAt(p); }
    case ${partLayer('mosaic')}u: { return mosaicAt(p); }
    default: { return tuftsAt(p); }
  }
}
`;

export const PART_BAKE_WGSL = faceHeightWgsl(TILE, `${PART_SHAPES_WGSL}
fn heightAt(p: vec2f, layer: u32) -> vec2f {
  let worked = workedAt(p, layer);
  return vec2f(worked.high, worked.rough);
}
`, PART_PICTURE.texels);

export const PART_COAT_BAKE_WGSL = faceCoatWgsl(TILE, `${PART_SHAPES_WGSL}
fn coatAt(p: vec2f, layer: u32) -> vec4f {
  let worked = workedAt(p, layer);
  return vec4f(sqrt(clamp(worked.paint, vec3f(0.0), vec3f(1.0))), worked.metal);
}
`, PART_PICTURE.texels);

export const PART_LEAN_WGSL = faceLeanWgsl(FACES.map((face) => PART_FACES[face]), PART_PICTURE.texels);
