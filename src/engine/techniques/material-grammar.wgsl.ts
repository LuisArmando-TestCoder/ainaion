/** @central How the surface of any material goes on showing more, however close the lens comes. A material is a grammar: a short list of bands from coarse to fine, each a shape with a true width and height in metres. `strands` are threads that lie along a thing, and a finer band of them branches off both sides of the coarser one at an angle, as the barbs of a feather leave its shaft; `furrows` are long cuts that flow over a body like the lines of a map and leave cushions, ropes or steps between them; `creases` are crumbs and grit without a direction. `crisp` says how narrow a hair or a cut is beside the room round it, `like` what the band was drawn from. A new material is a new list and no new code. A band shows only while a pixel is narrower than its shape (seen-from-afar.wgsl.ts) and melts into its own mean before that, so nothing steps in or out as the lens moves and what is too fine to see costs one comparison. `grammarWgsl` writes a grammar as one function. It gives how much lighter the spot is than its mean and how fast the surface climbs from pixel to pixel; `tippedBy` turns that climb into a normal. It needs a baked block of `grit`, its sampler and MATERIAL_WGSL. */
import { normalize, type Vec3 } from '../math/vec3.ts';
import { f, vec3 } from '../math/wgsl-values.ts';
import { PIXEL_OF_WGSL, SEEN_FROM_AFAR_WGSL } from './seen-from-afar.wgsl.ts';

interface BandSize {
  readonly name: string;
  readonly like: string;
  readonly metres: number;
  readonly stands: number;
  readonly shades: number;
}

export interface StrandBand extends BandSize {
  readonly made: 'strands';
  readonly crisp: number;
  readonly branches: number;
  readonly curls: number;
}

export interface FurrowBand extends BandSize {
  readonly made: 'furrows';
  readonly crisp: number;
  readonly ways: readonly [Vec3, Vec3];
  readonly crosses: number;
  readonly leans: number;
  readonly bends: number;
}

export interface CreaseBand extends BandSize {
  readonly made: 'creases';
}

export type MaterialBand = StrandBand | FurrowBand | CreaseBand;

export interface MaterialGrammar {
  readonly wanders: { readonly metres: number; readonly by: number };
  readonly bands: readonly MaterialBand[];
}

export const FEATHER_GRAMMAR = {
  wanders: { metres: 2.4, by: 0.16 },
  bands: [
    { name: 'vane', like: 'soft white feathers lying over each other', made: 'strands', metres: 0.85, stands: 0.05, shades: 0.06, crisp: 1, branches: 0, curls: 0 },
    { name: 'lock', like: 'barbs that cling together and part in slits', made: 'strands', metres: 0.17, stands: 0.013, shades: 0.05, crisp: 1, branches: 0.62, curls: 0.25 },
    { name: 'barb', like: 'the bright shafts of a white down feather', made: 'strands', metres: 0.034, stands: 0.007, shades: 0.09, crisp: 2, branches: 0, curls: 0 },
    { name: 'barbule', like: 'the bent combs along a barb', made: 'strands', metres: 0.005, stands: 0.001, shades: 0.1, crisp: 3, branches: 0.85, curls: 0.35 },
  ],
} as const satisfies MaterialGrammar;

export const HIDE_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'cushion', like: 'the crossed furrows on the flank of an elephant', made: 'furrows', metres: 0.8, stands: 0.075, shades: 0.2, crisp: 5, ways: [[0.55, 0.75, -0.37], [-0.5, 0.7, 0.5]], crosses: 0.75, leans: 0.5, bends: 0.8 },
    { name: 'rope', like: 'thick folds of hide lying side by side', made: 'furrows', metres: 0.13, stands: 0.016, shades: 0.12, crisp: 2.5, ways: [[0.72, 0.42, 0.55], [-0.2, 0.85, -0.48]], crosses: 0.35, leans: 0.42, bends: 1.1 },
    { name: 'crumb', like: 'the rough crust on those folds', made: 'creases', metres: 0.034, stands: 0.0035, shades: 0.06 },
    { name: 'step', like: 'flowing terraces of the thinnest skin', made: 'furrows', metres: 0.011, stands: 0.0016, shades: 0.1, crisp: 1.6, ways: [[0.35, 0.8, 0.48], [0.8, -0.3, 0.52]], crosses: 0, leans: 0.78, bends: 1.5 },
    { name: 'grit', like: 'the grain on every terrace', made: 'creases', metres: 0.0022, stands: 0.00025, shades: 0.08 },
  ],
} as const satisfies MaterialGrammar;

export const CREASES = { perBlock: 5, crest: 0.58, soft: 0.04, mean: 0.5 } as const;
export const FURROWS = { flowsOver: 16, deep: 0.75, shallowest: 0.3, deepest: 1.2 } as const;

const NARROWS = 'min(1.0, 2.0 / crisp)';

export const MATERIAL_WGSL = `
${SEEN_FROM_AFAR_WGSL}
${PIXEL_OF_WGSL}
struct Spot {
  at: vec3f,
  across: vec3f,
  down: vec3f,
}

struct Threads {
  across: f32,
  along: f32,
  acrossGoes: vec2f,
  alongGoes: vec2f,
}

fn gritOn(spot: Spot, often: f32) -> vec4f {
  let texels = pixelOf(spot.across, spot.down) * often * f32(textureDimensions(grit).x);
  return textureSampleLevel(grit, gritSampler, spot.at * often, log2(max(texels, 1e-3)));
}

fn wandering(threads: Threads, spot: Spot, metres: f32, by: f32) -> Threads {
  let bend = gritOn(spot, 1.0 / metres);
  let goes = vec2f(dot(bend.xyz, spot.across), dot(bend.xyz, spot.down)) * by / metres;
  return Threads(threads.across + by * bend.w, threads.along, threads.acrossGoes + goes, threads.alongGoes);
}

fn branching(threads: Threads, metres: f32, leaves: vec2f, curls: f32) -> Threads {
  let local = threads.across - metres * round(threads.across / metres);
  let side = select(-1.0, 1.0, local >= 0.0);
  let outward = side * threads.acrossGoes;
  let bent = curls * abs(local) / metres;
  return Threads(
    threads.along * leaves.y - abs(local) * (leaves.x + bent),
    threads.along * leaves.x + abs(local) * leaves.y,
    threads.alongGoes * leaves.y - outward * (leaves.x + 2.0 * bent),
    threads.alongGoes * leaves.x + outward * leaves.y,
  );
}

fn stranded(threads: Threads, metres: f32, stands: f32, shades: f32, crisp: f32, mean: f32) -> vec3f {
  let shown = stillSeen(metres * ${NARROWS}, length(threads.acrossGoes));
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let turn = threads.across / metres * ${f(2 * Math.PI)};
  let high = max(0.5 + 0.5 * cos(turn), 1e-6);
  let falls = -${f(Math.PI)} * crisp * pow(high, crisp - 1.0) * sin(turn) * stands / metres;
  return vec3f((pow(high, crisp) - mean) * shades, threads.acrossGoes * falls) * shown;
}

fn cutAlong(spot: Spot, way: vec3f, metres: f32, crisp: f32, leans: f32, bend: vec4f) -> vec3f {
  let goes = vec2f(dot(way + bend.xyz, spot.across), dot(way + bend.xyz, spot.down)) / metres;
  let shown = stillSeen(${NARROWS}, length(goes));
  let place = fract((dot(way, spot.at) + bend.w) / metres);
  let climbs = place < leans;
  let below = max(1.0 - select((1.0 - place) / (1.0 - leans), place / leans, climbs), 1e-6);
  let steep = crisp * pow(below, crisp - 1.0) * select(-1.0 / (1.0 - leans), 1.0 / leans, climbs);
  return vec3f(1.0 / (crisp + 1.0) - pow(below, crisp), goes * steep) * shown;
}

fn furrowed(spot: Spot, metres: f32, stands: f32, shades: f32, crisp: f32, leans: f32, bends: f32, crosses: f32, way: vec3f, other: vec3f) -> vec3f {
  if (stillSeen(metres, pixelOf(spot.across, spot.down)) <= 0.0) {
    return vec3f(0.0);
  }
  let often = 1.0 / (metres * ${f(FURROWS.flowsOver)});
  let flow = gritOn(spot, often);
  let bend = vec4f(flow.xyz * often, flow.w) * bends * metres;
  let deep = clamp(${f(FURROWS.deep)} + vec2f(flow.w, -flow.w), vec2f(${f(FURROWS.shallowest)}), vec2f(${f(FURROWS.deepest)}));
  var cut = deep.x * cutAlong(spot, way, metres, crisp, leans, bend);
  if (crosses > 0.0) {
    cut += deep.y * crosses * cutAlong(spot, other, metres, crisp, leans, -bend);
  }
  return vec3f(cut.x * shades, cut.yz * stands);
}

fn creased(spot: Spot, metres: f32, stands: f32, shades: f32) -> vec3f {
  let shown = stillSeen(metres, pixelOf(spot.across, spot.down));
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let often = 1.0 / (metres * ${f(CREASES.perBlock)});
  let found = gritOn(spot, often);
  let high = length(vec2f(found.w, ${f(CREASES.soft)}));
  let climbs = found.xyz * (found.w / high * stands * often / ${f(CREASES.crest)});
  return vec3f((high / ${f(CREASES.crest)} - ${f(CREASES.mean)}) * shades, dot(climbs, spot.across), dot(climbs, spot.down)) * shown;
}

fn tippedBy(climbs: vec2f, n: vec3f, across: vec3f, down: vec3f) -> vec3f {
  let first = cross(down, n);
  let second = cross(n, across);
  let area = dot(across, first);
  let climb = (first * climbs.x + second * climbs.y) * sign(area) / max(abs(area), 1e-12);
  return normalize(n - climb);
}
`;

const number = (value: number): string => value.toFixed(6);
const leaves = (radians: number): string => `vec2f(${f(Math.cos(radians))}, ${f(Math.sin(radians))})`;

interface Written {
  readonly lines: readonly string[];
  readonly coarser: { readonly name: string; readonly metres: number } | null;
}

const meanOfHair = (crisp: number): number => {
  const steps = 512;
  return Array.from({ length: steps }, (_, step) => (0.5 + 0.5 * Math.cos((2 * Math.PI * step) / steps)) ** crisp).reduce((sum, high) => sum + high, 0) / steps;
};

const withBand = ({ lines, coarser }: Written, band: MaterialBand): Written => {
  const { name, metres, stands, shades } = band;
  const given = (...others: readonly number[]): string => [metres, stands, shades, ...others].map(number).join(', ');
  if (band.made === 'creases') return { lines: [...lines, `grown += creased(spot, ${given()});`], coarser };
  if (band.made === 'furrows') {
    const ways = band.ways.map((way) => vec3(normalize(way))).join(', ');
    return { lines: [...lines, `grown += furrowed(spot, ${given(band.crisp, band.leans, band.bends, band.crosses)}, ${ways});`], coarser };
  }
  const lies = coarser ? `branching(${coarser.name}, ${number(coarser.metres)}, ${leaves(band.branches)}, ${number(band.curls)})` : 'bent';
  return { lines: [...lines, `let ${name} = ${lies};`, `grown += stranded(${name}, ${given(band.crisp, meanOfHair(band.crisp))});`], coarser: { name, metres } };
};

export const grammarWgsl = (name: string, { wanders, bands }: MaterialGrammar): string => {
  const { lines } = bands.reduce(withBand, { lines: [], coarser: null } as Written);
  const bent = wanders.by > 0 ? `wandering(threads, spot, ${number(wanders.metres)}, ${number(wanders.by)})` : 'threads';
  return `
fn ${name}(spot: Spot, threads: Threads) -> vec3f {
  let bent = ${bent};
  var grown = vec3f(0.0);
  ${lines.join('\n  ')}
  return grown;
}
`;
};
