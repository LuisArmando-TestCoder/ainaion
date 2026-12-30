/** @central How the surface of any material goes on showing more, however close the lens comes. A material is a grammar: a short list of bands from coarse to fine, each a shape with a true width and height in metres. `strands` are threads that lie along a thing, and a finer band of them branches off both sides of the coarser one at an angle, as the barbs of a feather leave its shaft; a strand that stands below nought is a narrow cut between flat ropes; `furrows` are long cuts that flow over a body like the lines of a map and leave cushions, ropes or steps between them; `creases` are crumbs and grit without a direction. `crisp` says how narrow a hair or a cut is beside the room round it, `like` what the band was drawn from. A new material is a new list and no new code. A band shows only while a pixel is narrower than its shape (seen-from-afar.wgsl.ts) and melts into its own mean before that, so nothing steps in or out as the lens moves and what is too fine to see costs one comparison. `grammarWgsl` writes a grammar as one function, `litAlongWgsl` the light that runs beside or between its coarsest threads, and `surfaceGrownWgsl` a body of two materials, one on what its bones thread and one on the rest. It gives how much lighter the spot is than its mean and how fast the surface climbs from pixel to pixel; `tippedBy` turns that climb into a normal. It needs a baked block of `grit`, its sampler and MATERIAL_WGSL; a grammar of `strands` that never wanders needs only THREADS_WGSL and no block. */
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

export interface ThreadLight {
  readonly like: string;
  readonly metres: number;
  readonly aside: number;
  readonly crisp: number;
}

export interface MaterialGrammar {
  readonly wanders: { readonly metres: number; readonly by: number };
  readonly bands: readonly MaterialBand[];
}

export interface LitGrammar extends MaterialGrammar {
  readonly light: ThreadLight;
}

export const FEATHER_GRAMMAR = {
  wanders: { metres: 2.4, by: 0.16 },
  bands: [
    { name: 'vane', like: 'soft white feathers lying over each other', made: 'strands', metres: 0.85, stands: 0.05, shades: 0.06, crisp: 1, branches: 0, curls: 0 },
    { name: 'lock', like: 'barbs that cling together and part in slits', made: 'strands', metres: 0.17, stands: 0.013, shades: 0.05, crisp: 1, branches: 0.62, curls: 0.25 },
    { name: 'barb', like: 'the bright shafts of a white down feather', made: 'strands', metres: 0.034, stands: 0.007, shades: 0.09, crisp: 2, branches: 0, curls: 0 },
    { name: 'barbule', like: 'the bent combs along a barb', made: 'strands', metres: 0.005, stands: 0.001, shades: 0.1, crisp: 3, branches: 0.85, curls: 0.35 },
    { name: 'grain', like: 'the finest grain along those combs', made: 'creases', metres: 0.0011, stands: 0.00012, shades: 0.08 },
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

export const WHALE_PLEAT_GRAMMAR = {
  wanders: { metres: 26, by: 0.7 },
  bands: [
    { name: 'pleat', like: 'the round ropes of a whale throat with a narrow deep cut between them', made: 'strands', metres: 1.55, stands: -0.17, shades: -0.55, crisp: 6, branches: 0, curls: 0 },
  ],
  light: { like: 'the pale lip beside every cut, and the lines of light on the glowing whale', metres: 1.55, aside: 0.17, crisp: 16 },
} as const satisfies LitGrammar;

export const WHALE_SKIN_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'bloom', like: 'the pale speckle that clouds the cheek of a humpback', made: 'creases', metres: 0.7, stands: 0.012, shades: 0.24 },
    { name: 'flake', like: 'old skin that peels off in ragged sheets', made: 'furrows', metres: 0.24, stands: 0.007, shades: 0.13, crisp: 1.4, ways: [[0.42, 0.6, 0.68], [0.7, -0.5, 0.5]], crosses: 0, leans: 0.86, bends: 2.2 },
    { name: 'pock', like: 'small bites in the peeling skin', made: 'creases', metres: 0.05, stands: 0.0028, shades: 0.12 },
    { name: 'grain', like: 'sand on wet skin', made: 'creases', metres: 0.007, stands: 0.0008, shades: 0.14 },
    { name: 'dust', like: 'the glint of the finest sand', made: 'creases', metres: 0.0015, stands: 0.00016, shades: 0.1 },
  ],
} as const satisfies MaterialGrammar;

export const WHALE_FIN_GRAMMAR = {
  wanders: { metres: 9, by: 0.3 },
  bands: [
    { name: 'ray', like: 'the rays that hold a fish fin open', made: 'strands', metres: 1.15, stands: 0.1, shades: 0.3, crisp: 4, branches: 0, curls: 0 },
    { name: 'split', like: 'each ray parting into thinner ones toward the edge', made: 'strands', metres: 0.24, stands: 0.018, shades: 0.16, crisp: 2, branches: 0.13, curls: 0.05 },
    { name: 'bead', like: 'the joints that lie like beads along a ray', made: 'creases', metres: 0.07, stands: 0.005, shades: 0.14 },
    { name: 'dash', like: 'shining scales combed along the web between two rays', made: 'strands', metres: 0.021, stands: 0.0018, shades: 0.16, crisp: 2, branches: 0.05, curls: 0 },
    { name: 'fleck', like: 'the single grains of that shine', made: 'creases', metres: 0.0045, stands: 0.0005, shades: 0.16 },
  ],
  light: { like: 'the shining web between two rays', metres: 1.15, aside: 0.5, crisp: 2 },
} as const satisfies LitGrammar;

export const BLADE_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'ply', like: 'the soft ropes that run up a leaf of grass on both sides of its keel', made: 'strands', metres: 0.0042, stands: 0.00022, shades: 0.06, crisp: 1, branches: 0, curls: 0 },
    { name: 'vein', like: 'the pale veins in a leaf held against the sun', made: 'strands', metres: 0.0014, stands: 0.00006, shades: 0.09, crisp: 2, branches: 0, curls: 0 },
    { name: 'cell', like: 'the rows of cells that glitter between two veins', made: 'strands', metres: 0.00036, stands: 0.00001, shades: 0.06, crisp: 1, branches: 1.35, curls: 0 },
  ],
} as const satisfies MaterialGrammar;

export const CREASES = { perBlock: 5, crest: 0.58, soft: 0.04, mean: 0.5 } as const;
export const FURROWS = { flowsOver: 16, deep: 0.75, shallowest: 0.3, deepest: 1.2 } as const;

const NARROWS = 'min(1.0, 2.0 / crisp)';

export const THREADS_WGSL = `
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

fn spotOf(rest: vec3f, metresEach: f32) -> Spot {
  return Spot(rest * metresEach, dpdx(rest) * metresEach, dpdy(rest) * metresEach);
}

fn threadsOf(run: vec2f, metresEach: f32) -> Threads {
  let goes = vec4f(dpdx(run), dpdy(run)) * metresEach;
  return Threads(run.x * metresEach, run.y * metresEach, goes.xz, goes.yw);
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

fn tippedBy(climbs: vec2f, n: vec3f, across: vec3f, down: vec3f) -> vec3f {
  let first = cross(down, n);
  let second = cross(n, across);
  let area = dot(across, first);
  let climb = (first * climbs.x + second * climbs.y) * sign(area) / max(abs(area), 1e-12);
  return normalize(n - climb);
}
`;

export const MATERIAL_WGSL = `
${THREADS_WGSL}
fn threadsRound(spot: Spot, middle: vec2f, radius: f32) -> Threads {
  let off = spot.at.xy - middle;
  let turns = vec2f(-off.y, off.x) * radius / max(dot(off, off), 1e-6);
  return Threads(
    atan2(off.x, -off.y) * radius,
    spot.at.z,
    vec2f(dot(turns, spot.across.xy), dot(turns, spot.down.xy)),
    vec2f(spot.across.z, spot.down.z),
  );
}

fn litAlong(threads: Threads, metres: f32, aside: f32, crisp: f32, mean: f32) -> f32 {
  let moved = Threads(threads.across - aside * metres, threads.along, threads.acrossGoes, threads.alongGoes);
  return max(mean + stranded(moved, metres, 0.0, 1.0, crisp, mean).x, 0.0);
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

const bentBy = ({ metres, by }: MaterialGrammar['wanders']): string => (by > 0 ? `wandering(threads, spot, ${number(metres)}, ${number(by)})` : 'threads');

export const litAlongWgsl = (name: string, { wanders, light }: LitGrammar): string => `
fn ${name}(spot: Spot, threads: Threads) -> f32 {
  return litAlong(${bentBy(wanders)}, ${[light.metres, light.aside, light.crisp, meanOfHair(light.crisp)].map(number).join(', ')});
}
`;

export const grammarWgsl = (name: string, { wanders, bands }: MaterialGrammar): string => {
  const { lines } = bands.reduce(withBand, { lines: [], coarser: null } as Written);
  return `
fn ${name}(spot: Spot, threads: Threads) -> vec3f {
  let bent = ${bentBy(wanders)};
  var grown = vec3f(0.0);
  ${lines.join('\n  ')}
  return grown;
}
`;
};

export interface BodyMaterials {
  readonly threaded: MaterialGrammar;
  readonly plain: MaterialGrammar;
}

export const surfaceGrownWgsl = ({ threaded, plain }: BodyMaterials): string => `
${grammarWgsl('threadedGrown', threaded)}
${grammarWgsl('plainGrown', plain)}
fn surfaceGrown(spot: Spot, threads: Threads, share: f32) -> vec3f {
  var grown = vec3f(0.0);
  if (share > 0.0) {
    grown += share * threadedGrown(spot, threads);
  }
  if (share < 1.0) {
    grown += (1.0 - share) * plainGrown(spot, threads);
  }
  return grown;
}
`;
