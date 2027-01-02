/** @central Paints the rowing boats. Wood, old paint and metal are asked of engine/mappings/textures in the grain of each part, and this file only tells them how the boat was used: gone silver where it lies open, rubbed where people sit, step and hold, wet and green by the waterline, with copper rivets along the laps of its planks. The spout of a hoverboard goes green toward its mouth, where water runs, and the jet keeps its lip bright. Only a row below `hullRows` floats, so a board never grows weed. The light comes from boat-light.wgsl.ts, so the paint is one in every place. */
import { METAL_GRAMMAR, METAL_PAINT, heapedKitWgsl, layeredWgsl, RINGS_WGSL, SAWN_WGSL, weatheredWoodWgsl } from '../../mappings/textures/index.ts';
import { PARTS_APART } from '../../mesh/rowboat-mesh.ts';
import { HOVERBOARD } from '../../world/hoverboard.ts';
import { BOAT_PAINTS, ROWBOAT, type BoatPaint } from '../../world/rowboat.ts';
import { f, vec3 } from './wgsl-values.ts';

export const DRY_MARK = 2;

export const ROWBOAT_LOOK = {
  bare: [0.27, 0.16, 0.085],
  heart: 0.13,
  aged: { calm: 0.62, own: 0.2, part: 0.34 },
  damp: { bilge: 0.38, dries: 0.24, blade: 0.3 },
  wet: { from: 0.02, to: 0.085, laps: 0.07 },
  weed: { color: [0.022, 0.036, 0.012], reaches: 0.075, laps: 0.16, share: 0.85 },
  rivet: { copper: [0.1, 0.07, 0.042], every: 0.15, fromEdge: 0.017, radius: 0.0039, greens: 0.25 },
  shine: 40,
  shineGain: 0.05,
  skyGain: 0.03,
  ownTint: 0.1,
  sawn: 0.62,
  tarnish: { dims: 0.4, share: 0.75 },
  verdigris: { dry: [0.95, 0.45], wet: [1.25, 0.7], covers: [0.6, 0.9] },
  spout: { runsFrom: 0.13, runsBy: 0.03, aged: 1, rubs: 0.006, rubbed: 0.9, dark: 0.85 },
  behind: -0.15,
  rim: { wide: 0.07, light: [1.5, 1.9, 2.4] },
} as const;

const PAINTED: readonly BoatPaint[] = ['hull', 'sheer', 'blade'];
const METALS: readonly BoatPaint[] = ['bronze', 'spout', 'lodestone'];
const L = ROWBOAT_LOOK;
const { long, bore } = HOVERBOARD.nozzle;
const SPOUT = { mouth: (long - bore) / 2, end: (long + bore) / 2 };
const paints = Object.values(BOAT_PAINTS);
const paintNames = Object.keys(BOAT_PAINTS) as BoatPaint[];
const numberOf = (paint: BoatPaint): string => `${paintNames.indexOf(paint)}u`;

export const ROWBOAT_PLACE_WGSL = `
struct Placed {
  turn: vec4f,
  at: vec4f,
}

@group(1) @binding(0) var<storage, read> placed: array<Placed>;
`;

export function rowboatWgsl(light: string, hullRows: number): string {
  return `
${light}
${ROWBOAT_PLACE_WGSL}
@group(1) @binding(3) var gritSampler: sampler;
${heapedKitWgsl()}${RINGS_WGSL}
${SAWN_WGSL}
${weatheredWoodWgsl()}
${layeredWgsl('boatMetal', METAL_GRAMMAR)}
const PAINTS = array<vec4f, ${paints.length}>(${paints.map(({ color, gloss }) => `vec4f(${[...color, gloss].map(f).join(', ')})`).join(', ')});
const IS_PAINTED = array<bool, ${paints.length}>(${paintNames.map((paint) => PAINTED.includes(paint)).join(', ')});
const IS_METAL = array<bool, ${paints.length}>(${paintNames.map((paint) => METALS.includes(paint)).join(', ')});

struct VertexIn {
  @location(0) at: vec4f,
  @location(1) normal: vec4f,
  @location(2) grain: vec4f,
}

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) grain: vec4f,
  @location(3) open: f32,
  @location(4) @interpolate(flat) paint: u32,
  @location(5) @interpolate(flat) own: f32,
  @location(6) rises: vec2f,
  @location(7) @interpolate(flat) faded: f32,
  @location(8) @interpolate(flat) part: u32,
}

@vertex
fn vertexMain(in: VertexIn, @builtin(instance_index) index: u32) -> VertexOut {
  let place = placed[index];
  let size = dot(place.turn, place.turn);
  let turn = place.turn / sqrt(size);
  let world = place.at.xyz + turnedBy(turn, in.at.xyz) * size;
  let number = u32(in.at.w);
  let over = select(1.0, in.at.y, index < ${hullRows}u && index % 3u == 0u);
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, turnedBy(turn, in.normal.xyz), in.grain, in.normal.w, number % ${PARTS_APART}u, floor(place.at.w), vec2f(in.normal.y, over), fract(place.at.w), number / ${PARTS_APART}u + 97u * (index % 3u));
}

struct Skinned {
  paint: vec3f,
  climbs: vec2f,
  shines: f32,
}

fn metalSkin(lies: Spot, paint: vec3f, weather: Weather, isCopper: bool) -> Skinned {
  let metal = boatMetal(lies, UNTHREADED, weather.damp, weather.worn, weather.aged);
  let green = select(0.0, weather.aged, isCopper) * smoothstep(mix(${f(L.verdigris.dry[0])}, ${f(L.verdigris.wet[0])}, weather.damp), mix(${f(L.verdigris.dry[1])}, ${f(L.verdigris.wet[1])}, weather.damp), metal.tone.g);
  let dulled = mix(paint, ${vec3(METAL_PAINT.tarnish)} * ${f(L.tarnish.dims)}, ${f(L.tarnish.share)} * weather.aged);
  return Skinned(mix(dulled * metal.tone, ${vec3(METAL_PAINT.verdigris)} * 0.5, mix(${f(L.verdigris.covers[0])}, ${f(L.verdigris.covers[1])}, weather.damp) * green), metal.climbs, 1.0 - ${f(1 - METAL_PAINT.keeps)} * green);
}

fn riveted(wood: Weathered, grain: vec3f, pixel: f32) -> Weathered {
  let along = grain.z - ${f(L.rivet.every)} * round(grain.z / ${f(L.rivet.every)});
  return driven(wood, grain.x - ${f(L.rivet.fromEdge)}, along, ${f(L.rivet.radius)}, ${vec3(L.rivet.copper)}, ${f(L.rivet.greens)}, pixel);
}

fn planked(in: VertexOut, isBack: bool, spot: Spot, lies: Spot, chance: vec4f, weather: Weather, overWater: f32) -> Skinned {
  let isPainted = IS_PAINTED[in.paint] && !isBack;
  let paint = select(PAINTS[in.paint].rgb, PAINTS[${numberOf('cedar')}].rgb, isBack);
  let tree = cutFrom(spot, chance, ${f(L.heart)});
  var wood: Weathered;
  if (isPainted) {
    wood = paintedWood(tree, lies, ${vec3(L.bare)}, paint, weather);
  } else {
    wood = weatheredWood(tree, lies, paint * ${f(L.sawn)}, weather);
  }
  let isHull = in.paint == ${numberOf('hull')} || in.paint == ${numberOf('sheer')};
  if (isHull) {
    wood = riveted(wood, spot.at, pixelOf(spot.across, spot.down));
  }
  let weed = ${f(L.weed.share)} * (1.0 - smoothstep(0.0, ${f(L.weed.reaches)}, overWater + ${f(L.weed.laps)} * (wood.broad + 0.6 * wood.clump))) * step(0.99, in.open);
  return Skinned(mix(wood.paint, ${vec3(L.weed.color)} * (0.7 + 0.6 * wood.crest), weed), wood.climbs, 1.0);
}

fn weatherOn(in: VertexOut, chance: vec4f, laps: f32) -> Weather {
  let aged = clamp(${f(L.aged.calm)} + ${f(L.aged.own)} * sin(in.own * 12.9) + ${f(L.aged.part)} * (chance.z - 0.5), 0.0, 1.0);
  let outside = 1.0 - smoothstep(${f(L.wet.from)}, ${f(L.wet.to)}, in.rises.y + ${f(L.wet.laps)} * laps);
  let bilge = ${f(L.damp.bilge)} * (1.0 - smoothstep(${f(ROWBOAT.floorAbove)}, ${f(ROWBOAT.floorAbove + L.damp.dries)}, in.rises.y));
  let damp = select(bilge, outside, in.open > 0.99) + select(0.0, ${f(L.damp.blade)}, in.paint == ${numberOf('blade')});
  let used = in.grain.w * smoothstep(0.3, 0.9, in.rises.x);
  return Weather(damp, used, aged, smoothstep(0.35, 1.0, in.open) * smoothstep(-0.8, 0.3, in.rises.x), in.rises.x);
}

fn spoutWeather(dry: Weather, along: f32) -> Weather {
  let runs = smoothstep(${f(SPOUT.mouth - L.spout.runsFrom)}, ${f(SPOUT.mouth - L.spout.runsBy)}, along);
  let fromLip = (along - ${f(SPOUT.mouth)}) / ${f(L.spout.rubs)};
  let rubbed = ${f(L.spout.rubbed)} * exp(-fromLip * fromLip);
  return Weather(max(dry.damp, runs), max(dry.worn, rubbed), mix(dry.aged, ${f(L.spout.aged)}, runs) * (1.0 - rubbed), dry.open, dry.facesUp);
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let spot = spotOf(in.grain.xyz, 1.0);
  let across = dpdx(in.world);
  let down = dpdy(in.world);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let crumbles = 0.5 + 0.5 * gradientNoise3(vec3f(in.grain.zx * vec2f(7.0, 31.0), in.own + f32(in.part)), 317u);
  let left = crumbles - in.faded * 1.1;
  if (in.faded > 0.0 && left < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let rim = step(1e-4, in.faded) * (1.0 - smoothstep(0.0, ${f(L.rim.wide)}, left));
  let paint = PAINTS[in.paint];
  let chance = woodChance(i32(in.part), i32(in.own), 0.37);
  let lies = Spot(spot.at + chance.xyz * 9.0, spot.across, spot.down);
  let isSpout = in.paint == ${numberOf('spout')};
  let dry = weatherOn(in, chance, gritOn(lies, 0.9).w);
  var weather = dry;
  if (isSpout) {
    weather = spoutWeather(dry, spot.at.z);
  }
  let bore = select(0.0, ${f(L.spout.dark)} * smoothstep(${f(SPOUT.mouth)}, ${f(SPOUT.end)}, spot.at.z), isSpout);
  let isWood = select(1.0, 0.0, IS_METAL[in.paint]);
  let view = normalize(frame.camera.xyz - in.world);
  let normal = normalize(in.normal);
  let isBack = in.paint == ${numberOf('hull')} && dot(normal, view) < ${f(L.behind)};
  var skin: Skinned;
  if (isWood == 0.0) {
    skin = metalSkin(lies, paint.rgb, weather, isSpout || in.paint == ${numberOf('bronze')});
  } else {
    skin = planked(in, isBack, spot, lies, chance, weather, in.rises.y);
  }
  let albedo = skin.paint * (1.0 - bore) * (1.0 + ${f(L.ownTint)} * sin(in.own * 12.9 + f32(in.part) * 1.7));
  let n = tippedBy(skin.climbs, select(normal, -normal, dot(normal, view) < 0.0 && in.open > 0.99), across, down);
  let gloss = paint.a * skin.shines * (1.0 - bore);
  let lit = boatLight(in.world, n, albedo * mix(in.open, 1.0, 0.25), in.open, 1.0 - isWood);
  let shine = sunOnBoat(in.world) * pow(max(dot(n, normalize(frame.sun.xyz + view)), 0.0), ${f(L.shine)}) * gloss * mix(0.55, ${f(L.shineGain)}, isWood);
  let seen = clamp(dot(lit, vec3f(0.333)) / max(dot(albedo, vec3f(0.333)), 0.01), 0.0, 6.0);
  let skyShine = pow(max(1.0 - max(dot(n, view), 0.0), 0.0), 4.0) * gloss * mix(0.22, ${f(L.skyGain)}, isWood) * in.open;
  return vec4f(lit + shine * seen * vec3f(1.0, 0.92, 0.8) + skyShine * boatMirrors(in.world, reflect(-view, n)) + ${vec3(L.rim.light)} * rim, select(1.0, ${f(DRY_MARK)}, in.open < 0.99));
}
`;
}
