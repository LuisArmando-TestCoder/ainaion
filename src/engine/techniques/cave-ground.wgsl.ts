/** @central What the ground, the walls and the roofs under the earth are made of, for every cave there is and any rock elsewhere. Limestone lies in bent beds that stand out as ledges, thin courses in the thick ones and both broken into blocks; it is cut by cracks, stained by the water that ran down it, and its skin is LIMESTONE_GRAMMAR, which goes on from a thin bed to the dust on it. Where it is level, soil gathers in its hollows, stones lie in the soil, which is the same earth as on any planet (SOIL_GRAMMAR in engine/mappings/textures), and the one moss of all standing things (living-moss) takes what is damp and lies up. Rock, soil and moss are each worked out only where they can be seen. By water everything is dark, smooth and shining, and under it the bed is gravel and silt. `broadRelief` is its layered shape (mappings/geometry/bedded-rock), which the mesh is pushed by as well. Heights are metres, and every layer melts away before it grows smaller than a pixel. `caveGroundWgsl` writes it for any other look and any other name of the grit. It needs that texture, the block of `lumps`, their sampler and hash3. */
import { beddedRockWgsl } from '../mappings/geometry/index.ts';
import type { SettingsLike } from '../math/settings-type.ts';
import { f, vec3 } from '../math/wgsl-values.ts';
import { GROWN_WGSL, heapedKitWgsl, layeredWgsl, LIMESTONE_GRAMMAR, LIVING_MOSS, LIVING_MOSS_WGSL, SOIL_GRAMMAR, THRIFT_WGSL } from '../mappings/textures/index.ts';

export const CAVE_GROUND = {
  level: [0.5, 0.86],
  mass: { metres: 9.5, wall: 0.42, floor: 0.05 },
  beds: { tall: 5.4, long: 41, bends: 0.5, ledges: 0.24, crisp: 0.3 },
  lumps: { metres: 2.7, wall: 0.17, floor: 0.035 },
  courses: { tall: 2.1, long: 38, stands: 0.15, crisp: 0.14, shades: 0.22 },
  blocks: { across: 2.6, tall: 13, stands: 0.1, crisp: 0.14 },
  recess: 0.24,
  chips: { metres: 1.13, stands: 0.05 },
  deepens: 1.8,
  thriftiest: 2.5,
  eases: 0.4,
  cracks: { metres: 8.6, wide: 0.03, deep: 0.7, rare: [0.02, 0.2] },
  stains: { across: 1.9, down: 21, dark: [0.14, 0.42], pale: [0.2, 0.5] },
  rock: { grey: [0.36, 0.345, 0.315], dark: [0.17, 0.17, 0.168], ochre: [0.37, 0.25, 0.135], pale: [0.56, 0.53, 0.465], black: [0.045, 0.048, 0.05] },
  soil: { settles: [0.42, 0.66], swells: { metres: 1.7, stands: 0.06 }, clods: { metres: 0.36 }, crumbs: { metres: 0.085 }, packed: 0.35, dark: [0.095, 0.071, 0.049], dry: [0.22, 0.17, 0.117], silt: [0.15, 0.135, 0.1] },
  stones: [{ cell: 0.62, sizes: [0.1, 0.3], share: 0.3, byWater: 0.55 }, { cell: 0.17, sizes: [0.12, 0.34], share: 0.34, byWater: 0.95 }],
  moss: { paint: [0.05, 0.085, 0.022], patches: 5.5, cushions: 0.62, tufts: 0.07, byWet: 0.6, inHollows: 0.1 },
  wet: { until: 0.75, ragged: 0.5, darkens: 0.42, seeps: 0.55 },
  polish: { rock: 0.62, soil: 0.86, moss: 0.95, wet: 0.24, puddle: 0.09 },
} as const;

type Ground = SettingsLike<typeof CAVE_GROUND>;

export type CaveGroundLook = Omit<Ground, 'stones'> & { readonly stones: readonly Ground['stones'][number][] };

export interface GritRead {
  readonly grit: string;
  readonly sampler: string;
}

const GRIT_READ: GritRead = { grit: 'grit', sampler: 'grainSampler' };
const often = (metres: number): string => f(1 / metres);
const range = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;

const stonesIn = (cell: number, sizes: readonly [number, number], salt: number): string => `stoneIn(p, bend, ${f(cell)}, vec2f(${range(sizes)}), ${salt}u, `;

const anyOf = (covers: readonly string[]): string => covers.reduce((most, one) => (most ? `max(${most}, ${one})` : one), '') || '0.0';

export const caveGroundWgsl = (G: CaveGroundLook, { grit, sampler }: GritRead = GRIT_READ): string => `
${heapedKitWgsl({ grit, sampler })}${GROWN_WGSL}${THRIFT_WGSL}${layeredWgsl('soilGrown', SOIL_GRAMMAR)}${layeredWgsl('limestoneGrown', LIMESTONE_GRAMMAR)}${LIVING_MOSS_WGSL}${beddedRockWgsl(G, { grit, sampler })}
struct LooseStone {
  leans: vec3f,
  covers: f32,
  own: f32,
  shades: f32,
}

fn stoneIn(p: vec3f, bend: vec2f, cell: f32, sizes: vec2f, salt: u32, share: f32, pixel: f32) -> LooseStone {
  let spot = p.xz / cell + bend;
  let home = floor(spot);
  let h = hash3(vec3i(vec2i(home), 0), salt);
  let own = f32(h >> 24u) / 255.0;
  let seen = 1.0 - smoothstep(0.1, 0.35, pixel / cell);
  if (own > share || seen <= 0.0) {
    return LooseStone(vec3f(0.0), 0.0, 0.0, 0.0);
  }
  let size = mix(sizes.x, sizes.y, fract(own * 57.31));
  let middle = 0.5 + (vec2f(f32(h & 255u), f32((h >> 8u) & 255u)) / 255.0 - 0.5) * (1.0 - 2.0 * size) * 0.95;
  let turn = own * 40.0;
  let along = vec2f(cos(turn), sin(turn));
  let across = vec2f(-along.y, along.x);
  let offset = spot - home - middle;
  let local = vec2f(dot(offset, along), dot(offset, across) * 1.4) / size;
  let out = length(local);
  let blur = clamp(pixel / (cell * size), 0.06, 0.6);
  let covers = (1.0 - smoothstep(1.0 - blur, 1.0, out)) * seen;
  let away = along * local.x + across * local.y * 1.4;
  let falls = -away / sqrt(max(1.2 - out * out, 0.12));
  return LooseStone(vec3f(falls.x, 0.0, falls.y), covers, fract(own * 91.7), (1.0 - smoothstep(0.85, 1.5, out)) * (1.0 - covers) * seen);
}

struct CaveGround {
  n: vec3f,
  paint: vec3f,
  tone: f32,
  polish: f32,
  moss: f32,
  wet: f32,
  cushion: f32,
  hollow: f32,
  fuzz: f32,
}

struct Laid {
  paint: vec3f,
  leans: vec3f,
  hollow: f32,
  tone: f32,
}

fn limestoneLaid(spot: Spot, smoothed: vec3f, pixel: f32, relief: Relief, chips: vec4f, streak: f32, hangs: f32, wet: f32) -> Laid {
  let p = spot.at;
  let bends = relief.mass.xyz * ${f(G.beds.bends)};
  let thrift = min(thriftOf(pixel), ${f(G.thriftiest)});
  let bedded = Spot(p + vec3f(0.0, relief.mass.w * ${f(G.beds.bends)}, 0.0), spot.across + vec3f(0.0, dot(bends, spot.across), 0.0), spot.down + vec3f(0.0, dot(bends, spot.down), 0.0));
  let grown = limestoneGrown(thriftily(bedded, thrift), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), wet, 0.0, clamp(0.5 - relief.lump, 0.0, 1.0));
  let seam = gritAt(p.zxy * vec3f(1.0, 0.72, 1.0), vec3f(${often(G.cracks.metres)}), pixel);
  let toCrack = abs(seam.w) / max(length(seam.xyz), 1e-3);
  let wide = ${f(G.cracks.wide)} * (1.0 + relief.lump) + pixel;
  let crack = exp(-toCrack * toCrack / (wide * wide)) * smoothstep(${range(G.cracks.rare)}, relief.mass.w + 0.35 * chips.w) * ${f(G.cracks.wide)} / wide;
  var paint = mix(${vec3(G.rock.dark)}, ${vec3(G.rock.grey)}, smoothstep(-0.55, 0.45, 0.6 * relief.bed + 0.6 * relief.lump + 0.5 * chips.w));
  paint = mix(paint, ${vec3(G.rock.ochre)}, 0.7 * smoothstep(0.12, 0.6, relief.mass.w + 0.5 * relief.lump - 0.25 * chips.w));
  paint *= 1.0 + ${f(G.courses.shades)} * relief.course;
  paint = mix(paint, ${vec3(G.rock.pale)}, 0.75 * hangs * smoothstep(${range(G.stains.pale)}, streak + 0.3 * chips.w));
  paint = mix(paint, ${vec3(G.rock.black)}, 0.8 * hangs * smoothstep(${range(G.stains.dark)}, -streak + 0.25 * relief.mass.w));
  let pit = smoothstep(0.05, -0.55, chips.w);
  paint *= pow(grown.tone, vec3f(${f(G.deepens)})) * (0.95 + 0.18 * chips.w) * (1.0 - 0.3 * pit) * (1.0 - ${f(G.cracks.deep)} * crack);
  let leans = relief.leans + chips.xyz * ${f(G.chips.stands)} * (1.0 + relief.wall) + leanedBy(grown.climbs / thrift, smoothed, spot.across, spot.down);
  return Laid(paint, leans, max(max(pit * 0.6, crack), smoothstep(1.0, 0.45, grown.tone.g)), clamp(0.56 + 0.16 * grown.tone.g + 0.16 * relief.lump + 0.22 * chips.w - 0.12 * crack, 0.4, 1.05));
}

fn caveGroundAt(spot: Spot, smoothed: vec3f, pixel: f32, overWater: f32, mossy: f32) -> CaveGround {
  let p = spot.at;
  let relief = broadRelief(p, smoothed, pixel);
  let mass = relief.mass.w;
  let chips = gritAslant(p, ${often(G.chips.metres)}, pixel);
  let streak = gritAt(p + vec3f(relief.lump * 0.4), vec3f(${often(G.stains.across)}, ${often(G.stains.down)}, ${often(G.stains.across)}), pixel).w;
  let hangs = relief.wall * step(-0.4, smoothed.y);
  let ragged = relief.lump * ${f(G.wet.ragged)} + chips.w * 0.12;
  let bank = 1.0 - smoothstep(0.0, ${f(G.wet.until)}, overWater + ragged);
  let bed = 1.0 - smoothstep(-0.12, 0.14, overWater + 0.3 * ragged);
  let seeps = ${f(G.wet.seeps)} * hangs * smoothstep(0.02, 0.4, -streak + 0.4 * mass);
  let wet = max(bank, seeps);

  let bares = smoothed.y * 0.8 - 0.35 * relief.lump - 0.3 * chips.w;
  var swell = vec4f(0.0);
  if (bares > ${f(G.soil.settles[0] - 0.2)}) {
    swell = gritAt(p.xzy, vec3f(${often(G.soil.swells.metres)}), pixel);
  }
  let settles = smoothstep(${range(G.soil.settles)}, bares + 0.2 * swell.w);
  var clods = vec4f(0.0);
  var crumbs = vec4f(0.0);
  var stoned = 0.0;
  var laid = Laid(vec3f(0.0), relief.leans, 0.0, 0.72);
  if (settles < 1.0) {
    laid = limestoneLaid(spot, smoothed, pixel, relief, chips, streak, hangs, wet);
  }
  if (settles > 0.0) {
    clods = gritAslant(p.yzx, ${often(G.soil.clods.metres)}, pixel);
    crumbs = gritAt(p.zyx, vec3f(${often(G.soil.crumbs.metres)}), pixel);
    let soil = soilGrown(spot, Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), ${f(G.soil.packed)}, wet);
    var earth = mix(${vec3(G.soil.dark)}, ${vec3(G.soil.dry)}, smoothstep(-0.5, 0.75, swell.w + 0.55 * clods.w + 0.35 * mass));
    earth = mix(earth, ${vec3(G.soil.silt)}, bed * 0.8) * soil.tone;
    var earthLeans = relief.leans + swell.xzy * ${f(G.soil.swells.stands)} + leanedBy(soil.climbs, smoothed, spot.across, spot.down);
    var earthHollow = 0.7 * smoothstep(0.0, -0.7, clods.w + 0.5 * crumbs.w);
    let bend = vec2f(clods.w + 0.4 * crumbs.w, chips.w - 0.4 * crumbs.w) * 0.14;
    let scree = smoothstep(-0.05, 0.5, mass + 0.7 * swell.w) + 0.5 * relief.wall;
    let washed = max(bank * bank, bed);
${G.stones.map(({ cell, sizes, share, byWater }, which) => `    let stone${which} = ${stonesIn(cell, sizes, 881 + which)}mix(${f(share)} * scree, ${f(byWater)}, washed), pixel);
    let pebble${which} = mix(mix(${vec3(G.rock.dark)}, ${vec3(G.rock.grey)}, stone${which}.own), ${vec3(G.rock.ochre)}, 0.5 * step(0.8, stone${which}.own)) * (0.95 + 0.4 * crumbs.w + 0.25 * clods.w);
    earth = mix(earth * (1.0 - 0.32 * stone${which}.shades), pebble${which}, stone${which}.covers);
    earthLeans = mix(earthLeans, relief.leans + stone${which}.leans * 0.55, stone${which}.covers);
    earthHollow = mix(max(earthHollow, stone${which}.shades), 0.0, stone${which}.covers);`).join('\n')}
    stoned = ${anyOf(G.stones.map((_, which) => `stone${which}.covers`))} * settles;
    laid = Laid(mix(laid.paint, earth, settles), mix(laid.leans, earthLeans, settles), mix(laid.hollow, earthHollow, settles), laid.tone);
  }
  var paint = laid.paint;
  var leans = laid.leans;
  var hollow = laid.hollow;

  let cushions = gritAslant(p.zyx, ${often(G.moss.cushions)}, pixel);
  let tufts = gritAt(p.xzy, vec3f(${often(G.moss.tufts)}), pixel);
  let cushion = smoothstep(-0.45, 0.5, cushions.w);
  let patches = gritAt(p, vec3f(${often(G.moss.patches)}), pixel).w;
  let holds = (1.0 - bed) * (1.0 - 0.45 * stoned) * smoothstep(-0.45, 0.1, smoothed.y);
  let held = mossHolds(MossStand(mossy, smoothed.y, overWater, ${f(G.moss.byWet)} * wet, 0.0), patches, cushions.w) + ${f(G.moss.inHollows)} * hollow;
  var moss = 0.0;
  if (holds > 0.0 && held > ${f(LIVING_MOSS.comes[0] - LIVING_MOSS.ragged)}) {
    let cover = mossCover(mossGrown(spot, Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0))), ${vec3(G.moss.paint)}, held, patches, cushions.w, smoothed.y);
    moss = cover.share * holds;
    paint = mix(paint * (1.0 - ${f(LIVING_MOSS.shades)} * cover.beside * holds), cover.paint, moss);
    leans = mix(leans, relief.leans + leanedBy(cover.climbs, smoothed, spot.across, spot.down), moss);
    hollow = mix(hollow, 0.6 * (1.0 - cushion), moss);
  }

  let puddle = bank * (1.0 - bed) * (1.0 - moss) * settles * smoothstep(0.05, 0.3, -swell.w - 0.35 * clods.w) * (1.0 - stoned);
  leans = mix(leans, vec3f(0.0), max(0.96 * puddle, 0.3 * wet));
  paint *= mix(1.0, ${f(G.wet.darkens)}, max(wet * (1.0 - 0.5 * moss), puddle));
  paint = mix(paint, vec3f(0.035, 0.055, 0.022) + 0.4 * paint, bed * 0.45 * smoothstep(-0.2, 0.4, patches + 0.5 * clods.w));
  let dry = mix(mix(${f(G.polish.rock)}, ${f(G.polish.soil)}, settles * (1.0 - stoned)), ${f(G.polish.moss)}, moss);
  let polish = mix(mix(dry, ${f(G.polish.wet)}, wet * (1.0 - 0.8 * moss)), ${f(G.polish.puddle)}, puddle);
  let steep = leans - smoothed * dot(leans, smoothed);
  let slope = steep / (1.0 + ${f(G.eases)} * length(steep));
  let n = normalize(smoothed - slope);
  return CaveGround(n, max(paint, vec3f(0.0)), laid.tone, max(polish, min(length(slope) * 0.7, 0.55)), moss, max(wet, puddle), cushion, clamp(hollow, 0.0, 1.0), tufts.w + 0.8 * crumbs.w);
}
`;

export const CAVE_GROUND_WGSL = caveGroundWgsl(CAVE_GROUND);
