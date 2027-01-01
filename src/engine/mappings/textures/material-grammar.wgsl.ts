/** @central How the surface of any material goes on showing more, however close the lens comes. A material is a grammar: a short list of bands from coarse to fine, each a shape with a true width and height in metres. `strands` are threads that lie along a thing, and a finer band of them branches off both sides of the coarser one at an angle, as the barbs of a feather leave its shaft; a strand that stands below nought is a narrow cut between flat ropes; `furrows` are long cuts that flow over a body like the lines of a map and leave cushions, ropes or steps between them; `creases` are crumbs and grit without a direction; `cracks` are narrow lines where something dry has shrunk, cut where the lumps of a heap would meet, `wide` the height below which that heap lies open; `lumps` are round things in a heap (lumps.wgsl.ts); `plates` lie flat with narrow cuts between them (plates.wgsl.ts); `rings` are the years in sawn wood and `checks` the splits it dries into (rings.wgsl.ts), for which a shader brings hash3 and asks for `ringedKitWgsl`. `crisp` says how narrow a hair or a cut is beside the room round it, `like` what the band was drawn from. A new material is a new list and no new code. A band shows only while a pixel is narrower than its shape (seen-from-afar.wgsl.ts) and melts into its own mean before that, so nothing steps in or out as the lens moves and what is too fine to see costs one comparison. `grammarWgsl` writes a grammar as one function, `litAlongWgsl` the light that runs beside or between its coarsest threads, and `surfaceGrownWgsl` a body of two materials, one on what its bones thread and one on the rest. `layeredWgsl` writes a grammar whose bands also have tints of their own and hear the bands above them (heeds.ts): it gives a tone in three colours instead of one shade. Where such a grammar is `raised`, each layer is cut from the block where the layers above have lifted the surface to, so it lies along their slopes and is not laid flat through them. `castingWgsl` writes how high the bands stand that are marked `casts`, and with it how much of the sun they leave each other and where a look from the lens first meets them, so lumps have a shadow and an outline. The first three give how much lighter the spot is than its mean, and all of them how fast the surface climbs from pixel to pixel; `leanedBy` turns that climb into a slope in metres and `tippedBy` into a normal. It needs a baked block of `grit`, its sampler and MATERIAL_WGSL, and with `lumps` also their block and `heapedKitWgsl` in its place, which names grit and sampler and leaves out `stillSeen` for a shader that `measures` already. Out on a planet a place counted from its middle is too coarse a number for a grain, so a place there is counted from the last multiple of some metres, and `repeatsIn` tells whether every band of a grammar begins anew just there; a grammar of `strands` that never wanders needs only THREADS_WGSL and no block. */
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';
import { type Heed, heededWgsl, layerLinesWgsl } from './heeds.ts';
import { lumpedWgsl, LUMP_BLOCK, meanOver, meanUnder } from './lumps.wgsl.ts';
import { meanOfPlate, PLATES_WGSL, type PlateShape } from './plates.wgsl.ts';
import { type CheckShape, MEAN_OF_YEAR, meanOfCheck, RINGS_WGSL, type RingShape } from './rings.wgsl.ts';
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

export interface CrackBand extends BandSize {
  readonly made: 'cracks';
  readonly wide: number;
}

export interface LumpBand extends BandSize {
  readonly made: 'lumps';
  readonly rare: number;
  readonly worn?: number;
  readonly casts?: boolean;
}

export interface PlateBand extends BandSize, PlateShape {}

export interface RingBand extends BandSize, RingShape {}

export interface CheckBand extends BandSize, CheckShape {}

export type MaterialBand = StrandBand | FurrowBand | CreaseBand | CrackBand | LumpBand | PlateBand | RingBand | CheckBand;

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

export type LayeredBand = MaterialBand & { readonly tints: Vec3; readonly heeds?: readonly Heed[]; readonly alone?: number };

export interface LayeredGrammar extends MaterialGrammar {
  readonly raised?: boolean;
  readonly hears?: readonly string[];
  readonly bands: readonly LayeredBand[];
}

export interface LitGrammar extends MaterialGrammar {
  readonly light: ThreadLight;
}

export const CREASES = { perBlock: 5, crest: 0.58, soft: 0.04, mean: 0.5 } as const;
export const FURROWS = { flowsOver: 16, deep: 0.75, shallowest: 0.3, deepest: 1.2 } as const;

const NARROWS = 'min(1.0, 2.0 / crisp)';

const SPOTS_WGSL = `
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

fn outOf(spot: Spot) -> vec3f {
  let out = cross(spot.down, spot.across);
  return out / max(length(out), 1e-20);
}

fn raisedBy(spot: Spot, out: vec3f, high: vec3f) -> Spot {
  return Spot(spot.at + out * high.x, spot.across + out * high.y, spot.down + out * high.z);
}

fn leanedBy(climbs: vec2f, n: vec3f, across: vec3f, down: vec3f) -> vec3f {
  let first = cross(down, n);
  let second = cross(n, across);
  let area = dot(across, first);
  return (first * climbs.x + second * climbs.y) * sign(area) / max(abs(area), 1e-12);
}

fn tippedBy(climbs: vec2f, n: vec3f, across: vec3f, down: vec3f) -> vec3f {
  return normalize(n - leanedBy(climbs, n, across, down));
}
`;

export const THREADS_WGSL = `
${SEEN_FROM_AFAR_WGSL}${SPOTS_WGSL}`;

export interface MaterialKit {
  readonly grit?: string;
  readonly sampler?: string;
  readonly measures?: boolean;
}

export const materialKitWgsl = ({ grit = 'grit', sampler = 'gritSampler', measures = true }: MaterialKit = {}): string => `
${measures ? THREADS_WGSL : SPOTS_WGSL}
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
  let texels = pixelOf(spot.across, spot.down) * often * f32(textureDimensions(${grit}).x);
  return textureSampleLevel(${grit}, ${sampler}, spot.at * often, log2(max(texels, 1e-3)));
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
${PLATES_WGSL}
`;

export const MATERIAL_WGSL = materialKitWgsl();
export const heapedKitWgsl = (kit: MaterialKit = {}): string => `${materialKitWgsl(kit)}${lumpedWgsl(kit.sampler ?? 'gritSampler')}`;

export const ringedKitWgsl = (kit: MaterialKit = {}): string => `${materialKitWgsl(kit)}${RINGS_WGSL}`;

export const repeatsIn = ({ bands }: Pick<MaterialGrammar, 'bands'>, metres: number): boolean => bands.every((band) => {
  if (band.made !== 'lumps' && band.made !== 'cracks' && band.made !== 'creases') return false;
  const times = metres / (band.metres * (band.made !== 'creases' ? LUMP_BLOCK.perBlock * LUMP_BLOCK.turns.by : CREASES.perBlock));
  return Math.abs(times - Math.round(times)) < 1e-6 * times;
});

const number = (value: number): string => value.toFixed(6);
const leaves = (radians: number): string => `vec2f(${f(Math.cos(radians))}, ${f(Math.sin(radians))})`;

interface Written {
  readonly lines: readonly string[];
  readonly coarser: { readonly name: string; readonly metres: number } | null;
}

export const meanOfHair = (crisp: number): number => {
  const steps = 512;
  return Array.from({ length: steps }, (_, step) => (0.5 + 0.5 * Math.cos((2 * Math.PI * step) / steps)) ** crisp).reduce((sum, high) => sum + high, 0) / steps;
};

const movedBy = (metres: number): Vec3 => [1, 2, 3].map((axis) => (Math.abs(Math.log2(metres)) * axis * 0.381966) % 1) as unknown as Vec3;

const heapOf = ({ rare, worn = 1 }: LumpBand): readonly [number, number, number] => [rare, worn, meanOver(rare, worn)];

interface Shaped {
  readonly lies: readonly string[];
  readonly drawn: string;
  readonly coarser: Written['coarser'];
}

const shapeOf = (band: MaterialBand, coarser: Written['coarser'], stands: number, shades: number): Shaped => {
  const { name, metres } = band;
  const given = (...others: readonly number[]): string => [metres, stands, shades, ...others].map(number).join(', ');
  if (band.made === 'creases') return { lies: [], drawn: `creased(spot, ${given()})`, coarser };
  if (band.made === 'cracks') return { lies: [], drawn: `cracked(spot, ${given(band.wide, meanUnder(band.wide))}, ${vec3(movedBy(metres))})`, coarser };
  if (band.made === 'lumps') return { lies: [], drawn: `lumped(spot, ${given(...heapOf(band))}, ${vec3(movedBy(metres))})`, coarser };
  if (band.made === 'plates') return { lies: [], drawn: `plated(spot, ${given(band.longer, band.cut, meanOfPlate(band.cut))})`, coarser };
  if (band.made === 'rings') return { lies: [], drawn: `ringed(spot, ${given(band.tapers, band.bends, band.knots, MEAN_OF_YEAR)})`, coarser };
  if (band.made === 'checks') return { lies: [], drawn: `checked(spot, ${given(band.out, band.longer, band.cut, meanOfCheck(band.cut))})`, coarser };
  if (band.made === 'furrows') {
    const ways = band.ways.map((way) => vec3(normalize(way))).join(', ');
    return { lies: [], drawn: `furrowed(spot, ${given(band.crisp, band.leans, band.bends, band.crosses)}, ${ways})`, coarser };
  }
  const lies = coarser ? `branching(${coarser.name}, ${number(coarser.metres)}, ${leaves(band.branches)}, ${number(band.curls)})` : 'bent';
  return { lies: [`let ${name} = ${lies};`], drawn: `stranded(${name}, ${given(band.crisp, meanOfHair(band.crisp))})`, coarser: { name, metres } };
};

const withBand = ({ lines, coarser }: Written, band: MaterialBand): Written => {
  const { lies, drawn, coarser: next } = shapeOf(band, coarser, band.stands, band.shades);
  return { lines: [...lines, ...lies, `grown += ${drawn};`], coarser: next };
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

export const GROWN_WGSL = `
struct Grown {
  tone: vec3f,
  climbs: vec2f,
}
`;

const withLayer = ({ raised = false, hears }: LayeredGrammar) => ({ lines, coarser }: Written, band: LayeredBand, index: number, bands: readonly LayeredBand[]): Written => {
  const { lies, drawn, coarser: next } = shapeOf(band, coarser, 1, 1);
  const { name, stands, shades, tints, heeds, alone } = band;
  const heard = { name, stands: number(stands), tones: tints.map((tint) => tint + shades) as unknown as Vec3, heeds, hears, alone };
  return {
    lines: [...lines, ...lies, ...layerLinesWgsl(heard, drawn, bands.slice(0, index).map((each) => each.name)), ...(raised && index < bands.length - 1 ? [`spot = raisedBy(spot, out, ${name}By * ${number(stands)} * ${name}Is);`] : [])],
    coarser: next,
  };
};

const heardBy = (hears: readonly string[] = []): string => hears.map((each) => `, ${each}: f32`).join('');

export const layeredWgsl = (name: string, grammar: LayeredGrammar): string => {
  const { wanders, bands, raised, hears } = grammar;
  const { lines } = bands.reduce(withLayer(grammar), { lines: [], coarser: null } as Written);
  return `
fn ${name}(${raised ? 'lying' : 'spot'}: Spot, threads: Threads${heardBy(hears)}) -> Grown {${raised ? '\n  var spot = lying;\n  let out = outOf(lying);' : ''}
  let bent = ${bentBy(wanders)};
  var grown = Grown(vec3f(1.0), vec2f(0.0));
  ${lines.join('\n  ')}
  return grown;
}
`;
};

export const CASTING = { taps: [0.12, 0.35, 1], reach: 0.14, soft: 0.006, steps: 4, lowest: 0.25, slight: 0.15 } as const;

export const castingWgsl = (name: string, { bands, hears }: LayeredGrammar): string => {
  const casting = bands.filter((band) => band.made === 'lumps' && band.casts) as readonly (LumpBand & LayeredBand)[];
  const given = ['', ...(hears ?? [])].join(', ');
  const strengthOf = ({ heeds = [], alone }: LayeredBand): string => heededWgsl(heeds.filter(({ of }) => typeof of === 'string'), [], hears, alone);
  const highs = casting.map((band) => `high += ${number(band.stands)} * ${strengthOf(band)} * lumpHigh(at, pixel, ${[band.metres, ...heapOf(band)].map(number).join(', ')}, ${vec3(movedBy(band.metres))});`);
  const highest = casting.map((band) => `${number(band.stands * (1 - meanOver(band.rare, band.worn)))} * ${strengthOf(band)}`).join(' + ');
  return `
fn ${name}High(at: vec3f, pixel: f32${heardBy(hears)}) -> f32 {
  var high = 0.0;
  ${highs.join('\n  ')}
  return high;
}

fn ${name}Lit(spot: Spot, out: vec3f, sun: vec3f${heardBy(hears)}) -> f32 {
  let pixel = pixelOf(spot.across, spot.down);
  if (stillSeen(${number(Math.max(...casting.map(({ metres }) => metres)))}, pixel) <= 0.0) {
    return 1.0;
  }
  let climb = dot(sun, out);
  let along = sun - out * climb;
  let toward = along / max(length(along), 1e-4);
  let rises = max(climb, 0.05) / max(length(along), 1e-4);
  if (2.0 * (${highest}) <= ${f(CASTING.reach * CASTING.taps[0])} * rises) {
    return 1.0;
  }
  let here = ${name}High(spot.at, pixel${given});
  var hidden = 0.0;
  for (var tap = 0; tap < ${CASTING.taps.length}; tap++) {
    let far = ${f(CASTING.reach)} * array(${CASTING.taps.map(f).join(', ')})[tap];
    hidden = max(hidden, smoothstep(0.0, ${f(CASTING.soft)}, ${name}High(spot.at + toward * far, pixel${given}) - here - far * rises));
  }
  return 1.0 - hidden;
}

fn ${name}Met(spot: Spot, out: vec3f, view: vec3f${heardBy(hears)}) -> Spot {
  let pixel = pixelOf(spot.across, spot.down);
  let shown = stillSeen(${number(Math.min(...casting.map(({ metres }) => metres)))}, pixel);
  if (shown <= 0.0) {
    return spot;
  }
  let slides = (view - out * dot(view, out)) / max(dot(view, out), ${f(CASTING.lowest)}) * shown;
  let highest = ${highest};
  if (length(slides) * highest < ${number(CASTING.slight * Math.min(...casting.map(({ metres }) => metres)))}) {
    return Spot(spot.at + slides * ${name}High(spot.at, pixel${given}), spot.across, spot.down);
  }
  let fall = 2.0 * highest / ${f(CASTING.steps)};
  var ray = highest;
  var above = ray - ${name}High(spot.at + slides * ray, pixel${given});
  for (var step = 0; step < ${CASTING.steps}; step++) {
    let next = ray - fall;
    let over = next - ${name}High(spot.at + slides * next, pixel${given});
    if (over <= 0.0) {
      ray -= fall * above / max(above - over, 1e-6);
      break;
    }
    ray = next;
    above = over;
  }
  return Spot(spot.at + slides * ray, spot.across, spot.down);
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
