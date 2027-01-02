/** @central A fractal whose sizes are kin and not copies. Blowing one pattern up and down gives a surface that looks the same at every size, and nothing real does: a crumb breaks off a clod, rolls down its flank and comes to rest at its foot. So a `FractalGrammar` is a layered grammar whose finer bands also take their place from the ones above. `follows` is how far a band slides down the slope of its parents, in its own widths, so it lies drawn out along their flanks and gathers below them; `washes` is how much of it a steep flank loses. Each size reads the block turned another way, so no two sizes share a face. `fractalWgsl` writes the whole stack as one function. Each layer is cut where those above have lifted the ground, and the band that `casts` is met by the eye, drawn and shaded from the very same lumps, so a shadow belongs to the clod one sees; `casts` in the answer is how much of that is left at this distance, and it ends sooner than the lumps themselves, by `KIN.castsUntil` of their width. Pixels are measured by footprint.wgsl.ts, both ways, so far ground stays crisp. All sizes read one baked block, so nothing waits for the lens and each costs one look, and a few only where it is seen aslant and close to the width of a pixel. A band its parents or its place have silenced is not looked up at all. What a grammar `spares` is how it grows thrifty: a pixel wider than `pixel` metres counts as wider than it is, `most` times at the end, so from the middle distance on fine bands go sooner, those left are read more coarsely, and a strip needs no more than one look. Only bands cut from a block can be written so: `lumps`, `cracks` and `creases`. It needs the kit of `heapedKitWgsl` and `fractalKitWgsl`, and the older `layeredWgsl` still reads such a grammar, without the kinship. */
import type { Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';
import { STRIP, FOOTPRINT_WGSL } from './footprint.wgsl.ts';
import { heededWgsl, layerLinesWgsl } from './heeds.ts';
import { LUMP_BLOCK, meanOver, meanUnder } from './lumps.wgsl.ts';
import { type CrackBand, type CreaseBand, CREASES, heapOf, heardBy, type LayeredBand, type LayeredGrammar, type LumpBand, movedBy, number } from './material-grammar.wgsl.ts';

export type FractalBand = LayeredBand & (LumpBand | CrackBand | CreaseBand) & { readonly follows?: number; readonly washes?: number };

export interface FractalGrammar extends LayeredGrammar {
  readonly bands: readonly FractalBand[];
  readonly spares?: { readonly pixel: number; readonly most: number };
}

export interface FractalKit {
  readonly grit?: string;
  readonly sampler?: string;
}

export const sparedPixel = ({ spares }: Pick<FractalGrammar, 'spares'>, pixel: number): number => (spares ? pixel * Math.min(spares.most, 1 + (pixel / spares.pixel) ** 2) : pixel);

export const CASTING = { taps: [0.12, 0.35, 1], reach: 0.14, soft: 0.006, steps: 4, lowest: 0.25, slight: 0.15 } as const;
export const KIN = { castsUntil: 0.12 } as const;

const blockLookWgsl = (name: string, block: string, sampler: string): string => `
fn ${name}(place: vec3f, strip: vec3f, seen: Footprint, texelsEach: f32) -> vec4f {
  let level = log2(max(seen.pixel * texelsEach, 1e-3));
  if (seen.long < ${f(STRIP.even)} * seen.pixel || seen.long * texelsEach < ${f(STRIP.finest)}) {
    return textureSampleLevel(${block}, ${sampler}, place, level);
  }
  let looks = i32(clamp(ceil(seen.long / (seen.pixel * ${f(STRIP.stride)})), 2.0, ${f(STRIP.looks)}));
  var found = vec4f(0.0);
  for (var look = 0; look < looks; look++) {
    found += textureSampleLevel(${block}, ${sampler}, place + strip * ((f32(look) + 0.5) / f32(looks) - 0.5), level);
  }
  return found / f32(looks);
}
`;

export const fractalKitWgsl = ({ grit = 'grit', sampler = 'gritSampler' }: FractalKit = {}): string => `
${FOOTPRINT_WGSL}${blockLookWgsl('heapLook', 'lumps', sampler)}${blockLookWgsl('gritLook', grit, sampler)}
struct Fractal {
  tone: vec3f,
  climbs: vec2f,
  lit: f32,
  casts: f32,
}

fn heapSeen(at: vec3f, seen: Footprint, metres: f32, turns: mat3x3f, moved: vec3f) -> vec4f {
  let often = 1.0 / (metres * ${f(LUMP_BLOCK.perBlock)});
  let found = heapLook(turns * at * often + moved, turns * seen.along * often, seen, often * ${f(LUMP_BLOCK.size)});
  return vec4f((found.xyz * turns) * often, found.w);
}

fn heapStands(at: vec3f, seen: Footprint, metres: f32, rare: f32, worn: f32, mean: f32, turns: mat3x3f, moved: vec3f) -> f32 {
  let often = 1.0 / (metres * ${f(LUMP_BLOCK.perBlock)});
  let level = round(log2(max(seen.pixel * often * ${f(LUMP_BLOCK.size)}, 1.0)));
  return pow(max(textureSampleLevel(lumps, ${sampler}, turns * at * often + moved, level).w - rare, 1e-4), worn) - mean;
}

fn heapLayer(spot: Spot, seen: Footprint, metres: f32, rare: f32, worn: f32, mean: f32, turns: mat3x3f, moved: vec3f) -> vec3f {
  let shown = stillSeen(metres, seen.pixel);
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let found = heapSeen(spot.at, seen, metres, turns, moved);
  let over = max(found.w - rare, 1e-4);
  let high = pow(over, worn);
  let climbs = found.xyz * select(0.0, worn * high / max(over, ${f(LUMP_BLOCK.gentlest)}), found.w > rare);
  return vec3f(high - mean, dot(climbs, spot.across), dot(climbs, spot.down)) * shown;
}

fn crackLayer(spot: Spot, seen: Footprint, metres: f32, wide: f32, mean: f32, turns: mat3x3f, moved: vec3f) -> vec3f {
  let shown = stillSeen(metres, seen.pixel);
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let found = heapSeen(spot.at, seen, metres, turns, moved);
  let deep = max(1.0 - found.w / wide, 0.0);
  let climbs = found.xyz * select(0.0, 1.0 / wide, deep > 0.0);
  return vec3f(mean - deep, dot(climbs, spot.across), dot(climbs, spot.down)) * shown;
}

fn creaseLayer(spot: Spot, seen: Footprint, metres: f32) -> vec3f {
  let shown = stillSeen(metres, seen.pixel);
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let often = 1.0 / (metres * ${f(CREASES.perBlock)});
  let found = gritLook(spot.at * often, seen.along * often, seen, often * f32(textureDimensions(${grit}).x));
  let high = length(vec2f(found.w, ${f(CREASES.soft)}));
  let climbs = found.xyz * (found.w / high * often / ${f(CREASES.crest)});
  return vec3f(high / ${f(CREASES.crest)} - ${f(CREASES.mean)}, dot(climbs, spot.across), dot(climbs, spot.down)) * shown;
}
`;

const turnsOf = (index: number): string => {
  const { rows, by } = LUMP_BLOCK.turns;
  const turned = rows.map((_, row) => rows[(row + index) % rows.length]!);
  return `mat3x3f(${[0, 1, 2].map((axis) => vec3(turned.map((row) => row[axis]! / by))).join(', ')})`;
};

const heapWords = (band: LumpBand, index: number): string => `${[band.metres, ...heapOf(band)].map(number).join(', ')}, ${turnsOf(index)}, ${vec3(movedBy(band.metres))}`;

const layerOf = (band: FractalBand, index: number): string => {
  if (band.made === 'creases') return `creaseLayer(spot, seen, ${number(band.metres)})`;
  if (band.made === 'cracks') return `crackLayer(spot, seen, ${[band.metres, band.wide, meanUnder(band.wide)].map(number).join(', ')}, ${turnsOf(index)}, ${vec3(movedBy(band.metres))})`;
  return `heapLayer(spot, seen, ${heapWords(band, index)})`;
};

const isCasting = (band: FractalBand): band is FractalBand & LumpBand => band.made === 'lumps' && band.casts === true;

const metWgsl = (name: string, band: LumpBand, index: number): string => `
fn ${name}(at: vec3f, seen: Footprint, slides: vec3f, tall: f32) -> vec3f {
  let highest = tall * ${number(1 - meanOver(band.rare, band.worn))};
  let reach = length(slides) * highest;
  if (reach < ${number(CASTING.slight * band.metres)}) {
    return at + slides * tall * heapStands(at, seen, ${heapWords(band, index)});
  }
  let fall = 2.0 * highest / ${f(CASTING.steps)};
  var ray = highest;
  var above = ray - tall * heapStands(at + slides * ray, seen, ${heapWords(band, index)});
  for (var step = 0; step < ${CASTING.steps}; step++) {
    let next = ray - fall;
    let over = next - tall * heapStands(at + slides * next, seen, ${heapWords(band, index)});
    if (over <= 0.0) {
      let met = ray - fall * above / max(above - over, 1e-6);
      let off = met - tall * heapStands(at + slides * met, seen, ${heapWords(band, index)});
      let isShort = off > 0.0;
      ray = mix(met, select(ray, next, isShort), abs(off) / max(abs(off) + select(above, -over, isShort), 1e-6));
      break;
    }
    ray = next;
    above = over;
  }
  return at + slides * ray;
}
`;

const litWgsl = (name: string, band: LumpBand, index: number): string => `
fn ${name}(at: vec3f, seen: Footprint, toward: vec3f, rises: f32, tall: f32, here: f32) -> f32 {
  let room = tall * ${number(1 - meanOver(band.rare, band.worn))} - here;
  var hidden = 0.0;
  for (var tap = 0; tap < ${CASTING.taps.length}; tap++) {
    let far = ${f(CASTING.reach)} * array(${CASTING.taps.map(f).join(', ')})[tap];
    if (room <= far * rises || hidden >= 1.0) {
      break;
    }
    hidden = max(hidden, smoothstep(0.0, ${f(CASTING.soft)}, tall * heapStands(at + toward * far, seen, ${heapWords(band, index)}) - here - far * rises));
  }
  return 1.0 - hidden;
}
`;

const kinLines = ({ name, metres, follows = 0, washes = 0 }: FractalBand): readonly string[] => [
  ...(follows || washes ? [`let ${name}Falls = leanedBy(grown.climbs, out, lying.across, lying.down);`] : []),
  ...(follows ? [`spot.at += ${name}Falls * ${number(follows * metres)} / (1.0 + length(${name}Falls));`] : []),
  ...(washes ? [`let ${name}Steep = min(length(${name}Falls), 1.0);`] : []),
];

export const fractalWgsl = (name: string, { bands, hears = [], spares }: FractalGrammar): string => {
  const casting = bands.findIndex(isCasting);
  if (bands.filter(isCasting).length > 1) throw new Error(`only one size of ${name} can cast, and the others lie on it`);
  const linesOf = (band: FractalBand, index: number): readonly string[] => {
    const above = bands.slice(0, index).map((each) => each.name);
    const { heeds = [], alone, stands, shades, tints, washes } = band;
    const heard = { name: band.name, stands: number(stands), tones: tints.map((tint) => tint + shades) as unknown as Vec3, heeds: washes ? [...heeds, { of: `${band.name}Steep`, by: -washes }] : heeds, hears: [...hears, `${band.name}Steep`], alone };
    const strong = heededWgsl(heard.heeds, above.map((each) => `${each}Is.x`), heard.hears, alone);
    const tall = `let ${band.name}Tall = ${number(stands)} * grown.casts * ${strong};`;
    const mayBeSilent = heard.heeds.length > 0;
    const casts = index === casting;
    return [
      ...kinLines(band),
      ...(casts ? [`grown.casts = stillSeen(${number(band.metres * KIN.castsUntil)}, seen.pixel);`, tall, `if (${band.name}Tall > 0.0) {`, `  spot.at = ${name}Met(spot.at, seen, (view - out * dot(view, out)) / max(dot(view, out), ${f(CASTING.lowest)}), ${band.name}Tall);`, '}'] : []),
      ...(mayBeSilent ? [`var ${band.name}Drawn = vec3f(0.0);`, `if (${strong} > 0.0) {`, `  ${band.name}Drawn = ${layerOf(band, index)};`, '}'] : []),
      ...layerLinesWgsl(heard, mayBeSilent ? `${band.name}Drawn` : layerOf(band, index), above),
      ...(casts ? [`if (${band.name}Tall > 0.0) {`, `  grown.lit = ${name}Lit(spot.at, seen, toward, rises, ${band.name}Tall, ${band.name}By * ${number(stands)} * ${band.name}Is.x);`, '}'] : []),
      ...(index < bands.length - 1 ? [`spot = raisedBy(spot, out, ${band.name}By * ${number(stands)} * ${band.name}Is);`] : []),
    ];
  };
  const cast = bands[casting];
  const casts = cast && isCasting(cast) ? `${metWgsl(`${name}Met`, cast, casting)}${litWgsl(`${name}Lit`, cast, casting)}` : '';
  return `${casts}
fn ${name}(lying: Spot, out: vec3f, view: vec3f, sun: vec3f${heardBy(hears)}) -> Fractal {
  ${spares ? 'var' : 'let'} seen = footprintOf(lying.across, lying.down);${spares ? `
  seen.pixel *= min(${f(spares.most)}, 1.0 + pow(seen.pixel / ${f(spares.pixel)}, 2.0));` : ''}
  let climb = dot(sun, out);
  let along = sun - out * climb;
  let level = max(length(along), 1e-4);
  let toward = along / level;
  let rises = max(climb, 0.05) / level;
  var spot = lying;
  var grown = Fractal(vec3f(1.0), vec2f(0.0), 1.0, 0.0);
  ${bands.flatMap(linesOf).join('\n  ')}
  return grown;
}
`;
};
