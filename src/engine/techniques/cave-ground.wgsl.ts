/** @central What the ground, the walls and the roofs under the earth are made of, for every cave there is and any rock elsewhere. Limestone lies in bent beds that stand out as ledges, is cut by cracks and stained by the water that ran down it. Where it is level, soil gathers in its hollows, stones lie in the soil, which is the same earth as on any planet (SOIL_GRAMMAR in engine/mappings/textures), and moss takes what is damp and lies up. By water everything is dark, smooth and shining, and under it the bed is gravel and silt. `broadRelief` is the relief that is wide enough to be cut into the mesh itself; the pixels take their normal from the same lines, so the painted and the real relief are one. Heights are metres, and every layer melts away before it grows smaller than a pixel. `caveGroundWgsl` writes it for any other look and any other name of the grit. It needs that texture, the block of `lumps`, their sampler, hash3 and MOSS_WGSL. */
import type { SettingsLike } from '../math/settings-type.ts';
import { f, vec3 } from '../math/wgsl-values.ts';
import { GROWN_WGSL, heapedKitWgsl, layeredWgsl, SOIL_GRAMMAR } from '../mappings/textures/index.ts';

export const CAVE_GROUND = {
  level: [0.5, 0.86],
  mass: { metres: 9.5, wall: 0.42, floor: 0.05 },
  beds: { tall: 5.4, long: 41, bends: 1.7, ledges: 0.24, crisp: 0.3 },
  lumps: { metres: 2.7, wall: 0.17, floor: 0.035 },
  recess: 0.24,
  chips: { metres: 1.13, stands: 0.05 },
  pores: { metres: 0.19, stands: 0.008 },
  cracks: { metres: 8.6, wide: 0.03, deep: 0.7, rare: [0.02, 0.2] },
  stains: { across: 1.9, down: 21, dark: [0.14, 0.42], pale: [0.2, 0.5] },
  rock: { grey: [0.27, 0.262, 0.245], dark: [0.12, 0.124, 0.128], ochre: [0.32, 0.215, 0.115], pale: [0.5, 0.475, 0.42], black: [0.045, 0.048, 0.05] },
  soil: { settles: [0.42, 0.66], swells: { metres: 1.7, stands: 0.06 }, clods: { metres: 0.36 }, crumbs: { metres: 0.085 }, packed: 0.35, dark: [0.095, 0.071, 0.049], dry: [0.22, 0.17, 0.117], silt: [0.15, 0.135, 0.1] },
  stones: [{ cell: 0.62, sizes: [0.1, 0.3], share: 0.3, byWater: 0.55 }, { cell: 0.17, sizes: [0.12, 0.34], share: 0.34, byWater: 0.95 }],
  cushions: { metres: 0.62, stands: 0.075 },
  tufts: { metres: 0.07, stands: 0.006 },
  moss: { paint: [0.05, 0.085, 0.022], patches: 5.5 },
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
${heapedKitWgsl({ grit, sampler })}${GROWN_WGSL}${layeredWgsl('soilGrown', SOIL_GRAMMAR)}
const ASLANT = mat3x3f(vec3f(0.8, 0.36, -0.48), vec3f(-0.6, 0.48, -0.64), vec3f(0.0, 0.8, 0.6));

fn gritAt(p: vec3f, often: vec3f, pixel: f32) -> vec4f {
  let texels = pixel * 64.0 * max(often.x, max(often.y, often.z));
  let shown = 1.0 - smoothstep(12.0, 40.0, texels);
  if (shown <= 0.0) {
    return vec4f(0.0);
  }
  let found = textureSampleLevel(${grit}, ${sampler}, p * often, log2(max(texels, 1e-3))) * shown;
  return vec4f(found.xyz * often, found.w);
}

fn gritAslant(p: vec3f, often: f32, pixel: f32) -> vec4f {
  let found = gritAt(ASLANT * p, vec3f(often), pixel);
  return vec4f(found.xyz * ASLANT, found.w);
}

struct Relief {
  leans: vec3f,
  high: f32,
  mass: f32,
  bed: f32,
  lump: f32,
  wall: f32,
}

fn broadRelief(p: vec3f, smoothed: vec3f, pixel: f32) -> Relief {
  let wall = 1.0 - smoothstep(${range(G.level)}, smoothed.y);
  let mass = gritAslant(p, ${often(G.mass.metres)}, pixel);
  let bent = p + vec3f(0.0, mass.w * ${f(G.beds.bends)}, 0.0);
  let bed = gritAt(bent, vec3f(${often(G.beds.long)}, ${often(G.beds.tall)}, ${often(G.beds.long)}), pixel);
  let round = 1.0 / sqrt(bed.w * bed.w + ${f(G.beds.crisp ** 2)});
  let ledge = bed.w * round;
  let ledgeLeans = (bed.xyz + mass.xyz * bed.y * ${f(G.beds.bends)}) * round * round * round * ${f(G.beds.crisp ** 2)};
  let lump = gritAslant(p.zxy, ${often(G.lumps.metres)}, pixel);
  let massy = mix(${f(G.mass.floor)}, ${f(G.mass.wall)}, wall);
  let lumpy = mix(${f(G.lumps.floor)}, ${f(G.lumps.wall)}, wall);
  let high = massy * mass.w + lumpy * lump.w + wall * (${f(G.beds.ledges)} * ledge - ${f(G.recess)});
  return Relief(massy * mass.xyz + lumpy * lump.yzx + wall * ${f(G.beds.ledges)} * ledgeLeans, high, mass.w, ledge, lump.w, wall);
}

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

fn caveGroundAt(spot: Spot, smoothed: vec3f, pixel: f32, overWater: f32, mossy: f32) -> CaveGround {
  let p = spot.at;
  let relief = broadRelief(p, smoothed, pixel);
  let chips = gritAslant(p, ${often(G.chips.metres)}, pixel);
  let pores = gritAslant(p.zyx, ${often(G.pores.metres)}, pixel);
  let seam = gritAt(p.zxy * vec3f(1.0, 0.72, 1.0), vec3f(${often(G.cracks.metres)}), pixel);
  let steep = max(length(seam.xyz), 1e-3);
  let toCrack = abs(seam.w) / steep;
  let wide = ${f(G.cracks.wide)} * (1.0 + relief.lump) + pixel;
  let crack = exp(-toCrack * toCrack / (wide * wide)) * smoothstep(${range(G.cracks.rare)}, relief.mass + 0.35 * chips.w) * ${f(G.cracks.wide)} / wide;
  let rough = chips.xyz * ${f(G.chips.stands)} + pores.zyx * ${f(G.pores.stands)};
  let streak = gritAt(p + vec3f(relief.lump * 0.4), vec3f(${often(G.stains.across)}, ${often(G.stains.down)}, ${often(G.stains.across)}), pixel).w;
  let hangs = relief.wall * step(-0.4, smoothed.y);
  var paint = mix(${vec3(G.rock.dark)}, ${vec3(G.rock.grey)}, smoothstep(-0.55, 0.45, relief.bed + 0.9 * relief.lump + 0.5 * chips.w));
  paint = mix(paint, ${vec3(G.rock.ochre)}, 0.7 * smoothstep(0.12, 0.6, relief.mass + 0.5 * relief.lump - 0.25 * chips.w));
  paint = mix(paint, ${vec3(G.rock.pale)}, 0.75 * hangs * smoothstep(${range(G.stains.pale)}, streak + 0.3 * chips.w));
  paint = mix(paint, ${vec3(G.rock.black)}, 0.8 * hangs * smoothstep(${range(G.stains.dark)}, -streak + 0.25 * relief.mass));
  let pit = smoothstep(0.05, -0.55, chips.w + 0.6 * pores.w);
  paint *= (0.92 + 0.4 * pores.w + 0.18 * chips.w) * (1.0 - 0.34 * pit) * (1.0 - ${f(G.cracks.deep)} * crack);
  var leans = relief.leans + rough * (1.0 + relief.wall);
  var hollow = max(pit * 0.6, crack);

  let ragged = relief.lump * ${f(G.wet.ragged)} + chips.w * 0.12;
  let bank = 1.0 - smoothstep(0.0, ${f(G.wet.until)}, overWater + ragged);
  let bed = 1.0 - smoothstep(-0.12, 0.14, overWater + 0.3 * ragged);
  let seeps = ${f(G.wet.seeps)} * hangs * smoothstep(0.02, 0.4, -streak + 0.4 * relief.mass);
  let wet = max(bank, seeps);

  let swell = gritAt(p.xzy, vec3f(${often(G.soil.swells.metres)}), pixel);
  let clods = gritAslant(p.yzx, ${often(G.soil.clods.metres)}, pixel);
  let crumbs = gritAt(p.zyx, vec3f(${often(G.soil.crumbs.metres)}), pixel);
  let settles = smoothstep(${range(G.soil.settles)}, smoothed.y * 0.8 - 0.35 * relief.lump - 0.3 * chips.w + 0.2 * swell.w);
  let soilHigh = clods.w + 0.5 * crumbs.w;
  var soil = Grown(vec3f(1.0), vec2f(0.0));
  if (settles > 0.0) {
    soil = soilGrown(spot, Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), ${f(G.soil.packed)}, wet);
  }
  var earth = mix(${vec3(G.soil.dark)}, ${vec3(G.soil.dry)}, smoothstep(-0.5, 0.75, swell.w + 0.55 * clods.w + 0.35 * relief.mass));
  earth = mix(earth, ${vec3(G.soil.silt)}, bed * 0.8) * soil.tone;
  var earthLeans = relief.leans + swell.xzy * ${f(G.soil.swells.stands)} + leanedBy(soil.climbs, smoothed, spot.across, spot.down);
  var earthHollow = 0.7 * smoothstep(0.0, -0.7, soilHigh);
  let bend = vec2f(clods.w + 0.4 * crumbs.w, chips.w - 0.4 * crumbs.w) * 0.14;
  let scree = smoothstep(-0.05, 0.5, relief.mass + 0.7 * swell.w) + 0.5 * relief.wall;
  let washed = max(bank * bank, bed);
${G.stones.map(({ cell, sizes, share, byWater }, which) => `  let stone${which} = ${stonesIn(cell, sizes, 881 + which)}mix(${f(share)} * scree, ${f(byWater)}, washed), pixel);
  let pebble${which} = mix(mix(${vec3(G.rock.dark)}, ${vec3(G.rock.grey)}, stone${which}.own), ${vec3(G.rock.ochre)}, 0.5 * step(0.8, stone${which}.own)) * (0.95 + 0.4 * crumbs.w + 0.25 * clods.w);
  earth = mix(earth * (1.0 - 0.32 * stone${which}.shades), pebble${which}, stone${which}.covers);
  earthLeans = mix(earthLeans, relief.leans + stone${which}.leans * 0.55 + crumbs.zyx * ${f(G.pores.stands / 2)}, stone${which}.covers);
  earthHollow = mix(max(earthHollow, stone${which}.shades), 0.0, stone${which}.covers);`).join('\n')}
  paint = mix(paint, earth, settles);
  leans = mix(leans, earthLeans, settles);
  hollow = mix(hollow, earthHollow, settles);

  let cushions = gritAslant(p.zyx, ${often(G.cushions.metres)}, pixel);
  let tufts = gritAt(p.xzy, vec3f(${often(G.tufts.metres)}), pixel);
  let cushion = smoothstep(-0.45, 0.5, cushions.w);
  let patches = gritAt(p, vec3f(${often(G.moss.patches)}), pixel).w;
  let near = 1.0 - smoothstep(0.004, 0.03, pixel);
  let grown = mossOver(p, smoothed.y, overWater, mossy - 0.1 * relief.wall + (0.6 + 0.6 * relief.wall) * patches + 0.1 * (cushion - 0.5) + 0.12 * hollow, near, ${vec3(G.moss.paint)});
  let stoned = ${anyOf(G.stones.map((_, which) => `stone${which}.covers`))} * settles;
  let moss = grown.share * (1.0 - bed) * (1.0 - 0.45 * stoned) * smoothstep(-0.45, 0.1, smoothed.y);
  paint = mix(paint, grown.paint * (0.5 + 0.75 * cushion) * (1.0 + 0.7 * tufts.w), moss);
  leans = mix(leans, relief.leans + cushions.zyx * ${f(G.cushions.stands)} + tufts.xzy * ${f(G.tufts.stands)}, moss);
  hollow = mix(hollow, 0.6 * (1.0 - cushion), moss);

  let puddle = bank * (1.0 - bed) * (1.0 - moss) * settles * smoothstep(0.05, 0.3, -swell.w - 0.35 * clods.w) * (1.0 - stoned);
  leans = mix(leans, vec3f(0.0), max(0.96 * puddle, 0.3 * wet));
  paint *= mix(1.0, ${f(G.wet.darkens)}, max(wet * (1.0 - 0.5 * moss), puddle));
  paint = mix(paint, vec3f(0.035, 0.055, 0.022) + 0.4 * paint, bed * 0.45 * smoothstep(-0.2, 0.4, patches + 0.5 * clods.w));
  let dry = mix(mix(${f(G.polish.rock)}, ${f(G.polish.soil)}, settles * (1.0 - stoned)), ${f(G.polish.moss)}, moss);
  let polish = mix(mix(dry, ${f(G.polish.wet)}, wet * (1.0 - 0.8 * moss)), ${f(G.polish.puddle)}, puddle);
  let slope = leans - smoothed * dot(leans, smoothed);
  let n = normalize(smoothed - slope);
  let tone = clamp(0.72 + 0.16 * relief.lump + 0.22 * chips.w + 0.1 * pores.w - 0.12 * crack, 0.4, 1.05);
  return CaveGround(n, max(paint, vec3f(0.0)), tone, max(polish, min(length(slope) * 0.7, 0.55)), moss, max(wet, puddle), cushion, clamp(hollow, 0.0, 1.0), tufts.w + 0.8 * crumbs.w);
}
`;

export const CAVE_GROUND_WGSL = caveGroundWgsl(CAVE_GROUND);
